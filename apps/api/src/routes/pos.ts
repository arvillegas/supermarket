import { Router } from 'express';
import {
  calculateLineTotals,
  parseUsScaleBarcode,
  round2,
} from '@supermercado/shared';
import { prisma } from '../prisma.js';
import { emitRealtime } from '../realtime.js';
import { hardwareAdapters } from '../hardware/adapters.js';
import { sendPosReceiptEmail } from '../email.js';

export const posRouter = Router();

// Universal Barcode Scanner Endpoint (UPC-A, SKU, or GS1 US Scale prefix '2' barcode)
posRouter.post('/scan', async (req, res) => {
  const rawBarcode = String(req.body.barcode || '').trim();
  if (!rawBarcode) return res.status(400).json({ error: 'Barcode is required' });

  const scaleParsed = parseUsScaleBarcode(rawBarcode);
  if (scaleParsed.isScaleBarcode && scaleParsed.plu && scaleParsed.priceUsd) {
    const product = await prisma.product.findFirst({
      where: { scalePlu: scaleParsed.plu, active: true },
      include: { department: true },
    });
    if (!product) {
      return res.status(404).json({ error: `Scale PLU ${scaleParsed.plu} not found` });
    }
    const computedWeightLb = Number((scaleParsed.priceUsd / product.price).toFixed(2));
    return res.json({
      product,
      isScaleItem: true,
      quantity: computedWeightLb,
      overrideLinePrice: scaleParsed.priceUsd,
      barcode: rawBarcode,
    });
  }

  const product = await prisma.product.findFirst({
    where: {
      active: true,
      OR: [
        { upc: rawBarcode },
        { sku: { equals: rawBarcode, mode: 'insensitive' } },
        { scalePlu: rawBarcode },
      ],
    },
    include: { department: true, lots: { orderBy: { expiresAt: 'asc' } } },
  });

  if (!product) {
    return res.status(404).json({ error: `Item not found for barcode ${rawBarcode}` });
  }

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const expiredFloorLot = product.lots.find(
    (l) => l.status !== 'DISPOSED' && l.qtyFloor > 0 && new Date(l.expiresAt).getTime() < startOfToday.getTime(),
  );

  return res.json({
    product,
    isScaleItem: false,
    quantity: 1,
    barcode: rawBarcode,
    expiredLotWarning: expiredFloorLot
      ? `⚠️ EXPIRED LOT ON FLOOR (${expiredFloorLot.lotNumber}, exp ${new Date(expiredFloorLot.expiresAt).toLocaleDateString()}) — Verify package date before selling!`
      : null,
  });
});

// Labeling Scale Simulator / Bridge
posRouter.post('/hardware/scale-label', async (req, res) => {
  const { productId, weightLb, tareLb } = req.body;
  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || !product.scalePlu) {
    return res.status(400).json({ error: 'Product is not configured with a scale PLU' });
  }
  const label = hardwareAdapters.generateScaleLabel({
    plu: product.scalePlu,
    productName: product.nameEn,
    pricePerLb: product.price,
    weightLb: Number(weightLb || 1.25),
    tareLb: Number(tareLb || 0),
  });
  res.json(label);
});

// Bank Payment Terminal Simulator / Bridge (EMV, Contactless, EBT/SNAP)
posRouter.post('/hardware/terminal-charge', async (req, res) => {
  const { terminalCode, amount, method, installmentMonths, cardCategory, simulateDecline } = req.body;
  const result = await hardwareAdapters.chargeBankTerminal({
    terminalCode: terminalCode || 'REG-01',
    amount: Number(amount),
    method: method || 'CARD_CONTACTLESS',
    installmentMonths: Number(installmentMonths || 1),
    cardCategory: cardCategory || 'CREDIT',
    simulateDecline: Boolean(simulateDecline),
  });
  res.json(result);
});

// Shifts (Cashier Apertura, Sangrías / Cash Drops, Arqueo Ciego / Blind Close)
posRouter.get('/shifts', async (_req, res) => {
  const shifts = await prisma.cashierShift.findMany({
    include: { terminal: true, cashier: true, sales: { include: { payments: true } } },
    orderBy: { openedAt: 'desc' },
    take: 20,
  });
  res.json(shifts);
});

