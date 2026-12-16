import { Router } from 'express';
import { round2 } from '@supermercado/shared';
import { prisma } from '../prisma.js';
import { emitRealtime } from '../realtime.js';

export const erpRouter = Router();

// --- INVENTORY LOTS, EXPIRED PRODUCTS CONTROL (FEFO) & KARDEX ---
erpRouter.get('/inventory/lots', async (_req, res) => {
  const lots = await prisma.inventoryLot.findMany({
    include: { product: { include: { department: true } } },
    orderBy: { expiresAt: 'asc' },
  });
  res.json(lots);
});

erpRouter.get('/inventory/expiry-control', async (_req, res) => {
  const lots = await prisma.inventoryLot.findMany({
    include: { product: { include: { department: true } } },
    orderBy: { expiresAt: 'asc' },
  });

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const endOfToday = startOfToday + 86400000 - 1;

  const enriched = lots.map((l) => {
    const expMs = new Date(l.expiresAt).getTime();
    const daysRemaining = Math.floor((expMs - startOfToday) / 86400000);
    const totalQty = round2(l.qtyFloor + l.qtyBackroom);
    const costAtRisk = round2(totalQty * l.product.cost);

    let bucket: 'DISPOSED' | 'EXPIRED' | 'EXPIRES_TODAY' | 'EXPIRING_SOON' | 'CLEARANCE' | 'ACTIVE';
    if (l.status === 'DISPOSED' || totalQty <= 0) {
      bucket = 'DISPOSED';
    } else if (expMs < startOfToday) {
      bucket = 'EXPIRED';
    } else if (expMs <= endOfToday) {
      bucket = 'EXPIRES_TODAY';
    } else if (l.status === 'CLEARANCE') {
      bucket = 'CLEARANCE';
    } else if (daysRemaining <= 5) {
      bucket = 'EXPIRING_SOON';
    } else {
      bucket = 'ACTIVE';
    }

    return {
      ...l,
      daysRemaining,
      totalQty,
      costAtRisk,
      bucket,
    };
  });

  const expired = enriched.filter((l) => l.bucket === 'EXPIRED');
  const expiresToday = enriched.filter((l) => l.bucket === 'EXPIRES_TODAY');
  const expiringSoon = enriched.filter((l) => l.bucket === 'EXPIRING_SOON' || l.bucket === 'CLEARANCE');
  const disposed = enriched.filter((l) => l.bucket === 'DISPOSED');

  res.json({
    summary: {
      expiredCount: expired.length,
      expiredUnits: round2(expired.reduce((a, l) => a + l.totalQty, 0)),
      expiredCostAtRisk: round2(expired.reduce((a, l) => a + l.costAtRisk, 0)),
      expiresTodayCount: expiresToday.length,
      expiringSoonCount: expiringSoon.length,
      urgentTotal: expired.length + expiresToday.length,
      disposedCount: disposed.length,
    },
    lots: enriched,
  });
});

// Register new product lot with expiration date
erpRouter.post('/inventory/lots', async (req, res) => {
  const { productId, lotNumber, expiresAt, qtyFloor = 0, qtyBackroom = 0 } = req.body;
  if (!productId || !lotNumber || !expiresAt) {
    return res.status(400).json({ error: 'productId, lotNumber, and expiresAt are required' });
  }
  const expDate = new Date(expiresAt);
  const days = Math.floor((expDate.getTime() - Date.now()) / 86400000);
  const status = days < 0 ? 'EXPIRED' : days <= 5 ? 'EXPIRING_SOON' : 'ACTIVE';

  const lot = await prisma.inventoryLot.create({
    data: {
      productId,
      lotNumber: String(lotNumber).trim(),
      expiresAt: expDate,
      qtyFloor: Number(qtyFloor),
      qtyBackroom: Number(qtyBackroom),
      status,
    },
    include: { product: { include: { department: true } } },
  });

  if (Number(qtyFloor) > 0 || Number(qtyBackroom) > 0) {
    await prisma.product.update({
      where: { id: productId },
      data: {
        stockFloor: { increment: Number(qtyFloor) },
        stockBackroom: { increment: Number(qtyBackroom) },
      },
    });
  }

  res.status(201).json(lot);
});

