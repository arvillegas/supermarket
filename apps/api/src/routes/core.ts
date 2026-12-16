import { Router } from 'express';
import { prisma } from '../prisma.js';
import { emitRealtime } from '../realtime.js';

export const coreRouter = Router();

coreRouter.get('/bootstrap', async (_req, res) => {
  const [rawUsers, terminals, departments, products] = await Promise.all([
    prisma.user.findMany({ where: { active: true }, orderBy: { role: 'asc' } }),
    prisma.terminal.findMany({ orderBy: { code: 'asc' } }),
    prisma.department.findMany({ orderBy: { code: 'asc' } }),
    prisma.product.findMany({
      where: { active: true },
      include: { department: true, lots: { orderBy: { expiresAt: 'asc' } } },
      orderBy: [{ department: { code: 'asc' } }, { nameEn: 'asc' }],
    }),
  ]);
  const users = rawUsers.map(({ passwordHash: _ph, ...safe }) => safe);

  res.json({
    store: {
      name: process.env.STORE_NAME || 'FreshMarket USA',
      address: process.env.STORE_ADDRESS || '1420 Oak Ridge Blvd, Austin, TX 78704',
      phone: process.env.STORE_PHONE || '(512) 555-0194',
      defaultSalesTax: Number(process.env.DEFAULT_SALES_TAX || 0.0825),
    },
    users,
    terminals,
    departments,
    products,
  });
});

coreRouter.get('/dashboard', async (_req, res) => {
  const [
    sales,
    pendingApprovals,
    expiringLots,
    shrinkage,
    onlineOrders,
    assets,
    stands,
    terminals,
    lowStockProducts,
  ] = await Promise.all([
    prisma.sale.findMany({ include: { items: true, payments: true }, orderBy: { createdAt: 'desc' }, take: 50 }),
    prisma.managerApproval.count({ where: { status: 'PENDING' } }),
    prisma.inventoryLot.findMany({
      where: { status: { in: ['EXPIRING_SOON', 'CLEARANCE'] } },
      include: { product: { include: { department: true } } },
      orderBy: { expiresAt: 'asc' },
    }),
    prisma.shrinkageRecord.findMany({ include: { product: true }, orderBy: { createdAt: 'desc' } }),
    prisma.onlineOrder.findMany({ orderBy: { createdAt: 'desc' } }),
    prisma.fixedAsset.findMany(),
    prisma.stand.findMany({ include: { department: true } }),
    prisma.terminal.findMany({ orderBy: { code: 'asc' } }),
    prisma.product.findMany({ where: { active: true }, include: { department: true } }),
  ]);

  const completedSales = sales.filter((s) => s.status !== 'VOIDED');
  const todayRevenue = completedSales.reduce((acc, s) => acc + s.total, 0);
  const totalTaxCollected = completedSales.reduce((acc, s) => acc + s.taxTotal, 0);
  const totalShrinkageCost = shrinkage.reduce((acc, r) => acc + r.costImpact, 0);
  const standRentIncome = stands.reduce((acc, s) => acc + s.monthlyRentUsd, 0);
  const tempAlerts = assets.filter((a) => a.hasTempSensor && a.currentTempF != null && a.maxTempF != null && a.currentTempF > a.maxTempF);
  const lowFloorAlerts = lowStockProducts.filter((p) => p.stockFloor <= p.reorderPoint * 0.5 && p.stockBackroom > 0);
  const activeOrders = onlineOrders.filter((o) => !['DELIVERED', 'CANCELLED'].includes(o.status));

  res.json({
    kpis: {
      todayRevenue: Number(todayRevenue.toFixed(2)),
      salesCount: completedSales.length,
      totalTaxCollected: Number(totalTaxCollected.toFixed(2)),
      pendingApprovals,
      expiringLotsCount: expiringLots.length,
      totalShrinkageCost: Number(totalShrinkageCost.toFixed(2)),
      activeOnlineOrders: activeOrders.length,
      standRentIncome,
      tempAlertsCount: tempAlerts.length,
      lowFloorAlertsCount: lowFloorAlerts.length,
    },
    terminals,
    tempAlerts,
    expiringLots,
    lowFloorAlerts: lowFloorAlerts.slice(0, 8),
    recentSales: sales.slice(0, 10),
  });
});