posRouter.post('/shifts/open', async (req, res) => {
  const { terminalId, cashierId, openingFloat } = req.body;
  const existing = await prisma.cashierShift.findFirst({
    where: { terminalId, status: 'OPEN' },
  });
  if (existing) return res.json(existing);

  const shift = await prisma.cashierShift.create({
    data: {
      terminalId,
      cashierId,
      openingFloat: Number(openingFloat ?? 250),
      expectedCash: Number(openingFloat ?? 250),
      status: 'OPEN',
    },
    include: { terminal: true, cashier: true },
  });
  emitRealtime('shift:updated', shift);
  res.status(201).json(shift);
});

posRouter.post('/shifts/:id/cash-drop', async (req, res) => {
  const amount = Number(req.body.amount || 0);
  if (amount <= 0) return res.status(400).json({ error: 'Invalid drop amount' });

  const shift = await prisma.cashierShift.update({
    where: { id: req.params.id },
    data: {
      cashDrops: { increment: amount },
      expectedCash: { decrement: amount },
    },
    include: { terminal: true, cashier: true },
  });
  emitRealtime('shift:updated', shift);
  res.json(shift);
});

posRouter.post('/shifts/:id/close', async (req, res) => {
  const countedCash = Number(req.body.countedCash ?? 0);
  const current = await prisma.cashierShift.findUnique({ where: { id: req.params.id } });
  if (!current) return res.status(404).json({ error: 'Shift not found' });

  const variance = round2(countedCash - current.expectedCash);
  const closed = await prisma.cashierShift.update({
    where: { id: req.params.id },
    data: {
      closedAt: new Date(),
      countedCash,
      variance,
      status: 'CLOSED',
    },
    include: { terminal: true, cashier: true },
  });
  emitRealtime('shift:updated', closed);
  res.json(closed);
});