// Quarantine & Dispose Expired Lot -> deducts stock, logs Shrinkage (EXPIRED) + Kardex movement
erpRouter.post('/inventory/lots/:id/dispose', async (req, res) => {
  const lot = await prisma.inventoryLot.findUnique({
    where: { id: req.params.id },
    include: { product: true },
  });
  if (!lot) return res.status(404).json({ error: 'Lot not found' });

  const totalQty = round2(lot.qtyFloor + lot.qtyBackroom);
  const costImpact = round2(totalQty * lot.product.cost);
  const reporter = await prisma.user.findFirst({ where: { role: { in: ['MANAGER', 'ADMIN'] } } });
  const notes = req.body.notes || `Expired lot ${lot.lotNumber} pulled from shelf & disposed (FDA Food Safety)`;

  const updatedLot = await prisma.inventoryLot.update({
    where: { id: lot.id },
    data: { qtyFloor: 0, qtyBackroom: 0, status: 'DISPOSED' },
    include: { product: { include: { department: true } } },
  });

  if (totalQty > 0) {
    await prisma.product.update({
      where: { id: lot.productId },
      data: {
        stockFloor: { decrement: Math.min(lot.qtyFloor, lot.product.stockFloor) },
        stockBackroom: { decrement: Math.min(lot.qtyBackroom, lot.product.stockBackroom) },
      },
    });

    await prisma.shrinkageRecord.create({
      data: {
        productId: lot.productId,
        lotNumber: lot.lotNumber,
        reason: 'EXPIRED',
        quantity: totalQty,
        costImpact,
        notes,
        reportedById: reporter!.id,
      },
    });

    await prisma.stockMovement.create({
      data: {
        productId: lot.productId,
        type: 'SHRINKAGE',
        quantity: -totalQty,
        location: 'FLOOR',
        unitCost: lot.product.cost,
        referenceId: lot.lotNumber,
        userId: reporter?.id,
        notes,
      },
    });
  }

  emitRealtime('lot:disposed', { lotNumber: lot.lotNumber, productName: lot.product.nameEn, totalQty, costImpact });
  res.json({ lot: updatedLot, disposedQty: totalQty, costImpact });
});

erpRouter.get('/inventory/movements', async (_req, res) => {
  const movements = await prisma.stockMovement.findMany({
    include: { product: true, user: true },
    orderBy: { createdAt: 'desc' },
    take: 80,
  });
  res.json(movements);
});

// --- SHRINKAGE / MERMAS ---
erpRouter.get('/shrinkage', async (_req, res) => {
  const records = await prisma.shrinkageRecord.findMany({
    include: { product: { include: { department: true } }, reportedBy: true },
    orderBy: { createdAt: 'desc' },
  });
  res.json(records);
});

erpRouter.post('/shrinkage', async (req, res) => {
  const { productId, lotNumber, reason, quantity, notes, reportedById } = req.body;
  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product) return res.status(404).json({ error: 'Product not found' });

  const qty = Number(quantity);
  const costImpact = round2(qty * product.cost);
  const reporter = reportedById
    ? await prisma.user.findUnique({ where: { id: reportedById } })
    : await prisma.user.findFirst({ where: { role: 'MANAGER' } });

  const record = await prisma.shrinkageRecord.create({
    data: {
      productId,
      lotNumber: lotNumber || null,
      reason,
      quantity: qty,
      costImpact,
      notes: notes || null,
      reportedById: reporter!.id,
    },
    include: { product: { include: { department: true } }, reportedBy: true },
  });

  await prisma.product.update({
    where: { id: productId },
    data: { stockFloor: { decrement: Math.min(qty, product.stockFloor) } },
  });

  await prisma.stockMovement.create({
    data: {
      productId,
      type: 'SHRINKAGE',
      quantity: -qty,
      location: 'FLOOR',
      unitCost: product.cost,
      referenceId: record.id,
      userId: reporter?.id,
      notes: `Shrinkage (${reason}): ${notes || ''}`,
    },
  });

  emitRealtime('shrinkage:created', record);
  res.status(201).json(record);
});