coreRouter.get('/products', async (req, res) => {
  const { q, departmentId } = req.query;
  const products = await prisma.product.findMany({
    where: {
      active: true,
      ...(departmentId ? { departmentId: String(departmentId) } : {}),
      ...(q
        ? {
            OR: [
              { nameEn: { contains: String(q), mode: 'insensitive' } },
              { nameEs: { contains: String(q), mode: 'insensitive' } },
              { sku: { contains: String(q), mode: 'insensitive' } },
              { upc: { contains: String(q) } },
              { scalePlu: { contains: String(q) } },
            ],
          }
        : {}),
    },
    include: { department: true, lots: { orderBy: { expiresAt: 'asc' } } },
    orderBy: { nameEn: 'asc' },
  });
  res.json(products);
});

coreRouter.post('/products', async (req, res) => {
  const b = req.body;
  const product = await prisma.product.create({
    data: {
      sku: b.sku,
      upc: b.upc,
      scalePlu: b.scalePlu || null,
      nameEn: b.nameEn,
      nameEs: b.nameEs || b.nameEn,
      departmentId: b.departmentId,
      price: Number(b.price),
      cost: Number(b.cost || b.price * 0.6),
      unitType: b.unitType || 'EACH',
      taxable: Boolean(b.taxable),
      snapEligible: Boolean(b.snapEligible),
      ageRestricted: Number(b.ageRestricted || 0),
      expectedWeightLb: Number(b.expectedWeightLb || 1),
      aisle: b.aisle || 'Aisle 1',
      standCode: b.standCode || null,
      stockFloor: Number(b.stockFloor || 10),
      stockBackroom: Number(b.stockBackroom || 20),
      reorderPoint: Number(b.reorderPoint || 10),
      size: b.size || null,
      color: b.color || null,
      imageEmoji: b.imageEmoji || '🛒',
      promoType: b.promoType || 'NONE',
      promoValue: b.promoValue ? Number(b.promoValue) : null,
      promoLabelEn: b.promoLabelEn || null,
      promoLabelEs: b.promoLabelEs || null,
    },
    include: { department: true },
  });
  res.status(201).json(product);
});

// Apply automatic expiry clearance markdown (-30% or custom %)
coreRouter.post('/products/:id/clearance', async (req, res) => {
  const { id } = req.params;
  const discountPct = Number(req.body.discountPct || 30);

  const product = await prisma.product.update({
    where: { id },
    data: {
      promoType: 'CLEARANCE',
      promoValue: discountPct,
      promoLabelEn: `${discountPct}% OFF — Fresh Clearance`,
      promoLabelEs: `${discountPct}% DESC — Liquidación por Caducidad`,
    },
    include: { department: true, lots: true },
  });

  await prisma.inventoryLot.updateMany({
    where: { productId: id, status: 'EXPIRING_SOON' },
    data: { status: 'CLEARANCE' },
  });

  // Auto-queue Red Clearance Shelf Tag!
  await prisma.shelfTagJob.create({
    data: {
      productId: id,
      tagType: 'CLEARANCE_RED',
      oldPrice: product.price,
      newPrice: Number((product.price * (1 - discountPct / 100)).toFixed(2)),
      promoText: `${discountPct}% OFF — FRESH CLEARANCE`,
      status: 'PENDING',
    },
  });

  emitRealtime('catalog:updated', { productId: id, promoType: 'CLEARANCE', discountPct });
  res.json(product);
});

// Transfer stock from Backroom to Sales Floor (solves empty shelf alert!)
coreRouter.post('/products/:id/restock-floor', async (req, res) => {
  const { id } = req.params;
  const qty = Number(req.body.quantity || 10);

  const existing = await prisma.product.findUnique({ where: { id } });
  if (!existing) return res.status(404).json({ error: 'Product not found' });

  const moveQty = Math.min(qty, existing.stockBackroom);
  if (moveQty <= 0) return res.status(400).json({ error: 'No backroom stock available' });

  const updated = await prisma.product.update({
    where: { id },
    data: {
      stockBackroom: { decrement: moveQty },
      stockFloor: { increment: moveQty },
    },
    include: { department: true },
  });

  await prisma.stockMovement.create({
    data: {
      productId: id,
      type: 'TRANSFER_TO_FLOOR',
      quantity: moveQty,
      location: 'FLOOR',
      unitCost: existing.cost,
      notes: 'Restocked sales floor from backroom',
    },
  });

  if (existing.standCode) {
    await prisma.stand.updateMany({
      where: { code: existing.standCode },
      data: { fillLevelPct: 92 },
    });
  }

  emitRealtime('inventory:updated', { productId: id });
  res.json(updated);
});