// Complete Sale (POS or Self-Checkout)
posRouter.post('/sales', async (req, res) => {
  const {
    terminalId,
    cashierId,
    shiftId,
    channel = 'POS',
    items,
    payments,
    taxExemptId,
    customerName,
    customerEmail,
  } = req.body;

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Cart is empty' });
  }

  const productIds = items.map((i: any) => i.productId);
  const dbProducts = await prisma.product.findMany({
    where: { id: { in: productIds } },
    include: { department: true },
  });
  const productMap = new Map(dbProducts.map((p) => [p.id, p]));

  let subtotal = 0;
  let discountTotal = 0;
  let taxTotal = 0;
  let snapEligibleTotal = 0;
  const computedItems: any[] = [];

  for (const item of items) {
    const product = productMap.get(item.productId);
    if (!product) continue;

    const qty = Number(item.quantity);
    const unitPrice = Number(item.unitPrice ?? product.price);
    const taxRate = product.taxRateOverride ?? product.department.taxRate ?? 0;

    const calc = calculateLineTotals({
      quantity: qty,
      unitPrice,
      taxable: product.taxable,
      taxRate,
      snapEligible: product.snapEligible,
      promoType: product.promoType,
      promoValue: product.promoValue,
      manualDiscount: Number(item.manualDiscount || 0),
      isTaxExemptSale: Boolean(taxExemptId),
    });

    subtotal = round2(subtotal + calc.gross);
    discountTotal = round2(discountTotal + calc.discount);
    taxTotal = round2(taxTotal + calc.tax);
    snapEligibleTotal = round2(snapEligibleTotal + calc.snapEligibleAmount);

    computedItems.push({
      productId: product.id,
      productName: product.nameEn,
      upc: product.upc,
      quantity: qty,
      unitType: product.unitType,
      unitPrice,
      discount: calc.discount,
      taxAmount: calc.tax,
      lineTotal: calc.lineTotal,
      taxable: product.taxable,
      snapEligible: product.snapEligible,
      isScaleItem: Boolean(item.isScaleItem),
      cost: product.cost,
    });
  }

  const total = round2(subtotal - discountTotal + taxTotal);
  const count = await prisma.sale.count();
  const receiptNumber = `RCP-2026-${String(count + 1).padStart(4, '0')}`;

  const sale = await prisma.sale.create({
    data: {
      receiptNumber,
      terminalId,
      shiftId: shiftId || null,
      cashierId,
      channel,
      subtotal,
      discountTotal,
      taxTotal,
      snapEligibleTotal,
      total,
      status: 'COMPLETED',
      taxExemptId: taxExemptId || null,
      customerName: customerName || null,
      customerEmail: customerEmail || null,
      items: {
        create: computedItems.map(({ cost: _cost, ...rest }) => rest),
      },
      payments: {
        create: (payments || []).map((p: any) => ({
          method: p.method,
          amount: Number(p.amount),
          tendered: p.tendered != null ? Number(p.tendered) : null,
          changeGiven: Number(p.changeGiven || 0),
          cardLast4: p.cardLast4 || null,
          cardBrand: p.cardBrand || null,
          authCode: p.authCode || null,
          terminalTxId: p.terminalTxId || null,
          installmentMonths: Number(p.installmentMonths || 1),
          monthlyInstallment: p.monthlyInstallment != null ? Number(p.monthlyInstallment) : null,
        })),
      },
    },
    include: {
      terminal: true,
      cashier: true,
      items: true,
      payments: true,
    },
  });

  // Deduct stockFloor & log StockMovement (Kardex) + emit real-time Low Stock alert
  for (const ci of computedItems) {
    const updatedProd = await prisma.product.update({
      where: { id: ci.productId },
      data: { stockFloor: { decrement: ci.quantity } },
    });
    if (updatedProd.stockFloor <= updatedProd.reorderPoint * 0.6) {
      emitRealtime('stock:low_alert', {
        productId: updatedProd.id,
        sku: updatedProd.sku,
        name: updatedProd.nameEn,
        stockFloor: updatedProd.stockFloor,
        stockBackroom: updatedProd.stockBackroom,
        reorderPoint: updatedProd.reorderPoint,
      });
    }
    await prisma.stockMovement.create({
      data: {
        productId: ci.productId,
        type: 'SALE',
        quantity: -ci.quantity,
        location: 'FLOOR',
        unitCost: ci.cost,
        referenceId: sale.receiptNumber,
        userId: cashierId,
        notes: `${channel} sale on ${sale.terminal.code}`,
      },
    });
  }

  // Update shift expectedCash if cash payment was used
  const cashNet = (payments || [])
    .filter((p: any) => p.method === 'CASH')
    .reduce((acc: number, p: any) => acc + Number(p.amount), 0);

  if (shiftId && cashNet > 0) {
    await prisma.cashierShift.update({
      where: { id: shiftId },
      data: { expectedCash: { increment: round2(cashNet) } },
    });
  }

  const receipt = hardwareAdapters.buildThermalReceipt({
    storeName: process.env.STORE_NAME || 'FreshMarket USA',
    storeAddress: process.env.STORE_ADDRESS || '1420 Oak Ridge Blvd, Austin, TX 78704',
    storePhone: process.env.STORE_PHONE || '(512) 555-0194',
    receiptNumber: sale.receiptNumber,
    terminalCode: sale.terminal.code,
    cashierName: sale.cashier.name,
    dateIso: sale.createdAt.toISOString(),
    items: sale.items.map((i) => ({
      name: i.productName,
      qty: i.quantity,
      unitType: i.unitType,
      unitPrice: i.unitPrice,
      lineTotal: i.lineTotal,
      taxable: i.taxable,
      snapEligible: i.snapEligible,
      discount: i.discount,
    })),
    subtotal: sale.subtotal,
    discountTotal: sale.discountTotal,
    taxTotal: sale.taxTotal,
    total: sale.total,
    payments: sale.payments.map((p) => ({
      method: p.method,
      amount: p.amount,
      cardLast4: p.cardLast4,
      authCode: p.authCode,
      changeGiven: p.changeGiven,
      installmentMonths: p.installmentMonths,
      monthlyInstallment: p.monthlyInstallment,
    })),
    taxExemptId: sale.taxExemptId,
  });

  // If customer email matches a registered customer -> award 2x loyalty points & send HTML Email Receipt Summary!
  let pointsEarned = 0;
  let emailSentTo: string | null = null;
  if (sale.customerEmail) {
    const regUser = await prisma.user.findUnique({ where: { email: sale.customerEmail.toLowerCase() } });
    if (regUser) {
      pointsEarned = Math.max(1, Math.round(sale.total * 2));
      const newBalance = regUser.loyaltyPoints + pointsEarned;
      await prisma.user.update({
        where: { id: regUser.id },
        data: {
          loyaltyPoints: newBalance,
          loyaltyTier: newBalance >= 1000 ? 'GOLD' : newBalance >= 300 ? 'SILVER' : 'BRONZE',
        },
      });
      await prisma.loyaltyTransaction.create({
        data: {
          userId: regUser.id,
          type: 'EARN',
          points: pointsEarned,
          usdValue: round2(pointsEarned / 100),
          description: `In-store purchase ${sale.receiptNumber} (2x pts/$1)`,
          referenceId: sale.receiptNumber,
        },
      });
    }
    const emailLog = await sendPosReceiptEmail(sale, sale.customerEmail, pointsEarned);
    emailSentTo = emailLog?.toEmail || null;
  }

  emitRealtime('sale:created', {
    receiptNumber: sale.receiptNumber,
    total: sale.total,
    terminalCode: sale.terminal.code,
    channel,
  });

  res.status(201).json({ sale, receipt, pointsEarned, emailSentTo });
});

