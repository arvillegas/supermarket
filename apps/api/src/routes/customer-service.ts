import { Router } from 'express';
import { round2 } from '@supermercado/shared';
import { prisma } from '../prisma.js';
import { emitRealtime } from '../realtime.js';
import type { AuthedRequest } from '../auth.js';

export const customerServiceRouter = Router();

async function verifyCsAuthorization(req: AuthedRequest, pinCode?: string) {
  if (pinCode) {
    const user = await prisma.user.findFirst({
      where: {
        pinCode: String(pinCode).trim(),
        role: { in: ['CUSTOMER_SERVICE', 'MANAGER', 'ADMIN'] },
        active: true,
      },
    });
    if (user) return user;
  }
  if (req.authUser && ['CUSTOMER_SERVICE', 'MANAGER', 'ADMIN'].includes(req.authUser.role)) {
    return prisma.user.findUnique({ where: { id: req.authUser.userId } });
  }
  return null;
}

// ==================== CUSTOMER RETURNS & DEFECTIVE REPLACEMENTS ====================
customerServiceRouter.get('/cs/returns', async (_req, res) => {
  const returns = await prisma.returnRecord.findMany({
    include: {
      sale: { include: { terminal: true, items: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  res.json(returns);
});

customerServiceRouter.post('/cs/returns', async (req: AuthedRequest, res) => {
  const {
    saleId,
    resolutionType = 'REFUND', // REFUND | REPLACEMENT | STORE_CREDIT
    defectCategory = 'DEFECTIVE', // DEFECTIVE | EXPIRED | DAMAGED | CUSTOMER_CHANGE_MIND
    refundMethod = 'ORIGINAL_CARD',
    reason,
    restockable = false,
    autoCreateSupplierRma = false,
    authPin,
    items,
  } = req.body;

  const authorizer = await verifyCsAuthorization(req, authPin);
  if (!authorizer) {
    return res
      .status(403)
      .json({ error: 'Authorization required from Customer Service (PIN 6001) or Manager (PIN 1234)' });
  }

  const sale = await prisma.sale.findUnique({ where: { id: saleId }, include: { items: { include: { product: true } } } });
  if (!sale) return res.status(404).json({ error: 'Sale receipt not found' });

  let refundTotal = 0;
  const processedItems: any[] = [];
  const createdRmas: any[] = [];
  const defaultSupplier = autoCreateSupplierRma ? await prisma.supplier.findFirst({ where: { active: true } }) : null;

  for (const ret of items || []) {
    const saleItem = sale.items.find((si) => si.id === ret.saleItemId);
    if (!saleItem) continue;
    const qty = Math.min(Number(ret.quantity), saleItem.quantity - saleItem.returnedQty);
    if (qty <= 0) continue;

    const perUnit = saleItem.lineTotal / saleItem.quantity;
    refundTotal = round2(refundTotal + perUnit * qty);

    await prisma.saleItem.update({
      where: { id: saleItem.id },
      data: { returnedQty: { increment: qty } },
    });

    if (resolutionType === 'REPLACEMENT') {
      // Customer receives a fresh unit from sales floor; defective unit goes to quarantine/shrinkage or vendor RMA
      await prisma.product.update({
        where: { id: saleItem.productId },
        data: { stockFloor: { decrement: Math.min(qty, saleItem.product.stockFloor) } },
      });
      await prisma.stockMovement.create({
        data: {
          productId: saleItem.productId,
          type: 'RETURN',
          quantity: -qty,
          location: 'FLOOR',
          referenceId: sale.receiptNumber,
          userId: authorizer.id,
          notes: `CS Defective Replacement handed to customer (${defectCategory})`,
        },
      });
    } else if (restockable && defectCategory === 'CUSTOMER_CHANGE_MIND') {
      await prisma.product.update({
        where: { id: saleItem.productId },
        data: { stockFloor: { increment: qty } },
      });
      await prisma.stockMovement.create({
        data: {
          productId: saleItem.productId,
          type: 'RETURN',
          quantity: qty,
          location: 'FLOOR',
          referenceId: sale.receiptNumber,
          userId: authorizer.id,
          notes: `CS Authorized Return restocked (${reason})`,
        },
      });
    }

    // If defective/expired and user wants to recover from supplier, auto-create a Vendor RMA!
    if (autoCreateSupplierRma && defaultSupplier && ['DEFECTIVE', 'EXPIRED', 'DAMAGED'].includes(defectCategory)) {
      const rmaCount = await prisma.supplierReturn.count();
      const rma = await prisma.supplierReturn.create({
        data: {
          rmaNumber: `RMA-2026-${String(rmaCount + 1).padStart(4, '0')}`,
          supplierId: defaultSupplier.id,
          productId: saleItem.productId,
          quantity: qty,
          unitCost: saleItem.product.cost,
          totalValue: round2(qty * saleItem.product.cost),
          reason: defectCategory === 'EXPIRED' ? 'EXPIRED' : 'DEFECTIVE',
          resolutionType: 'CREDIT_MEMO',
          status: 'APPROVED',
          authorizedBy: `${authorizer.name} (${authorizer.role})`,
          notes: `Auto-escalated from Customer Receipt ${sale.receiptNumber}: ${reason}`,
        },
        include: { supplier: true, product: true },
      });
      createdRmas.push(rma);
    }

    processedItems.push({ productId: saleItem.productId, productName: saleItem.productName, quantity: qty });
  }

  // If resolution is STORE_CREDIT -> automatically issue a real Store Credit card (SC-FM-...)!
  let storeCreditCard: any = null;
  if (resolutionType === 'STORE_CREDIT' && refundTotal > 0) {
    const gcCount = await prisma.giftCard.count();
    const cardNumber = `SC-FM-${2100 + gcCount}`;
    storeCreditCard = await prisma.giftCard.create({
      data: {
        cardNumber,
        type: 'STORE_CREDIT',
        initialBalance: refundTotal,
        balance: refundTotal,
        issuedToName: sale.customerName || `Return ${sale.receiptNumber}`,
        status: 'ACTIVE',
        transactions: {
          create: { type: 'ISSUE', amount: refundTotal, referenceId: sale.receiptNumber, notes: `CS Store Credit for ${sale.receiptNumber}` },
        },
      },
    });
  }

  const record = await prisma.returnRecord.create({
    data: {
      saleId: sale.id,
      processedBy: `${authorizer.name} (${authorizer.role})`,
      authorizedDept: 'CUSTOMER_SERVICE',
      resolutionType,
      defectCategory,
      refundMethod: resolutionType === 'REPLACEMENT' ? 'REPLACEMENT_UNIT' : resolutionType === 'STORE_CREDIT' ? 'STORE_CREDIT' : refundMethod,
      refundTotal,
      reason: reason || defectCategory,
      restockable: Boolean(restockable),
      storeCreditRef: storeCreditCard?.cardNumber || null,
      itemsJson: JSON.stringify(processedItems),
    },
    include: { sale: true },
  });

  await prisma.sale.update({
    where: { id: sale.id },
    data: {
      status: resolutionType === 'REPLACEMENT' ? 'COMPLETED' : refundTotal >= sale.total - 0.02 ? 'RETURNED' : 'PARTIAL_RETURN',
    },
  });

  emitRealtime('return:created', { receiptNumber: sale.receiptNumber, resolutionType, refundTotal });
  res.status(201).json({ record, storeCreditCard, createdRmas });
});

// ==================== VENDOR RMAs (DEVOLUCIONES Y REEMPLAZOS A PROVEEDORES) ====================
customerServiceRouter.get('/cs/supplier-returns', async (_req, res) => {
  const rmas = await prisma.supplierReturn.findMany({
    include: {
      supplier: true,
      product: { include: { department: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  const pendingAuth = rmas.filter((r) => r.status === 'PENDING_CS_AUTH').length;
  const approvedInTransit = rmas.filter((r) => r.status === 'APPROVED').length;
  const totalRecovered = round2(
    rmas.filter((r) => r.status === 'CREDITED' || r.status === 'REPLACED').reduce((a, r) => a + r.totalValue, 0),
  );

  res.json({
    summary: {
      total: rmas.length,
      pendingAuth,
      approvedInTransit,
      totalRecovered,
    },
    rmas,
  });
});

customerServiceRouter.post('/cs/supplier-returns', async (req, res) => {
  const { supplierId, productId, lotNumber, quantity, reason = 'DEFECTIVE', resolutionType = 'CREDIT_MEMO', notes } = req.body;
  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product) return res.status(404).json({ error: 'Product not found' });

  const qty = Number(quantity || 1);
  const totalValue = round2(qty * product.cost);
  const count = await prisma.supplierReturn.count();
  const rmaNumber = `RMA-2026-${String(count + 1).padStart(4, '0')}`;

  const rma = await prisma.supplierReturn.create({
    data: {
      rmaNumber,
      supplierId,
      productId,
      lotNumber: lotNumber || null,
      quantity: qty,
      unitCost: product.cost,
      totalValue,
      reason,
      resolutionType,
      status: 'PENDING_CS_AUTH',
      notes: notes || null,
    },
    include: { supplier: true, product: { include: { department: true } } },
  });

  res.status(201).json(rma);
});

// Authorize or Reject Supplier RMA (Customer Service / Manager / Admin)
customerServiceRouter.post('/cs/supplier-returns/:id/authorize', async (req: AuthedRequest, res) => {
  const { decision = 'APPROVED', authPin } = req.body;
  const authorizer = await verifyCsAuthorization(req, authPin);
  if (!authorizer) {
    return res.status(403).json({ error: 'Requires Customer Service (PIN 6001) or Manager authorization' });
  }

  const rmaId = String(req.params.id);
  const rma = await prisma.supplierReturn.findUnique({ where: { id: rmaId }, include: { product: true } });
  if (!rma) return res.status(404).json({ error: 'RMA not found' });

  if (decision === 'REJECTED') {
    const rejected = await prisma.supplierReturn.update({
      where: { id: rma.id },
      data: { status: 'REJECTED', authorizedBy: `${authorizer.name} (${authorizer.role})`, resolvedAt: new Date() },
      include: { supplier: true, product: true },
    });
    return res.json(rejected);
  }

  // Approved -> pull defective/expired units from store inventory & log Kardex
  const fromFloor = Math.min(rma.quantity, rma.product.stockFloor);
  const fromBack = Math.min(round2(rma.quantity - fromFloor), rma.product.stockBackroom);
  if (fromFloor > 0 || fromBack > 0) {
    await prisma.product.update({
      where: { id: rma.productId },
      data: {
        ...(fromFloor > 0 ? { stockFloor: { decrement: fromFloor } } : {}),
        ...(fromBack > 0 ? { stockBackroom: { decrement: fromBack } } : {}),
      },
    });
  }

  await prisma.stockMovement.create({
    data: {
      productId: rma.productId,
      type: 'SHRINKAGE',
      quantity: -rma.quantity,
      location: 'BACKROOM',
      unitCost: rma.unitCost,
      referenceId: rma.rmaNumber,
      userId: authorizer.id,
      notes: `Vendor RMA ${rma.rmaNumber} approved (${rma.reason}) — pulled for return to supplier`,
    },
  });

  const approved = await prisma.supplierReturn.update({
    where: { id: rma.id },
    data: { status: 'APPROVED', authorizedBy: `${authorizer.name} (${authorizer.role})` },
    include: { supplier: true, product: true },
  });

  res.json(approved);
});

// Complete Vendor RMA -> Receive Fresh Replacement Stock OR Apply Credit Memo to Supplier AP Bill!
customerServiceRouter.post('/cs/supplier-returns/:id/complete', async (req, res) => {
  const rma = await prisma.supplierReturn.findUnique({
    where: { id: req.params.id },
    include: { supplier: true, product: true },
  });
  if (!rma) return res.status(404).json({ error: 'RMA not found' });

  let creditAppliedToBill: string | null = null;

  if (rma.resolutionType === 'PRODUCT_REPLACEMENT') {
    await prisma.product.update({
      where: { id: rma.productId },
      data: { stockBackroom: { increment: rma.quantity } },
    });
    await prisma.stockMovement.create({
      data: {
        productId: rma.productId,
        type: 'PURCHASE_RECEIPT',
        quantity: rma.quantity,
        location: 'BACKROOM',
        unitCost: rma.unitCost,
        referenceId: rma.rmaNumber,
        notes: `Fresh replacement stock received from ${rma.supplier.name} (${rma.rmaNumber})`,
      },
    });
  } else {
    // CREDIT_MEMO: apply credit directly against supplier's open AP bill if one exists!
    const openBill = await prisma.supplierBill.findFirst({
      where: { supplierId: rma.supplierId, balanceDue: { gt: 0 } },
      orderBy: { dueDate: 'asc' },
    });
    if (openBill) {
      const creditAmt = Math.min(openBill.balanceDue, rma.totalValue);
      const newPaid = round2(openBill.amountPaid + creditAmt);
      const newBal = Math.max(0, round2(openBill.amountTotal - newPaid));
      await prisma.supplierBill.update({
        where: { id: openBill.id },
        data: {
          amountPaid: newPaid,
          balanceDue: newBal,
          status: newBal <= 0.005 ? 'PAID' : 'PARTIAL',
          payments: {
            create: {
              amount: creditAmt,
              method: 'CREDIT_MEMO',
              referenceNumber: rma.rmaNumber,
              notes: `Vendor Credit Memo from ${rma.rmaNumber} (${rma.reason})`,
            },
          },
        },
      });
      creditAppliedToBill = openBill.billNumber;
    }
  }

  const completed = await prisma.supplierReturn.update({
    where: { id: rma.id },
    data: {
      status: rma.resolutionType === 'PRODUCT_REPLACEMENT' ? 'REPLACED' : 'CREDITED',
      resolvedAt: new Date(),
    },
    include: { supplier: true, product: true },
  });

  res.json({ rma: completed, creditAppliedToBill });
});