coreRouter.patch('/products/:id', async (req, res) => {
  const b = req.body;
  const data: any = {};
  if (b.sku !== undefined) data.sku = String(b.sku);
  if (b.upc !== undefined) data.upc = String(b.upc);
  if (b.scalePlu !== undefined) data.scalePlu = b.scalePlu ? String(b.scalePlu) : null;
  if (b.nameEn !== undefined) data.nameEn = String(b.nameEn);
  if (b.nameEs !== undefined) data.nameEs = String(b.nameEs);
  if (b.departmentId !== undefined) data.departmentId = String(b.departmentId);
  if (b.price !== undefined) data.price = Number(b.price);
  if (b.cost !== undefined) data.cost = Number(b.cost);
  if (b.unitType !== undefined) data.unitType = String(b.unitType);
  if (b.taxable !== undefined) data.taxable = Boolean(b.taxable);
  if (b.snapEligible !== undefined) data.snapEligible = Boolean(b.snapEligible);
  if (b.ageRestricted !== undefined) data.ageRestricted = Number(b.ageRestricted);
  if (b.aisle !== undefined) data.aisle = String(b.aisle);
  if (b.stockFloor !== undefined) data.stockFloor = Number(b.stockFloor);
  if (b.stockBackroom !== undefined) data.stockBackroom = Number(b.stockBackroom);
  if (b.reorderPoint !== undefined) data.reorderPoint = Number(b.reorderPoint);
  if (b.imageEmoji !== undefined) data.imageEmoji = String(b.imageEmoji);
  if (b.promoType !== undefined) data.promoType = String(b.promoType);
  if (b.promoValue !== undefined) data.promoValue = b.promoValue === '' || b.promoValue === null ? null : Number(b.promoValue);
  if (b.promoLabelEn !== undefined) data.promoLabelEn = b.promoLabelEn || null;
  if (b.promoLabelEs !== undefined) data.promoLabelEs = b.promoLabelEs || null;
  if (b.active !== undefined) data.active = Boolean(b.active);

  const before = await prisma.product.findUnique({ where: { id: req.params.id } });
  const updated = await prisma.product.update({
    where: { id: req.params.id },
    data,
    include: { department: true, lots: true },
  });
  if (before && b.price !== undefined && Number(b.price) !== before.price) {
    await prisma.shelfTagJob.create({
      data: {
        productId: updated.id,
        tagType: updated.promoType !== 'NONE' ? 'PROMO_YELLOW' : 'REGULAR_WHITE',
        oldPrice: before.price,
        newPrice: updated.price,
        promoText: 'PRICE CHANGE — UPDATE SHELF TAG',
        status: 'PENDING',
      },
    });
  }
  emitRealtime('catalog:updated', { productId: updated.id });
  res.json(updated);
});

coreRouter.delete('/products/:id', async (req, res) => {
  await prisma.product.update({ where: { id: req.params.id }, data: { active: false } });
  emitRealtime('catalog:updated', { productId: req.params.id });
  res.json({ deleted: true });
});

coreRouter.post('/departments', async (req, res) => {
  const b = req.body;
  const dept = await prisma.department.create({
    data: {
      code: String(b.code).toUpperCase(),
      nameEn: String(b.nameEn),
      nameEs: String(b.nameEs || b.nameEn),
      taxRate: Number(b.taxRate ?? 0),
      snapEligibleDefault: Boolean(b.snapEligibleDefault),
      isWeightedDefault: Boolean(b.isWeightedDefault),
      ageRestrictedDefault: Boolean(b.ageRestrictedDefault),
      aisleRange: String(b.aisleRange || 'Aisle 9'),
      color: String(b.color || '#10b981'),
    },
  });
  res.status(201).json(dept);
});

coreRouter.patch('/terminals/:id/status', async (req, res) => {
  const { id } = req.params;
  const { status, currentAlert } = req.body;
  const terminal = await prisma.terminal.update({
    where: { id },
    data: { status, currentAlert: currentAlert ?? null },
  });
  emitRealtime('terminal:updated', terminal);
  res.json(terminal);
});