// Send or Resend POS Receipt Summary by Email
posRouter.post('/sales/:receiptNumber/email', async (req, res) => {
  const email = String(req.body.email || '').trim();
  const sale = await prisma.sale.findUnique({
    where: { receiptNumber: req.params.receiptNumber },
    include: { terminal: true, cashier: true, items: true, payments: true },
  });
  if (!sale) return res.status(404).json({ error: 'Receipt not found' });

  const targetEmail = email || sale.customerEmail;
  if (!targetEmail) return res.status(400).json({ error: 'Customer email address is required' });

  const log = await sendPosReceiptEmail(sale, targetEmail);
  res.json({ sent: true, emailLog: log });
});

// List Sales / Tickets
posRouter.get('/sales', async (_req, res) => {
  const sales = await prisma.sale.findMany({
    include: { terminal: true, cashier: true, items: true, payments: true, invoices: true, returns: true },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  res.json(sales);
});

// Get Single Receipt by Receipt Number (for QR Portal + Thermal Preview)
posRouter.get('/sales/receipt/:receiptNumber', async (req, res) => {
  const sale = await prisma.sale.findUnique({
    where: { receiptNumber: req.params.receiptNumber },
    include: { terminal: true, cashier: true, items: true, payments: true, invoices: true, returns: true },
  });
  if (!sale) return res.status(404).json({ error: 'Receipt not found' });

  const receipt = hardwareAdapters.buildThermalReceipt({
    storeName: process.env.STORE_NAME || 'FreshMarket USA',
    storeAddress: process.env.STORE_ADDRESS || '1420 Oak Ridge Blvd, Austin, TX 78704',
    storePhone: process.env.STORE_PHONE || '(512) 555-0194',
    receiptNumber: sale.receiptNumber,
    terminalCode: sale.terminal.code,
    cashierName: sale.cashier.name,
    dateIso: sale.createdAt.toISOString(),
    items: sale.items.map((i) => ({
      name: i.productName,
      qty: i.quantity,
      unitType: i.unitType,
      unitPrice: i.unitPrice,
      lineTotal: i.lineTotal,
      taxable: i.taxable,
      snapEligible: i.snapEligible,
      discount: i.discount,
    })),
    subtotal: sale.subtotal,
    discountTotal: sale.discountTotal,
    taxTotal: sale.taxTotal,
    total: sale.total,
    payments: sale.payments.map((p) => ({
      method: p.method,
      amount: p.amount,
      cardLast4: p.cardLast4,
      authCode: p.authCode,
      changeGiven: p.changeGiven,
      installmentMonths: p.installmentMonths,
      monthlyInstallment: p.monthlyInstallment,
    })),
    taxExemptId: sale.taxExemptId,
  });

  res.json({ sale, receipt });
});

// Process Return (Requires Manager Approval)
posRouter.post('/returns', async (req, res) => {
  const { saleId, approvalId, processedBy, refundMethod, reason, restockable, items } = req.body;
  const sale = await prisma.sale.findUnique({ where: { id: saleId }, include: { items: true } });
  if (!sale) return res.status(404).json({ error: 'Sale not found' });

  let refundTotal = 0;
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

    if (restockable) {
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
          notes: `Customer return: ${reason}`,
        },
      });
    }
  }

  const returnRecord = await prisma.returnRecord.create({
    data: {
      saleId,
      approvalId: approvalId || null,
      processedBy: processedBy || 'Manager',
      refundMethod: refundMethod || 'ORIGINAL_CARD',
      refundTotal,
      reason: reason || 'Customer return',
      restockable: Boolean(restockable),
      itemsJson: JSON.stringify(items || []),
    },
  });

  await prisma.sale.update({
    where: { id: saleId },
    data: { status: refundTotal >= sale.total - 0.02 ? 'RETURNED' : 'PARTIAL_RETURN' },
  });

  emitRealtime('return:created', { saleId, receiptNumber: sale.receiptNumber, refundTotal });
  res.status(201).json(returnRecord);
});
