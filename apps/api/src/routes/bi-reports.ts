import { Router } from 'express';
import { round2 } from '@supermercado/shared';
import { prisma } from '../prisma.js';
import { emitRealtime } from '../realtime.js';

export const biReportsRouter = Router();

const DAY_LABELS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_LABELS_ES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

// ==================== UNIFIED INTELLIGENT BI HUB (ALL 7 REPORTS) ====================
biReportsRouter.get('/reports/bi', async (_req, res) => {
  const [
    departments,
    products,
    sales,
    shrinkage,
    returns,
    shifts,
    approvals,
    timeEntries,
    users,
    suppliers,
    purchaseOrders,
    supplierReturns,
    supplierBills,
    onlineOrders,
    campaigns,
    coupons,
    stands,
    invoices,
  ] = await Promise.all([
    prisma.department.findMany({ orderBy: { code: 'asc' } }),
    prisma.product.findMany({ where: { active: true }, include: { department: true } }),
    prisma.sale.findMany({
      include: {
        cashier: true,
        terminal: true,
        payments: true,
        items: { include: { product: { include: { department: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.shrinkageRecord.findMany({
      include: { product: { include: { department: true } }, reportedBy: true },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.returnRecord.findMany({
      include: { sale: true },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.cashierShift.findMany({
      include: { cashier: true, terminal: true },
      orderBy: { openedAt: 'desc' },
    }),
    prisma.managerApproval.findMany({
      include: { requestedBy: true, approvedBy: true, terminal: true },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.timeEntry.findMany({ include: { user: true } }),
    prisma.user.findMany({
      include: {
        customerOrders: { orderBy: { createdAt: 'desc' } },
        loyaltyTransactions: true,
      },
    }),
    prisma.supplier.findMany({ where: { active: true }, orderBy: { name: 'asc' } }),
    prisma.purchaseOrder.findMany({ include: { items: true, supplier: true } }),
    prisma.supplierReturn.findMany({ include: { supplier: true, product: true } }),
    prisma.supplierBill.findMany({ include: { supplier: true } }),
    prisma.onlineOrder.findMany({
      include: { items: { include: { product: true } }, picker: true, driver: true },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.offerCampaign.findMany({ include: { product: true, department: true } }),
    prisma.digitalCoupon.findMany({ include: { clippedBy: true } }),
    prisma.stand.findMany({ include: { department: true }, orderBy: { monthlyRentUsd: 'desc' } }),
    prisma.invoice.findMany(),
  ]);

  const completedSales = sales.filter((s) => s.status !== 'VOIDED');
  const productById = new Map(products.map((p) => [p.id, p]));

  // =========================================================================
  // 1. TRUE MARGIN VS. SHRINKAGE & GMROI + ABC MATRIX
  // =========================================================================
  const deptTrueMap = new Map<
    string,
    {
      departmentId: string;
      code: string;
      nameEn: string;
      nameEs: string;
      color: string;
      netRevenue: number;
      cogs: number;
      grossProfit: number;
      promoDiscount: number;
      shrinkageCost: number;
      returnImpact: number;
      inventoryCostValue: number;
      skuCount: number;
    }
  >();

  for (const d of departments) {
    deptTrueMap.set(d.id, {
      departmentId: d.id,
      code: d.code,
      nameEn: d.nameEn,
      nameEs: d.nameEs,
      color: d.color,
      netRevenue: 0,
      cogs: 0,
      grossProfit: 0,
      promoDiscount: 0,
      shrinkageCost: 0,
      returnImpact: 0,
      inventoryCostValue: 0,
      skuCount: 0,
    });
  }

  const skuTrueMap = new Map<
    string,
    {
      productId: string;
      sku: string;
      nameEn: string;
      nameEs: string;
      emoji: string;
      deptCode: string;
      unitsSold: number;
      netRevenue: number;
      cogs: number;
      promoDiscount: number;
      shrinkageCost: number;
      inventoryValue: number;
      totalStock: number;
    }
  >();

  for (const p of products) {
    const totalStock = round2(p.stockFloor + p.stockBackroom);
    const invVal = round2(totalStock * p.cost);
    skuTrueMap.set(p.id, {
      productId: p.id,
      sku: p.sku,
      nameEn: p.nameEn,
      nameEs: p.nameEs,
      emoji: p.imageEmoji,
      deptCode: p.department.code,
      unitsSold: 0,
      netRevenue: 0,
      cogs: 0,
      promoDiscount: 0,
      shrinkageCost: 0,
      inventoryValue: invVal,
      totalStock,
    });
    const dm = deptTrueMap.get(p.departmentId);
    if (dm) {
      dm.inventoryCostValue = round2(dm.inventoryCostValue + invVal);
      dm.skuCount += 1;
    }
  }

  for (const s of completedSales) {
    for (const item of s.items) {
      if (item.voided) continue;
      const prod = productById.get(item.productId) || item.product;
      const net = round2(item.lineTotal - item.taxAmount);
      const cost = round2((prod?.cost ?? item.unitPrice * 0.6) * item.quantity);
      const skuRow = skuTrueMap.get(item.productId);
      if (skuRow) {
        skuRow.unitsSold = round2(skuRow.unitsSold + item.quantity);
        skuRow.netRevenue = round2(skuRow.netRevenue + net);
        skuRow.cogs = round2(skuRow.cogs + cost);
        skuRow.promoDiscount = round2(skuRow.promoDiscount + item.discount);
      }
      if (prod?.departmentId && deptTrueMap.has(prod.departmentId)) {
        const dm = deptTrueMap.get(prod.departmentId)!;
        dm.netRevenue = round2(dm.netRevenue + net);
        dm.cogs = round2(dm.cogs + cost);
        dm.promoDiscount = round2(dm.promoDiscount + item.discount);
      }
    }
  }

  for (const sh of shrinkage) {
    const skuRow = skuTrueMap.get(sh.productId);
    if (skuRow) skuRow.shrinkageCost = round2(skuRow.shrinkageCost + sh.costImpact);
    const dm = deptTrueMap.get(sh.product.departmentId);
    if (dm) dm.shrinkageCost = round2(dm.shrinkageCost + sh.costImpact);
  }

  // Distribute ReturnRecord financial impact by department from itemsJson
  for (const ret of returns) {
    let attributed = false;
    try {
      const parsed = JSON.parse(ret.itemsJson || '[]');
      if (Array.isArray(parsed)) {
        for (const it of parsed) {
          const prod = productById.get(it.productId);
          if (prod && deptTrueMap.has(prod.departmentId)) {
            const dm = deptTrueMap.get(prod.departmentId)!;
            const impact = round2((it.refundAmount || prod.price * (it.quantity || 1)));
            dm.returnImpact = round2(dm.returnImpact + impact);
            attributed = true;
          }
        }
      }
    } catch {
      // ignore malformed JSON
    }
    if (!attributed && departments[0]) {
      const dm = deptTrueMap.get(departments[0].id);
      if (dm) dm.returnImpact = round2(dm.returnImpact + ret.refundTotal);
    }
  }

  const trueMarginByDept = Array.from(deptTrueMap.values())
    .map((d) => {
      const grossProfit = round2(d.netRevenue - d.cogs);
      const trueNetProfit = round2(grossProfit - d.shrinkageCost - d.returnImpact);
      const grossMarginPct = d.netRevenue > 0 ? round2((grossProfit / d.netRevenue) * 100) : 0;
      const trueMarginPct = d.netRevenue > 0 ? round2((trueNetProfit / d.netRevenue) * 100) : 0;
      const shrinkRatePct = d.netRevenue > 0 ? round2((d.shrinkageCost / d.netRevenue) * 100) : 0;
      const gmroi = d.inventoryCostValue > 0 ? round2((trueNetProfit * 12) / d.inventoryCostValue) : 0;
      return {
        ...d,
        grossProfit,
        trueNetProfit,
        grossMarginPct,
        trueMarginPct,
        shrinkRatePct,
        gmroi,
      };
    })
    .sort((a, b) => b.trueNetProfit - a.trueNetProfit);

  const skuMatrix = Array.from(skuTrueMap.values())
    .map((sk) => {
      const grossProfit = round2(sk.netRevenue - sk.cogs);
      const trueNetProfit = round2(grossProfit - sk.shrinkageCost);
      const trueMarginPct = sk.netRevenue > 0 ? round2((trueNetProfit / sk.netRevenue) * 100) : 0;
      const gmroi = sk.inventoryValue > 0 ? round2((trueNetProfit * 12) / sk.inventoryValue) : 0;
      let quadrant: 'STAR' | 'CASH_COW' | 'SLOW_MOVER' | 'LEAKING_MARGIN' = 'CASH_COW';
      if (trueNetProfit < 0 || (sk.shrinkageCost > grossProfit * 0.4 && sk.shrinkageCost > 0)) {
        quadrant = 'LEAKING_MARGIN';
      } else if (sk.unitsSold === 0 || (sk.netRevenue < 15 && sk.inventoryValue > 40)) {
        quadrant = 'SLOW_MOVER';
      } else if (trueMarginPct >= 28 && sk.netRevenue >= 35) {
        quadrant = 'STAR';
      }
      return { ...sk, grossProfit, trueNetProfit, trueMarginPct, gmroi, quadrant };
    })
    .sort((a, b) => b.trueNetProfit - a.trueNetProfit);

  const totalTrueNetProfit = round2(trueMarginByDept.reduce((a, d) => a + d.trueNetProfit, 0));
  const totalShrinkageCost = round2(trueMarginByDept.reduce((a, d) => a + d.shrinkageCost, 0));
  const totalInventoryVal = round2(trueMarginByDept.reduce((a, d) => a + d.inventoryCostValue, 0));
  const overallGmroi = totalInventoryVal > 0 ? round2((totalTrueNetProfit * 12) / totalInventoryVal) : 0;

  // =========================================================================
  // 2. TRAFFIC HEATMAP BY HOUR/DAY VS. CASHIER STAFFING & PAYROLL
  // =========================================================================
  const hours = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21];
  const grid: Record<string, { tickets: number; revenue: number }> = {};
  const hourlyTotals = new Map<number, { hour: number; tickets: number; revenue: number }>();
  for (const h of hours) hourlyTotals.set(h, { hour: h, tickets: 0, revenue: 0 });

  for (const s of completedSales) {
    const dt = new Date(s.createdAt);
    const dow = dt.getDay();
    const hr = Math.max(8, Math.min(21, dt.getHours()));
    const key = `${dow}-${hr}`;
    const cell = grid[key] || { tickets: 0, revenue: 0 };
    cell.tickets += 1;
    cell.revenue = round2(cell.revenue + s.total);
    grid[key] = cell;

    const ht = hourlyTotals.get(hr)!;
    ht.tickets += 1;
    ht.revenue = round2(ht.revenue + s.total);
  }
  for (const ord of onlineOrders) {
    if (ord.status === 'CANCELLED') continue;
    const dt = new Date(ord.createdAt);
    const dow = dt.getDay();
    const hr = Math.max(8, Math.min(21, dt.getHours()));
    const key = `${dow}-${hr}`;
    const cell = grid[key] || { tickets: 0, revenue: 0 };
    cell.tickets += 1;
    cell.revenue = round2(cell.revenue + ord.total);
    grid[key] = cell;

    const ht = hourlyTotals.get(hr)!;
    ht.tickets += 1;
    ht.revenue = round2(ht.revenue + ord.total);
  }

  let maxCellTickets = 1;
  for (const v of Object.values(grid)) {
    if (v.tickets > maxCellTickets) maxCellTickets = v.tickets;
  }

  const heatmapRows = [1, 2, 3, 4, 5, 6, 0].map((dow) => ({
    dow,
    dayEn: DAY_LABELS_EN[dow],
    dayEs: DAY_LABELS_ES[dow],
    cells: hours.map((h) => {
      const c = grid[`${dow}-${h}`] || { tickets: 0, revenue: 0 };
      const intensity = c.tickets === 0 ? 0 : Math.min(4, Math.ceil((c.tickets / maxCellTickets) * 4));
      return { hour: h, tickets: c.tickets, revenue: c.revenue, intensity };
    }),
  }));

  const cashierUsers = users.filter((u) => ['CASHIER', 'CLERK'].includes(u.role) && u.active);
  const avgCashierWage =
    cashierUsers.length > 0
      ? round2(cashierUsers.reduce((a, u) => a + u.hourlyRate, 0) / cashierUsers.length)
      : 16.5;

  const totalWorkedHours = round2(timeEntries.reduce((a, te) => a + te.regularHours + te.overtimeHours, 0));
  const totalLaborSpend = round2(
    timeEntries.reduce(
      (a, te) => a + te.regularHours * te.user.hourlyRate + te.overtimeHours * te.user.hourlyRate * 1.5,
      0,
    ),
  );

  const maxHourlyTickets = Math.max(1, ...Array.from(hourlyTotals.values()).map((h) => h.tickets));
  const staffingSchedule = hours.map((h) => {
    const ht = hourlyTotals.get(h)!;
    const loadRatio = ht.tickets / maxHourlyTickets;
    const recommendedRegisters = loadRatio >= 0.72 ? 3 : loadRatio >= 0.35 ? 2 : 1;
    const recommendedSco = loadRatio >= 0.25 ? 2 : 1;
    // 1 attendant covers 2 SCOs, 1 cashier per traditional POS
    const estStaffNeeded = recommendedRegisters + 1;
    const estHourlyLaborCost = round2(estStaffNeeded * avgCashierWage);
    const status = loadRatio >= 0.72 ? 'PEAK' : loadRatio >= 0.35 ? 'MODERATE' : 'QUIET';
    return {
      hour: h,
      label: `${String(h).padStart(2, '0')}:00`,
      tickets: ht.tickets,
      revenue: ht.revenue,
      recommendedRegisters,
      recommendedSco,
      estStaffNeeded,
      estHourlyLaborCost,
      status,
    };
  });

  const peakSlot = [...staffingSchedule].sort((a, b) => b.tickets - a.tickets)[0];

  // =========================================================================
  // 3. LOSS PREVENTION & ANTI-FRAUD RADAR
  // =========================================================================
  const staffRiskMap = new Map<
    string,
    {
      userId: string;
      name: string;
      role: string;
      salesCount: number;
      salesRevenue: number;
      voidedSales: number;
      voidedItems: number;
      approvalsRequested: number;
      overrideAmountUsd: number;
      cashVarianceUsd: number;
      noSaleDrawerOpens: number;
    }
  >();

  for (const u of users.filter((usr) => ['CASHIER', 'MANAGER', 'ADMIN', 'CLERK'].includes(usr.role))) {
    staffRiskMap.set(u.id, {
      userId: u.id,
      name: u.name,
      role: u.role,
      salesCount: 0,
      salesRevenue: 0,
      voidedSales: 0,
      voidedItems: 0,
      approvalsRequested: 0,
      overrideAmountUsd: 0,
      cashVarianceUsd: 0,
      noSaleDrawerOpens: 0,
    });
  }

  for (const s of sales) {
    const r = staffRiskMap.get(s.cashierId);
    if (!r) continue;
    r.salesCount += 1;
    if (s.status === 'VOIDED') {
      r.voidedSales += 1;
    } else {
      r.salesRevenue = round2(r.salesRevenue + s.total);
    }
    for (const it of s.items) {
      if (it.voided) r.voidedItems += 1;
    }
  }

  for (const ap of approvals) {
    const r = staffRiskMap.get(ap.requestedById);
    if (!r) continue;
    r.approvalsRequested += 1;
    r.overrideAmountUsd = round2(r.overrideAmountUsd + ap.amountImpact);
    if (ap.actionType === 'OPEN_DRAWER') r.noSaleDrawerOpens += 1;
  }

  for (const sh of shifts) {
    const r = staffRiskMap.get(sh.cashierId);
    if (!r) continue;
    if (sh.variance != null) {
      r.cashVarianceUsd = round2(r.cashVarianceUsd + Math.abs(sh.variance));
    }
  }

  const cashierRiskProfiles = Array.from(staffRiskMap.values())
    .filter((r) => r.salesCount > 0 || r.approvalsRequested > 0 || r.cashVarianceUsd > 0)
    .map((r) => {
      const voidRatePct = r.salesCount > 0 ? round2(((r.voidedSales + r.voidedItems) / r.salesCount) * 100) : 0;
      const rawScore =
        r.voidedSales * 18 +
        r.voidedItems * 7 +
        r.approvalsRequested * 9 +
        r.noSaleDrawerOpens * 12 +
        r.cashVarianceUsd * 2.5 +
        r.overrideAmountUsd * 0.4;
      const riskScore = Math.min(100, Math.round(rawScore));
      const riskLevel = riskScore >= 60 ? 'HIGH' : riskScore >= 30 ? 'MEDIUM' : 'LOW';
      return { ...r, voidRatePct, riskScore, riskLevel };
    })
    .sort((a, b) => b.riskScore - a.riskScore);

  const theftShrinkage = shrinkage.filter((s) => s.reason === 'THEFT_SUSPECTED');
  const flaggedEvents = [
    ...approvals.slice(0, 12).map((a) => ({
      id: a.id,
      type: a.actionType,
      actor: a.requestedBy.name,
      terminal: a.terminal.code,
      amountImpact: a.amountImpact,
      status: a.status,
      reason: a.reason,
      createdAt: a.createdAt,
    })),
    ...theftShrinkage.slice(0, 8).map((t) => ({
      id: t.id,
      type: 'THEFT_SUSPECTED',
      actor: t.reportedBy.name,
      terminal: 'FLOOR',
      amountImpact: t.costImpact,
      status: 'LOGGED',
      reason: `${t.product.nameEn} (-${t.quantity}): ${t.notes || 'Shortage / theft suspected'}`,
      createdAt: t.createdAt,
    })),
  ]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 15);

  // =========================================================================
  // 4. MARKET BASKET ANALYSIS ("BOUGHT TOGETHER")
  // =========================================================================
  const baskets: string[][] = [];
  for (const s of completedSales) {
    const ids = Array.from(new Set(s.items.filter((i) => !i.voided).map((i) => i.productId)));
    if (ids.length >= 2) baskets.push(ids);
  }
  for (const o of onlineOrders) {
    if (o.status === 'CANCELLED') continue;
    const ids = Array.from(new Set(o.items.map((i) => i.productId)));
    if (ids.length >= 2) baskets.push(ids);
  }

  const totalBaskets = Math.max(1, baskets.length);
  const itemFreq = new Map<string, number>();
  const pairFreq = new Map<string, number>();

  for (const basket of baskets) {
    for (const id of basket) itemFreq.set(id, (itemFreq.get(id) || 0) + 1);
    for (let i = 0; i < basket.length; i++) {
      for (let j = i + 1; j < basket.length; j++) {
        const [a, b] = basket[i] < basket[j] ? [basket[i], basket[j]] : [basket[j], basket[i]];
        const key = `${a}::${b}`;
        pairFreq.set(key, (pairFreq.get(key) || 0) + 1);
      }
    }
  }

  const basketPairs = Array.from(pairFreq.entries())
    .map(([key, count]) => {
      const [idA, idB] = key.split('::');
      const prodA = productById.get(idA);
      const prodB = productById.get(idB);
      if (!prodA || !prodB) return null;
      const freqA = itemFreq.get(idA) || 1;
      const freqB = itemFreq.get(idB) || 1;
      const supportPct = round2((count / totalBaskets) * 100);
      const confidencePct = round2((count / Math.min(freqA, freqB)) * 100);
      const pAB = count / totalBaskets;
      const pA = freqA / totalBaskets;
      const pB = freqB / totalBaskets;
      const lift = round2(pAB / (pA * pB));
      const combinedPrice = round2(prodA.price + prodB.price);
      const suggestedBundlePrice = round2(combinedPrice * 0.9);
      return {
        pairKey: key,
        productA: {
          id: prodA.id,
          sku: prodA.sku,
          nameEn: prodA.nameEn,
          nameEs: prodA.nameEs,
          emoji: prodA.imageEmoji,
          price: prodA.price,
          dept: prodA.department.code,
        },
        productB: {
          id: prodB.id,
          sku: prodB.sku,
          nameEn: prodB.nameEn,
          nameEs: prodB.nameEs,
          emoji: prodB.imageEmoji,
          price: prodB.price,
          dept: prodB.department.code,
        },
        coOccurrences: count,
        supportPct,
        confidencePct,
        lift,
        combinedPrice,
        suggestedBundlePrice,
        placementTipEn: `Cross-merchandise near ${prodA.aisle} Endcap`,
        placementTipEs: `Colocar combo en cabecera de ${prodA.aisle}`,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => b.coOccurrences - a.coOccurrences || b.lift - a.lift)
    .slice(0, 12);

  // =========================================================================
  // 5. INTELLIGENT SUPPLIER SCORECARD
  // =========================================================================
  const supplierScorecard = suppliers
    .map((sup) => {
      const supPos = purchaseOrders.filter((p) => p.supplierId === sup.id);
      const supRmas = supplierReturns.filter((r) => r.supplierId === sup.id);
      const supBills = supplierBills.filter((b) => b.supplierId === sup.id);

      const totalOrderedQty = supPos.reduce((a, po) => a + po.items.reduce((s, it) => s + it.orderedQty, 0), 0);
      const receivedPos = supPos.filter((p) => p.status === 'RECEIVED' || p.status === 'PARTIAL_RECEIVED');
      const totalDiscrepancy = receivedPos.reduce(
        (a, po) => a + po.items.reduce((s, it) => s + Math.abs(it.discrepancy || 0), 0),
        0,
      );
      const receivedOrderedQty = receivedPos.reduce((a, po) => a + po.items.reduce((s, it) => s + it.orderedQty, 0), 0);
      const dockAccuracyPct =
        receivedOrderedQty > 0 ? Math.max(0, round2((1 - totalDiscrepancy / receivedOrderedQty) * 100)) : 100;

      const onTimeCount = receivedPos.filter(
        (po) => !po.receivedAt || new Date(po.receivedAt).getTime() <= new Date(po.expectedAt).getTime() + 86400000,
      ).length;
      const onTimePct = receivedPos.length > 0 ? round2((onTimeCount / receivedPos.length) * 100) : 100;

      const totalSpend = round2(supPos.reduce((a, po) => a + po.totalCost, 0));
      const rmaValue = round2(supRmas.reduce((a, r) => a + r.totalValue, 0));
      const recoveredRmaUsd = round2(
        supRmas.filter((r) => ['CREDITED', 'REPLACED'].includes(r.status)).reduce((a, r) => a + r.totalValue, 0),
      );
      const pendingRmaUsd = round2(rmaValue - recoveredRmaUsd);
      const defectRatePct = totalSpend > 0 ? round2((rmaValue / totalSpend) * 100) : 0;

      const overdueBillsCount = supBills.filter((b) => b.status === 'OVERDUE').length;
      const balanceDueUsd = round2(supBills.reduce((a, b) => a + b.balanceDue, 0));

      const scoreRaw =
        dockAccuracyPct * 0.35 +
        onTimePct * 0.25 +
        Math.max(0, 100 - defectRatePct * 4) * 0.25 +
        (sup.rating / 5) * 100 * 0.15;
      const score = Math.min(100, Math.max(0, Math.round(scoreRaw)));
      const grade = score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 68 ? 'C' : 'D';
      const recommendationEn =
        grade === 'A'
          ? 'Preferred partner — expand volume / early-pay discount'
          : grade === 'B'
            ? 'Reliable — monitor minor dock discrepancies'
            : 'Audit dock quality & renegotiate RMA credit SLA';
      const recommendationEs =
        grade === 'A'
          ? 'Socio preferente — negociar descuento por volumen'
          : grade === 'B'
            ? 'Confiable — vigilar pequeñas variaciones en andén'
            : 'Auditar calidad en andén y renegociar devoluciones';

      return {
        supplierId: sup.id,
        code: sup.code,
        name: sup.name,
        category: sup.category,
        paymentTerms: sup.paymentTerms,
        leadTimeDays: sup.leadTimeDays,
        poCount: supPos.length,
        totalOrderedQty: round2(totalOrderedQty),
        totalSpend,
        dockAccuracyPct,
        onTimePct,
        rmaCount: supRmas.length,
        rmaValue,
        recoveredRmaUsd,
        pendingRmaUsd,
        defectRatePct,
        overdueBillsCount,
        balanceDueUsd,
        score,
        grade,
        recommendationEn,
        recommendationEs,
      };
    })
    .sort((a, b) => b.score - a.score);

  // =========================================================================
  // 6. CUSTOMER RFM RETENTION & PROMO / COUPON ROI
  // =========================================================================
  const nowMs = Date.now();
  const customers = users.filter((u) => u.role === 'CUSTOMER');
  const rfmCustomers = customers
    .map((c) => {
      const cOnline = c.customerOrders.filter((o) => o.status !== 'CANCELLED');
      const cPos = completedSales.filter(
        (s) => s.customerEmail && s.customerEmail.toLowerCase() === c.email.toLowerCase(),
      );
      const timestamps = [
        ...cOnline.map((o) => new Date(o.createdAt).getTime()),
        ...cPos.map((s) => new Date(s.createdAt).getTime()),
      ];
      const frequency = cOnline.length + cPos.length;
      const monetary = round2(
        cOnline.reduce((a, o) => a + o.total, 0) + cPos.reduce((a, s) => a + s.total, 0),
      );
      const lastPurchaseMs = timestamps.length > 0 ? Math.max(...timestamps) : new Date(c.createdAt).getTime();
      const recencyDays = Math.max(0, Math.floor((nowMs - lastPurchaseMs) / 86400000));

      let segment: 'VIP_CHAMPION' | 'LOYAL_ACTIVE' | 'AT_RISK' | 'HIBERNATING' = 'LOYAL_ACTIVE';
      if (frequency >= 2 && monetary >= 60 && recencyDays <= 14) {
        segment = 'VIP_CHAMPION';
      } else if (frequency >= 1 && recencyDays > 14 && recencyDays <= 45) {
        segment = 'AT_RISK';
      } else if (frequency === 0 || recencyDays > 45) {
        segment = 'HIBERNATING';
      }

      return {
        userId: c.id,
        name: c.name,
        email: c.email,
        loyaltyTier: c.loyaltyTier,
        loyaltyPoints: c.loyaltyPoints,
        recencyDays,
        frequency,
        monetaryLtv: monetary,
        avgOrderValue: frequency > 0 ? round2(monetary / frequency) : 0,
        segment,
      };
    })
    .sort((a, b) => b.monetaryLtv - a.monetaryLtv);

  const promoRoi = campaigns.map((camp) => {
    // Match sales items for product or department in campaign
    let promoRevenue = 0;
    let promoUnits = 0;
    let discountCost = 0;
    let promoCogs = 0;

    for (const s of completedSales) {
      for (const it of s.items) {
        if (it.voided) continue;
        const matches =
          (camp.scope === 'PRODUCT' && camp.productId === it.productId) ||
          (camp.scope === 'DEPARTMENT' && camp.departmentId === it.product.departmentId) ||
          camp.scope === 'STOREWIDE';
        if (matches) {
          const net = round2(it.lineTotal - it.taxAmount);
          const cost = round2(it.product.cost * it.quantity);
          promoRevenue = round2(promoRevenue + net);
          promoUnits = round2(promoUnits + it.quantity);
          promoCogs = round2(promoCogs + cost);
          discountCost = round2(discountCost + (it.discount > 0 ? it.discount : net * 0.12));
        }
      }
    }
    const netContribution = round2(promoRevenue - promoCogs - discountCost);
    const roiPct = discountCost > 0 ? round2((netContribution / discountCost) * 100) : 0;
    return {
      id: camp.id,
      titleEn: camp.titleEn,
      titleEs: camp.titleEs,
      badgeText: camp.badgeText,
      scope: camp.scope,
      active: camp.active,
      promoUnits,
      promoRevenue,
      discountCost,
      netContribution,
      roiPct,
    };
  });

  const couponPerformance = coupons.map((cp) => {
    const clippedCount = cp.clippedBy.length;
    const usedCount = cp.clippedBy.filter((cl) => cl.used).length;
    const redemptionRatePct = clippedCount > 0 ? round2((usedCount / clippedCount) * 100) : 0;
    return {
      id: cp.id,
      code: cp.code,
      titleEn: cp.titleEn,
      titleEs: cp.titleEs,
      discountType: cp.discountType,
      discountValue: cp.discountValue,
      clippedCount,
      usedCount,
      redemptionRatePct,
      active: cp.active,
    };
  });

  // =========================================================================
  // 7. OMNICHANNEL PROFITABILITY, STANDS ROI & TEXAS TAX / EBT SNAP SUMMARY
  // =========================================================================
  const posTraditional = completedSales.filter((s) => s.channel === 'POS');
  const scoSales = completedSales.filter((s) => s.channel === 'SELF_CHECKOUT');
  const curbsideOrders = onlineOrders.filter((o) => o.fulfillmentType === 'CURBSIDE_PICKUP' && o.status !== 'CANCELLED');
  const deliveryOrders = onlineOrders.filter((o) => o.fulfillmentType === 'DELIVERY' && o.status !== 'CANCELLED');

  const calcChannel = (
    key: string,
    labelEn: string,
    labelEs: string,
    count: number,
    revenue: number,
    feeIncome: number,
    estOpsCostPerOrder: number,
  ) => {
    const opsCost = round2(count * estOpsCostPerOrder);
    const estGrossMargin = round2(revenue * 0.31);
    const netContribution = round2(estGrossMargin + feeIncome - opsCost);
    return {
      key,
      labelEn,
      labelEs,
      orders: count,
      revenue: round2(revenue),
      avgTicket: count > 0 ? round2(revenue / count) : 0,
      feeIncome: round2(feeIncome),
      estOpsCost: opsCost,
      netContribution,
      netMarginPct: revenue > 0 ? round2((netContribution / revenue) * 100) : 0,
    };
  };

  const channels = [
    calcChannel(
      'POS',
      'Traditional POS (3 Registers)',
      'Caja Tradicional (3 Cajas)',
      posTraditional.length,
      posTraditional.reduce((a, s) => a + s.total, 0),
      0,
      1.35,
    ),
    calcChannel(
      'SELF_CHECKOUT',
      'Self-Checkout (2 SCO Lanes)',
      'Autocobro (2 Estaciones SCO)',
      scoSales.length,
      scoSales.reduce((a, s) => a + s.total, 0),
      0,
      0.55,
    ),
    calcChannel(
      'CURBSIDE',
      'Online Curbside Pickup',
      'Pedido Online (Recoger en Tienda)',
      curbsideOrders.length,
      curbsideOrders.reduce((a, o) => a + o.total, 0),
      0,
      3.25,
    ),
    calcChannel(
      'DELIVERY',
      'Online Home Delivery',
      'Pedido Online (Entrega Domicilio)',
      deliveryOrders.length,
      deliveryOrders.reduce((a, o) => a + o.total, 0),
      deliveryOrders.reduce((a, o) => a + o.deliveryFee, 0),
      6.8,
    ),
  ];

  const allOnlineItems = onlineOrders.flatMap((o) => o.items);
  const substitutedItems = allOnlineItems.filter((i) => i.status === 'SUBSTITUTED').length;
  const oosOnlineItems = allOnlineItems.filter((i) => i.status === 'OUT_OF_STOCK').length;
  const deliveredOrders = onlineOrders.filter((o) => o.status === 'DELIVERED');

  const standsRoi = stands.map((st) => ({
    id: st.id,
    code: st.code,
    nameEn: st.nameEn,
    nameEs: st.nameEs,
    zone: st.zone,
    deptCode: st.department.code,
    rentedByBrand: st.rentedByBrand,
    monthlyRentUsd: st.monthlyRentUsd,
    annualizedRentUsd: round2(st.monthlyRentUsd * 12),
    fillLevelPct: st.fillLevelPct,
  }));
  const totalStandMonthlyRent = round2(stands.reduce((a, s) => a + s.monthlyRentUsd, 0));

  // Texas Sales Tax & EBT/SNAP Filing Summary
  let taxableSalesNet = 0;
  let taxExemptGroceryNet = 0;
  let totalSalesTaxCollected = 0;
  let snapPaymentsTotal = 0;
  let msiPaymentsTotal = 0;
  let digitalWalletTotal = 0;

  for (const s of completedSales) {
    totalSalesTaxCollected = round2(totalSalesTaxCollected + s.taxTotal);
    for (const it of s.items) {
      if (it.voided) continue;
      const net = round2(it.lineTotal - it.taxAmount);
      if (it.taxable) taxableSalesNet = round2(taxableSalesNet + net);
      else taxExemptGroceryNet = round2(taxExemptGroceryNet + net);
    }
    for (const p of s.payments) {
      if (p.method === 'EBT_SNAP') snapPaymentsTotal = round2(snapPaymentsTotal + p.amount);
      if (p.installmentMonths > 1) msiPaymentsTotal = round2(msiPaymentsTotal + p.amount);
      if (['APPLE_PAY', 'GOOGLE_PAY', 'PAYPAL'].includes(p.method)) {
        digitalWalletTotal = round2(digitalWalletTotal + p.amount);
      }
    }
  }
  for (const o of onlineOrders) {
    if (o.status === 'CANCELLED') continue;
    totalSalesTaxCollected = round2(totalSalesTaxCollected + o.taxTotal);
    if (o.installmentMonths > 1) msiPaymentsTotal = round2(msiPaymentsTotal + o.total);
    if (['APPLE_PAY', 'GOOGLE_PAY', 'PAYPAL'].includes(o.paymentMethod)) {
      digitalWalletTotal = round2(digitalWalletTotal + o.total);
    }
  }

  res.json({
    generatedAt: new Date().toISOString(),
    trueMargin: {
      summary: {
        totalTrueNetProfit,
        totalShrinkageCost,
        totalInventoryVal,
        overallGmroi,
        leakingSkuCount: skuMatrix.filter((s) => s.quadrant === 'LEAKING_MARGIN').length,
        slowMoverCount: skuMatrix.filter((s) => s.quadrant === 'SLOW_MOVER').length,
        starSkuCount: skuMatrix.filter((s) => s.quadrant === 'STAR').length,
      },
      byDepartment: trueMarginByDept,
      skuMatrix,
    },
    trafficStaffing: {
      summary: {
        avgCashierWage,
        totalWorkedHours,
        totalLaborSpend,
        peakHourLabel: peakSlot?.label || '17:00',
        peakHourTickets: peakSlot?.tickets || 0,
      },
      hours,
      heatmapRows,
      staffingSchedule,
    },
    lossPrevention: {
      summary: {
        highRiskStaff: cashierRiskProfiles.filter((c) => c.riskLevel === 'HIGH').length,
        totalOverrides: approvals.length,
        totalOverrideUsd: round2(approvals.reduce((a, ap) => a + ap.amountImpact, 0)),
        totalCashVarianceUsd: round2(shifts.reduce((a, sh) => a + Math.abs(sh.variance || 0), 0)),
        theftShrinkageUsd: round2(theftShrinkage.reduce((a, s) => a + s.costImpact, 0)),
      },
      cashierRiskProfiles,
      flaggedEvents,
    },
    marketBasket: {
      totalBasketsAnalyzed: baskets.length,
      pairs: basketPairs,
    },
    supplierScorecard: {
      summary: {
        supplierCount: supplierScorecard.length,
        avgScore:
          supplierScorecard.length > 0
            ? Math.round(supplierScorecard.reduce((a, s) => a + s.score, 0) / supplierScorecard.length)
            : 100,
        totalPendingRmaUsd: round2(supplierScorecard.reduce((a, s) => a + s.pendingRmaUsd, 0)),
        totalRecoveredRmaUsd: round2(supplierScorecard.reduce((a, s) => a + s.recoveredRmaUsd, 0)),
      },
      suppliers: supplierScorecard,
    },
    rfmPromoRoi: {
      summary: {
        totalRegistered: rfmCustomers.length,
        vipCount: rfmCustomers.filter((c) => c.segment === 'VIP_CHAMPION').length,
        atRiskCount: rfmCustomers.filter((c) => c.segment === 'AT_RISK' || c.segment === 'HIBERNATING').length,
        totalLtv: round2(rfmCustomers.reduce((a, c) => a + c.monetaryLtv, 0)),
      },
      customers: rfmCustomers,
      promoRoi,
      couponPerformance,
    },
    omnichannelTax: {
      channels,
      onlineSla: {
        totalOnlineOrders: curbsideOrders.length + deliveryOrders.length,
        deliveredCount: deliveredOrders.length,
        substitutionRatePct:
          allOnlineItems.length > 0 ? round2((substitutedItems / allOnlineItems.length) * 100) : 0,
        oosRatePct: allOnlineItems.length > 0 ? round2((oosOnlineItems / allOnlineItems.length) * 100) : 0,
      },
      stands: {
        totalMonthlyRent: totalStandMonthlyRent,
        annualizedRent: round2(totalStandMonthlyRent * 12),
        rentedCount: stands.filter((s) => s.monthlyRentUsd > 0).length,
        items: standsRoi,
      },
      texasTaxSummary: {
        taxableSalesNet,
        taxExemptGroceryNet,
        totalSalesTaxCollected,
        snapPaymentsTotal,
        msiPaymentsTotal,
        digitalWalletTotal,
        invoicesIssued: invoices.length,
        taxExemptInvoices: invoices.filter((inv) => Boolean(inv.taxExemptId)).length,
      },
    },
  });
});

// ==================== 1-CLICK ACTION: SEND REACTIVATION COUPON EMAIL ====================
biReportsRouter.post('/reports/bi/reactivate-customer', async (req, res) => {
  const userId = String(req.body.userId || '');
  const customer = await prisma.user.findUnique({ where: { id: userId } });
  if (!customer) return res.status(404).json({ error: 'Customer not found' });

  const couponCode = `BACK15-${customer.name.split(' ')[0].toUpperCase().slice(0, 4)}`;
  const existingCoupon = await prisma.digitalCoupon.findUnique({ where: { code: couponCode } });
  if (!existingCoupon) {
    await prisma.digitalCoupon.create({
      data: {
        code: couponCode,
        titleEn: `We Miss You ${customer.name.split(' ')[0]} — 15% Off Next Basket`,
        titleEs: `¡Te Extrañamos ${customer.name.split(' ')[0]}! — 15% Off en tu Próxima Compra`,
        discountType: 'PERCENT_OFF',
        discountValue: 15,
        minPurchaseUsd: 25,
        membersOnly: true,
        expiresAt: new Date(Date.now() + 14 * 86400000),
        active: true,
      },
    });
  }

  const emailLog = await prisma.emailLog.create({
    data: {
      toEmail: customer.email,
      recipientName: customer.name,
      subject: `FreshMarket USA — 15% OFF Reactivation Coupon (${couponCode})`,
      type: 'REACTIVATION_COUPON',
      referenceId: couponCode,
      htmlBody: `<div style="font-family:sans-serif;padding:20px;background:#0f172a;color:#f8fafc;border-radius:12px;">
        <h2 style="color:#34d399;">We miss you at FreshMarket USA, ${customer.name}!</h2>
        <p>Come back and enjoy <strong>15% OFF</strong> your next in-store or online basket ($25+ min) with code:</p>
        <div style="font-size:22px;font-weight:900;padding:12px;background:#1e293b;border:1px dashed #fbbf24;color:#fbbf24;text-align:center;border-radius:8px;">${couponCode}</div>
        <p style="font-size:12px;color:#94a3b8;margin-top:12px;">Valid for 14 days • Also earns FreshMarket Loyalty Points!</p>
      </div>`,
      status: 'SENT',
    },
  });

  res.status(201).json({ couponCode, emailLog });
});

// ==================== 1-CLICK ACTION: CREATE MARKET BASKET COMBO OFFER ====================
biReportsRouter.post('/reports/bi/create-combo-offer', async (req, res) => {
  const { productAId, productBId } = req.body;
  const [prodA, prodB] = await Promise.all([
    prisma.product.findUnique({ where: { id: String(productAId) } }),
    prisma.product.findUnique({ where: { id: String(productBId) } }),
  ]);
  if (!prodA || !prodB) return res.status(404).json({ error: 'Products not found' });

  const campaign = await prisma.offerCampaign.create({
    data: {
      titleEn: `Smart Combo: ${prodA.nameEn} + ${prodB.nameEn} (-10%)`,
      titleEs: `Combo Inteligente: ${prodA.nameEs} + ${prodB.nameEs} (-10%)`,
      badgeText: 'BI COMBO -10%',
      scope: 'PRODUCT',
      productId: prodA.id,
      promoType: 'PERCENT_OFF',
      promoValue: 10,
      membersOnly: false,
      featuredWeeklyAd: true,
      endsAt: new Date(Date.now() + 7 * 86400000),
      active: true,
    },
  });

  emitRealtime('offers:updated', campaign);
  res.status(201).json(campaign);
});