// --- SUPPLIERS & PURCHASE ORDERS (BLIND DOCK RECEIVING) ---
erpRouter.get('/suppliers', async (_req, res) => {
  const suppliers = await prisma.supplier.findMany({
    include: { purchaseOrders: { orderBy: { createdAt: 'desc' } } },
    orderBy: { name: 'asc' },
  });
  res.json(suppliers);
});

erpRouter.post('/suppliers', async (req, res) => {
  const b = req.body;
  const supplier = await prisma.supplier.create({
    data: {
      code: b.code || `SUP-${Date.now().toString().slice(-4)}`,
      name: b.name,
      category: b.category || 'General',
      contactName: b.contactName || 'Account Rep',
      phone: b.phone || '(512) 555-0000',
      email: b.email || 'orders@supplier.com',
      paymentTerms: b.paymentTerms || 'Net 30',
      leadTimeDays: Number(b.leadTimeDays || 3),
    },
  });
  res.status(201).json(supplier);
});

erpRouter.get('/purchase-orders', async (_req, res) => {
  const pos = await prisma.purchaseOrder.findMany({
    include: {
      supplier: true,
      items: { include: { product: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  res.json(pos);
});

erpRouter.post('/purchase-orders', async (req, res) => {
  const { supplierId, items, expectedDays = 2 } = req.body;
  const count = await prisma.purchaseOrder.count();
  const poNumber = `PO-2026-${String(1045 + count)}`;

  const totalCost = round2(
    (items || []).reduce((acc: number, i: any) => acc + Number(i.orderedQty) * Number(i.unitCost), 0),
  );

  const po = await prisma.purchaseOrder.create({
    data: {
      poNumber,
      supplierId,
      status: 'SENT',
      totalCost,
      expectedAt: new Date(Date.now() + Number(expectedDays) * 86400000),
      items: {
        create: (items || []).map((i: any) => ({
          productId: i.productId,
          orderedQty: Number(i.orderedQty),
          unitCost: Number(i.unitCost),
        })),
      },
    },
    include: { supplier: true, items: { include: { product: true } } },
  });
  res.status(201).json(po);
});

// Blind Dock Receiving: clerk submits counted qty per line -> updates Backroom/Floor stock, Kardex & auto-creates Supplier Bill (AP)!
erpRouter.post('/purchase-orders/:id/receive', async (req, res) => {
  const { counts, notes, destination = 'BACKROOM' } = req.body; // destination: BACKROOM | FLOOR | SPLIT_50_50
  const po = await prisma.purchaseOrder.findUnique({
    where: { id: req.params.id },
    include: { items: true, supplier: true },
  });
  if (!po) return res.status(404).json({ error: 'Purchase order not found' });

  let actualReceivedCost = 0;

  for (const item of po.items) {
    const entry = (counts || []).find((c: any) => c.itemId === item.id);
    const receivedQty = entry != null ? Number(entry.receivedQty) : item.orderedQty;
    const discrepancy = round2(receivedQty - item.orderedQty);
    actualReceivedCost = round2(actualReceivedCost + receivedQty * item.unitCost);

    await prisma.purchaseOrderItem.update({
      where: { id: item.id },
      data: { receivedQty, discrepancy },
    });

    if (receivedQty > 0) {
      const toFloor =
        destination === 'FLOOR' ? receivedQty : destination === 'SPLIT_50_50' ? round2(receivedQty / 2) : 0;
      const toBackroom = round2(receivedQty - toFloor);

      await prisma.product.update({
        where: { id: item.productId },
        data: {
          ...(toFloor > 0 ? { stockFloor: { increment: toFloor } } : {}),
          ...(toBackroom > 0 ? { stockBackroom: { increment: toBackroom } } : {}),
        },
      });
      await prisma.stockMovement.create({
        data: {
          productId: item.productId,
          type: 'PURCHASE_RECEIPT',
          quantity: receivedQty,
          location: destination === 'FLOOR' ? 'FLOOR' : 'BACKROOM',
          unitCost: item.unitCost,
          referenceId: po.poNumber,
          notes: `Dock receipt -> ${destination} (${discrepancy === 0 ? 'exact match' : `variance ${discrepancy}`})`,
        },
      });
    }
  }

  const updated = await prisma.purchaseOrder.update({
    where: { id: po.id },
    data: {
      status: 'RECEIVED',
      receivedAt: new Date(),
      blindCountNotes: notes || `Received at dock -> ${destination} via blind count`,
    },
    include: { supplier: true, items: { include: { product: true } } },
  });

  // Auto-create Accounts Payable SupplierBill based on supplier paymentTerms (Net 7 / 15 / 30 / 45)
  const netDaysMatch = po.supplier.paymentTerms.match(/\d+/);
  const netDays = netDaysMatch ? Number(netDaysMatch[0]) : 30;
  const billCount = await prisma.supplierBill.count();
  const bill = await prisma.supplierBill.create({
    data: {
      billNumber: `BILL-2026-${String(billCount + 1).padStart(4, '0')}`,
      supplierId: po.supplierId,
      poId: po.id,
      amountTotal: actualReceivedCost > 0 ? actualReceivedCost : po.totalCost,
      amountPaid: 0,
      balanceDue: actualReceivedCost > 0 ? actualReceivedCost : po.totalCost,
      dueDate: new Date(Date.now() + netDays * 86400000),
      status: 'PENDING',
      notes: `Auto-generated from Dock Receipt ${po.poNumber} (${po.supplier.paymentTerms})`,
    },
  });

  emitRealtime('inventory:updated', { poNumber: updated.poNumber, billNumber: bill.billNumber });
  res.json({ ...updated, generatedBill: bill });
});

// --- STANDS / PLANOGRAM ---
erpRouter.get('/stands', async (_req, res) => {
  const stands = await prisma.stand.findMany({
    include: { department: true },
    orderBy: { code: 'asc' },
  });
  res.json(stands);
});

erpRouter.patch('/stands/:id', async (req, res) => {
  const { fillLevelPct, rentedByBrand, monthlyRentUsd } = req.body;
  const stand = await prisma.stand.update({
    where: { id: req.params.id },
    data: {
      ...(fillLevelPct !== undefined ? { fillLevelPct: Number(fillLevelPct) } : {}),
      ...(rentedByBrand !== undefined ? { rentedByBrand: rentedByBrand || null } : {}),
      ...(monthlyRentUsd !== undefined ? { monthlyRentUsd: Number(monthlyRentUsd) } : {}),
    },
    include: { department: true },
  });
  res.json(stand);
});

// --- FIXED ASSETS / MOBILIARIO & IOT COOLER SENSORS ---
erpRouter.get('/assets', async (_req, res) => {
  const assets = await prisma.fixedAsset.findMany({
    include: { maintenances: { orderBy: { performedAt: 'desc' } } },
    orderBy: { assetTag: 'asc' },
  });
  res.json(assets);
});

erpRouter.post('/assets', async (req, res) => {
  const b = req.body;
  const asset = await prisma.fixedAsset.create({
    data: {
      assetTag: b.assetTag || `AST-${Date.now().toString().slice(-4)}`,
      nameEn: b.nameEn,
      nameEs: b.nameEs || b.nameEn,
      category: b.category || 'SHELVING',
      brand: b.brand || 'Generic',
      model: b.model || 'Standard',
      serialNumber: b.serialNumber || `SN-${Date.now()}`,
      location: b.location || 'Sales Floor',
      status: 'OPERATIONAL',
      purchaseDate: new Date(b.purchaseDate || Date.now()),
      warrantyUntil: new Date(b.warrantyUntil || Date.now() + 365 * 3 * 86400000),
      purchaseCost: Number(b.purchaseCost || 1000),
      hasTempSensor: Boolean(b.hasTempSensor),
      currentTempF: b.hasTempSensor ? Number(b.currentTempF ?? 37) : null,
      minTempF: b.hasTempSensor ? Number(b.minTempF ?? 33) : null,
      maxTempF: b.hasTempSensor ? Number(b.maxTempF ?? 40) : null,
    },
    include: { maintenances: true },
  });
  res.status(201).json(asset);
});

// Update / Simulate IoT Cold Chain Temperature Sensor Reading
erpRouter.post('/assets/:id/temp', async (req, res) => {
  const tempF = Number(req.body.tempF);
  const existing = await prisma.fixedAsset.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: 'Asset not found' });

  const isAlert =
    (existing.maxTempF != null && tempF > existing.maxTempF) ||
    (existing.minTempF != null && tempF < existing.minTempF);

  const updated = await prisma.fixedAsset.update({
    where: { id: existing.id },
    data: {
      currentTempF: tempF,
      status: isAlert ? 'ALERT' : 'OPERATIONAL',
    },
    include: { maintenances: true },
  });

  if (isAlert) {
    emitRealtime('asset:temp_alert', {
      assetTag: updated.assetTag,
      name: updated.nameEn,
      tempF,
      maxTempF: updated.maxTempF,
    });
  }
  res.json(updated);
});

erpRouter.post('/assets/:id/maintenance', async (req, res) => {
  const { type, description, cost, technician } = req.body;
  const log = await prisma.assetMaintenance.create({
    data: {
      assetId: req.params.id,
      type: type || 'PREVENTIVE',
      description: description || 'Scheduled inspection completed',
      cost: Number(cost || 0),
      technician: technician || 'Store Facilities Tech',
      nextDueAt: new Date(Date.now() + 90 * 86400000),
    },
  });
  await prisma.fixedAsset.update({
    where: { id: req.params.id },
    data: { status: 'OPERATIONAL' },
  });
  res.status(201).json(log);
});

// --- INVOICES (US Commercial & Tax-Exempt B2B Invoices) ---
erpRouter.get('/invoices', async (_req, res) => {
  const invoices = await prisma.invoice.findMany({
    include: { sale: { include: { items: true, payments: true } } },
    orderBy: { issuedAt: 'desc' },
  });
  res.json(invoices);
});

erpRouter.post('/invoices', async (req, res) => {
  const { receiptNumber, customerName, companyName, taxExemptId, billingAddress, email } = req.body;
  const sale = await prisma.sale.findUnique({ where: { receiptNumber } });
  if (!sale) return res.status(404).json({ error: `Receipt ${receiptNumber} not found` });

  const count = await prisma.invoice.count();
  const invoiceNumber = `INV-2026-${String(count + 1).padStart(4, '0')}`;

  const invoice = await prisma.invoice.create({
    data: {
      invoiceNumber,
      saleId: sale.id,
      customerName: customerName || sale.customerName || 'Valued Customer',
      companyName: companyName || null,
      taxExemptId: taxExemptId || sale.taxExemptId || null,
      billingAddress: billingAddress || 'Austin, TX',
      email: email || sale.customerEmail || 'billing@example.com',
      subtotal: round2(sale.subtotal - sale.discountTotal),
      taxAmount: sale.taxTotal,
      total: sale.total,
    },
    include: { sale: { include: { items: true, payments: true } } },
  });
  res.status(201).json(invoice);
});
