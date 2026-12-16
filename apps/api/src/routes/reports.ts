import { Router } from 'express';
import { round2 } from '@supermercado/shared';
import { prisma } from '../prisma.js';
import { emitRealtime } from '../realtime.js';

export const reportsRouter = Router();

// --- LOW STOCK & OUT-OF-STOCK ALERTS ENGINE ---
reportsRouter.get('/alerts/stock', async (_req, res) => {
  const products = await prisma.product.findMany({
    where: { active: true },
    include: { department: true },
    orderBy: [{ stockFloor: 'asc' }, { nameEn: 'asc' }],
  });

  const alerts: any[] = [];
  for (const p of products) {
    const totalStock = round2(p.stockFloor + p.stockBackroom);
    if (totalStock <= 0) {
      const suggestedOrder = Math.max(20, p.reorderPoint * 3);
      alerts.push({
        productId: p.id,
        severity: 'OUT_OF_STOCK',
        product: p,
        totalStock,
        suggestedOrder,
        estimatedPoCost: round2(suggestedOrder * p.cost),
      });
    } else if (totalStock <= p.reorderPoint) {
      const suggestedOrder = Math.max(15, Math.ceil(p.reorderPoint * 2.5 - totalStock));
      alerts.push({
        productId: p.id,
        severity: 'CRITICAL_REORDER',
        product: p,
        totalStock,
        suggestedOrder,
        estimatedPoCost: round2(suggestedOrder * p.cost),
      });
    } else if (p.stockFloor <= p.reorderPoint * 0.6 && p.stockBackroom > 0) {
      alerts.push({
        productId: p.id,
        severity: 'LOW_FLOOR_HAS_BACKROOM',
        product: p,
        totalStock,
        suggestedOrder: 0,
        estimatedPoCost: 0,
      });
    }
  }

  res.json({
    counts: {
      total: alerts.length,
      outOfStock: alerts.filter((a) => a.severity === 'OUT_OF_STOCK').length,
      criticalReorder: alerts.filter((a) => a.severity === 'CRITICAL_REORDER').length,
      lowFloor: alerts.filter((a) => a.severity === 'LOW_FLOOR_HAS_BACKROOM').length,
    },
    alerts,
  });
});

// 1-Click Purchase Order from Stock Alert
reportsRouter.post('/alerts/stock/:productId/quick-po', async (req, res) => {
  const product = await prisma.product.findUnique({ where: { id: req.params.productId } });
  if (!product) return res.status(404).json({ error: 'Product not found' });

  const supplier = await prisma.supplier.findFirst({ where: { active: true } });
  if (!supplier) return res.status(400).json({ error: 'No active supplier found' });

  const orderedQty = Number(req.body.quantity || Math.max(20, product.reorderPoint * 3));
  const totalCost = round2(orderedQty * product.cost);
  const count = await prisma.purchaseOrder.count();
  const poNumber = `PO-2026-${String(1045 + count)}`;

  const po = await prisma.purchaseOrder.create({
    data: {
      poNumber,
      supplierId: supplier.id,
      status: 'SENT',
      totalCost,
      expectedAt: new Date(Date.now() + 2 * 86400000),
      items: {
        create: [{ productId: product.id, orderedQty, unitCost: product.cost }],
      },
    },
    include: { supplier: true, items: { include: { product: true } } },
  });

  emitRealtime('po:created', po);
  res.status(201).json(po);
});

// --- SALES REPORTS BY DEPARTMENT (DAY / WEEK / MONTH) ---
reportsRouter.get('/reports/sales', async (req, res) => {
  const range = String(req.query.range || 'week'); // day | week | month
  const now = new Date();
  let startDate: Date;

  if (range === 'day') {
    startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  } else if (range === 'month') {
    startDate = new Date(now.getTime() - 29 * 86400000);
    startDate.setHours(0, 0, 0, 0);
  } else {
    startDate = new Date(now.getTime() - 6 * 86400000);
    startDate.setHours(0, 0, 0, 0);
  }

  const thirtyDaysAgo = new Date(now.getTime() - 29 * 86400000);
  thirtyDaysAgo.setHours(0, 0, 0, 0);

  const [sales, salesLast30, departments, allActiveProducts] = await Promise.all([
    prisma.sale.findMany({
      where: {
        status: { not: 'VOIDED' },
        createdAt: { gte: startDate },
      },
      include: {
        cashier: true,
        payments: true,
        items: {
          include: {
            product: { include: { department: true } },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.sale.findMany({
      where: {
        status: { not: 'VOIDED' },
        createdAt: { gte: thirtyDaysAgo },
      },
      include: {
        items: { include: { product: { include: { department: true } } } },
      },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.department.findMany({ orderBy: { code: 'asc' } }),
    prisma.product.findMany({
      where: { active: true },
      include: { department: true },
      orderBy: { nameEn: 'asc' },
    }),
  ]);

  let totalRevenue = 0;
  let totalCost = 0;
  let totalTax = 0;
  let totalUnits = 0;

  const deptMap = new Map<
    string,
    {
      departmentId: string;
      code: string;
      nameEn: string;
      nameEs: string;
      color: string;
      revenue: number;
      cost: number;
      profit: number;
      units: number;
      tickets: Set<string>;
    }
  >();

  for (const d of departments) {
    deptMap.set(d.id, {
      departmentId: d.id,
      code: d.code,
      nameEn: d.nameEn,
      nameEs: d.nameEs,
      color: d.color,
      revenue: 0,
      cost: 0,
      profit: 0,
      units: 0,
      tickets: new Set(),
    });
  }

  const timelineMap = new Map<string, { key: string; label: string; revenue: number; tickets: number }>();
  const paymentMap = new Map<string, { method: string; amount: number; count: number }>();
  const productMap = new Map<
    string,
    {
      id: string;
      sku: string;
      nameEn: string;
      nameEs: string;
      emoji: string;
      dept: string;
      deptNameEn: string;
      deptNameEs: string;
      revenue: number;
      profit: number;
      units: number;
      totalStock: number;
      stockValueUsd: number;
      promoType: string;
    }
  >();

  // Pre-seed all active products so 0-sale products appear in Least Sold analytics!
  for (const prod of allActiveProducts) {
    const totalStock = round2(prod.stockFloor + prod.stockBackroom);
    productMap.set(prod.id, {
      id: prod.id,
      sku: prod.sku,
      nameEn: prod.nameEn,
      nameEs: prod.nameEs,
      emoji: prod.imageEmoji,
      dept: prod.department?.code || '',
      deptNameEn: prod.department?.nameEn || '',
      deptNameEs: prod.department?.nameEs || '',
      revenue: 0,
      profit: 0,
      units: 0,
      totalStock,
      stockValueUsd: round2(totalStock * prod.cost),
      promoType: prod.promoType,
    });
  }
  const cashierMap = new Map<string, { id: string; name: string; revenue: number; tickets: number }>();

  for (const s of sales) {
    totalRevenue = round2(totalRevenue + s.total);
    totalTax = round2(totalTax + s.taxTotal);

    // Timeline bucket
    const dt = new Date(s.createdAt);
    const key =
      range === 'day'
        ? `${String(dt.getHours()).padStart(2, '0')}:00`
        : `${dt.getMonth() + 1}/${dt.getDate()}`;
    const tb = timelineMap.get(key) || { key, label: key, revenue: 0, tickets: 0 };
    tb.revenue = round2(tb.revenue + s.total);
    tb.tickets += 1;
    timelineMap.set(key, tb);

    // Cashier leaderboard
    const cName = s.cashier?.name || 'Self-Checkout';
    const cId = s.cashierId || 'sco';
    const cm = cashierMap.get(cId) || { id: cId, name: cName, revenue: 0, tickets: 0 };
    cm.revenue = round2(cm.revenue + s.total);
    cm.tickets += 1;
    cashierMap.set(cId, cm);

    // Payments breakdown
    for (const p of s.payments) {
      const pm = paymentMap.get(p.method) || { method: p.method, amount: 0, count: 0 };
      pm.amount = round2(pm.amount + p.amount);
      pm.count += 1;
      paymentMap.set(p.method, pm);
    }

    // Items -> Department & Top Products
    for (const item of s.items) {
      const prod = item.product;
      const itemNet = round2(item.lineTotal - item.taxAmount);
      const itemCost = round2((prod?.cost ?? item.unitPrice * 0.6) * item.quantity);
      totalCost = round2(totalCost + itemCost);
      totalUnits = round2(totalUnits + item.quantity);

      if (prod?.departmentId && deptMap.has(prod.departmentId)) {
        const dm = deptMap.get(prod.departmentId)!;
        dm.revenue = round2(dm.revenue + itemNet);
        dm.cost = round2(dm.cost + itemCost);
        dm.profit = round2(dm.revenue - dm.cost);
        dm.units = round2(dm.units + item.quantity);
        dm.tickets.add(s.id);
      }

      if (prod && productMap.has(prod.id)) {
        const pr = productMap.get(prod.id)!;
        pr.revenue = round2(pr.revenue + itemNet);
        pr.profit = round2(pr.profit + (itemNet - itemCost));
        pr.units = round2(pr.units + item.quantity);
      }
    }
  }

  const netSales = round2(totalRevenue - totalTax);
  const grossProfit = round2(netSales - totalCost);
  const grossMarginPct = netSales > 0 ? round2((grossProfit / netSales) * 100) : 0;
  const ticketCount = sales.length;
  const avgTicket = ticketCount > 0 ? round2(totalRevenue / ticketCount) : 0;

  const byDepartment = Array.from(deptMap.values())
    .map((d) => ({
      departmentId: d.departmentId,
      code: d.code,
      nameEn: d.nameEn,
      nameEs: d.nameEs,
      color: d.color,
      revenue: d.revenue,
      cost: d.cost,
      profit: d.profit,
      marginPct: d.revenue > 0 ? round2((d.profit / d.revenue) * 100) : 0,
      units: d.units,
      ticketCount: d.tickets.size,
      sharePct: netSales > 0 ? round2((d.revenue / netSales) * 100) : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue);

  const byPaymentMethod = Array.from(paymentMap.values())
    .map((p) => ({
      ...p,
      sharePct: totalRevenue > 0 ? round2((p.amount / totalRevenue) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const rangeDays = range === 'day' ? 1 : range === 'week' ? 7 : 30;
  const allProductStats = Array.from(productMap.values()).map((p) => {
    const dailyVelocity = round2(p.units / rangeDays);
    const daysOfSupply = dailyVelocity > 0 ? Math.round(p.totalStock / dailyVelocity) : 999;
    return { ...p, dailyVelocity, daysOfSupply };
  });

  const topProducts = [...allProductStats]
    .sort((a, b) => b.revenue - a.revenue || b.units - a.units)
    .slice(0, 8);

  const leastSoldProducts = [...allProductStats]
    .sort((a, b) => a.units - b.units || a.revenue - b.revenue)
    .slice(0, 8);

  // --- SALES FORECAST & PROJECTIONS ENGINE (30-Day Moving Average + Trend + Weekend Uplift) ---
  const dailyRev30 = new Map<number, number>(); // dayIndex 0..29 (29 = today)
  const deptRev30 = new Map<string, number>();
  let total30Rev = 0;
  let total30Cost = 0;

  for (const s of salesLast30) {
    const dayDiff = Math.floor((now.getTime() - new Date(s.createdAt).getTime()) / 86400000);
    const idx = Math.max(0, Math.min(29, 29 - dayDiff));
    dailyRev30.set(idx, round2((dailyRev30.get(idx) || 0) + s.total));
    total30Rev = round2(total30Rev + s.total);
    for (const it of s.items) {
      const c = round2((it.product?.cost ?? it.unitPrice * 0.6) * it.quantity);
      total30Cost = round2(total30Cost + c);
      if (it.product?.departmentId) {
        deptRev30.set(
          it.product.departmentId,
          round2((deptRev30.get(it.product.departmentId) || 0) + (it.lineTotal - it.taxAmount)),
        );
      }
    }
  }

  let sumRecent7 = 0;
  let sumPrev7 = 0;
  for (let i = 23; i <= 29; i++) sumRecent7 += dailyRev30.get(i) || 0;
  for (let i = 16; i <= 22; i++) sumPrev7 += dailyRev30.get(i) || 0;

  const dailyAvg30 = round2(total30Rev / 30);
  const dailyAvgLast7 = round2(sumRecent7 / 7);
  const dailyAvgPrev7 = round2(sumPrev7 / 7);
  const rawTrendPct = dailyAvgPrev7 > 0 ? round2(((dailyAvgLast7 - dailyAvgPrev7) / dailyAvgPrev7) * 100) : 6.5;
  // Clamp extreme demo swings to realistic retail trend bounds (-25%..+35%)
  const trendPct = Math.max(-25, Math.min(35, rawTrendPct));
  const weightedDailyBase = round2(dailyAvgLast7 * 0.65 + dailyAvg30 * 0.35);
  const growthFactor = 1 + (trendPct / 100) * 0.35;

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dailyForecast = Array.from({ length: 7 }, (_, offset) => {
    const target = new Date(now.getTime() + (offset + 1) * 86400000);
    const dow = target.getDay();
    const isWeekend = dow === 0 || dow === 5 || dow === 6;
    const seasonalMult = isWeekend ? 1.15 : 0.94;
    const projectedRevenue = round2(weightedDailyBase * growthFactor * seasonalMult);
    return {
      dateLabel: `${dayNames[dow]} ${target.getMonth() + 1}/${target.getDate()}`,
      projectedRevenue,
      lowEstimate: round2(projectedRevenue * 0.9),
      highEstimate: round2(projectedRevenue * 1.12),
      isWeekend,
    };
  });

  const projectedNext7Days = round2(dailyForecast.reduce((a, d) => a + d.projectedRevenue, 0));
  const projectedNext30Days = round2(weightedDailyBase * growthFactor * 30);
  const marginRatio30 = total30Rev > 0 ? Math.max(0.2, (total30Rev - total30Cost) / total30Rev) : 0.4;
  const projectedNext30Profit = round2(projectedNext30Days * marginRatio30);

  const departmentForecast = departments
    .map((d) => {
      const base30 = deptRev30.get(d.id) || 0;
      return {
        departmentId: d.id,
        code: d.code,
        nameEn: d.nameEn,
        nameEs: d.nameEs,
        color: d.color,
        last30Revenue: base30,
        projectedNext30: round2(base30 * growthFactor),
      };
    })
    .sort((a, b) => b.projectedNext30 - a.projectedNext30);

  const stockoutRisks = allProductStats
    .filter((p) => p.dailyVelocity > 0 && p.daysOfSupply <= 14)
    .sort((a, b) => a.daysOfSupply - b.daysOfSupply)
    .slice(0, 5);

  const byCashier = Array.from(cashierMap.values())
    .map((c) => ({ ...c, avgTicket: c.tickets > 0 ? round2(c.revenue / c.tickets) : 0 }))
    .sort((a, b) => b.revenue - a.revenue);

  res.json({
    range,
    startDate: startDate.toISOString(),
    endDate: now.toISOString(),
    summary: {
      totalRevenue,
      netSales,
      totalCost,
      grossProfit,
      grossMarginPct,
      totalTax,
      ticketCount,
      avgTicket,
      totalUnits,
    },
    byDepartment,
    timeline: Array.from(timelineMap.values()),
    byPaymentMethod,
    topProducts,
    leastSoldProducts,
    byCashier,
    forecast: {
      dailyAvg30,
      dailyAvgLast7,
      dailyAvgPrev7,
      trendPct,
      projectedNext7Days,
      projectedNext30Days,
      projectedNext30Profit,
      dailyForecast,
      departmentForecast,
      stockoutRisks,
    },
  });
});

// --- SEASONAL PROCUREMENT INTELLIGENCE (1, 2, AND 3 MONTHS AHEAD) ---
const US_SEASONAL_CALENDAR: Record<
  number,
  {
    monthNameEn: string;
    monthNameEs: string;
    themeEn: string;
    themeEs: string;
    eventsEn: string[];
    eventsEs: string[];
    focusDepts: Record<string, number>; // deptCode -> demand uplift multiplier
    newSkuIdeas: Array<{
      sku: string;
      nameEn: string;
      nameEs: string;
      deptCode: string;
      cost: number;
      price: number;
      emoji: string;
      reasonEn: string;
      reasonEs: string;
    }>;
  }
> = {
  0: {
    monthNameEn: 'January',
    monthNameEs: 'Enero',
    themeEn: 'New Year Wellness, Healthy Eating & Winter Basics',
    themeEs: 'Salud de Año Nuevo, Comida Sana y Básicos de Invierno',
    eventsEn: ['New Year Resolutions', 'MLK Day Weekend', 'Super Bowl Early Stock-Up'],
    eventsEs: ['Propósitos de Año Nuevo (Fitness/Orgánico)', 'Fin de Semana MLK', 'Pre-compra Super Bowl'],
    focusDepts: { PRODUCE: 1.45, DAIRY: 1.35, GROCERY: 1.25, DELI: 1.2 },
    newSkuIdeas: [
      { sku: 'SEA-JAN-01', nameEn: 'Organic Baby Kale & Spinach Power Pack 16 oz', nameEs: 'Mix Orgánico de Kale y Espinaca 16 oz', deptCode: 'PRODUCE', cost: 2.4, price: 4.49, emoji: '🥬', reasonEn: '+55% Jan health-resolution demand', reasonEs: '+55% demanda saludable en enero' },
      { sku: 'SEA-JAN-02', nameEn: 'High-Protein Greek Yogurt Drink 4-Pack', nameEs: 'Bebida Yogurt Griego Alta Proteína 4-Pack', deptCode: 'DAIRY', cost: 3.6, price: 6.49, emoji: '🥤', reasonEn: 'Top New Year fitness breakfast seller', reasonEs: 'Líder en desayunos saludables de enero' },
      { sku: 'SEA-JAN-03', nameEn: 'Thermal Fleece Beanie & Gloves Set', nameEs: 'Set Gorro y Guantes Térmicos Invierno', deptCode: 'APPAREL', cost: 5.5, price: 12.99, emoji: '🧤', reasonEn: 'Peak winter cold snap impulse item', reasonEs: 'Alta rotación por frentes fríos de invierno' },
    ],
  },
  1: {
    monthNameEn: 'February',
    monthNameEs: 'Febrero',
    themeEn: "Super Bowl Watch Party & Valentine's Day Gifting",
    themeEs: 'Super Bowl (Botanas/Deli) y San Valentín (Regalos/Panadería)',
    eventsEn: ['Super Bowl Sunday (Peak Deli/Beer/Avocados)', "Valentine's Day", "Presidents' Day"],
    eventsEs: ['Domingo de Super Bowl (Pico Deli/Cerveza/Aguacate)', 'Día de San Valentín', "Presidents' Day"],
    focusDepts: { DELI: 1.6, BEVERAGES: 1.65, PRODUCE: 1.5, BAKERY: 1.45, TOYS: 1.4 },
    newSkuIdeas: [
      { sku: 'SEA-FEB-01', nameEn: 'Game Day Hot Buffalo Wings Party Tray (3 lb)', nameEs: 'Charola Alitas Buffalo Super Bowl (3 lb)', deptCode: 'DELI', cost: 11.5, price: 19.99, emoji: '🍗', reasonEn: 'Super Bowl #1 prepared deli seller (+80%)', reasonEs: '#1 en salchichonería para Super Bowl (+80%)' },
      { sku: 'SEA-FEB-02', nameEn: "Valentine's Chocolate-Dipped Strawberries 12ct", nameEs: 'Fresas con Chocolate San Valentín 12 pzas', deptCode: 'BAKERY', cost: 6.8, price: 14.99, emoji: '🍓', reasonEn: 'High-margin Feb 12–14 impulse gift (55% mgn)', reasonEs: 'Regalo de alto margen 12–14 Feb (55% mgn)' },
      { sku: 'SEA-FEB-03', nameEn: "Valentine's Jumbo Heart Plush Bear 18\"", nameEs: 'Oso de Peluche Gigante Corazón 45 cm', deptCode: 'TOYS', cost: 8.5, price: 19.99, emoji: '💝', reasonEn: 'Endcap gifting synergy with bakery/flowers', reasonEs: 'Exhibición cruzada en cabecera con panadería' },
    ],
  },
  2: {
    monthNameEn: 'March',
    monthNameEs: 'Marzo',
    themeEn: "Spring Fresh Produce, St. Patrick's & Early Easter",
    themeEs: 'Primavera Fresca, San Patricio y Pre-Temporada Pascua',
    eventsEn: ['Spring Break Austin', "St. Patrick's Day", 'Early Easter Candy & Toys'],
    eventsEs: ['Spring Break', 'Día de San Patricio', 'Inicio de Pascua (Juguetes y Panadería)'],
    focusDepts: { PRODUCE: 1.4, BEVERAGES: 1.35, APPAREL: 1.45, TOYS: 1.35, HOUSEHOLD: 1.3 },
    newSkuIdeas: [
      { sku: 'SEA-MAR-01', nameEn: 'Corned Beef Brisket Deli Pack (St. Patrick’s)', nameEs: 'Pecho de Res Corned Beef (San Patricio)', deptCode: 'DELI', cost: 6.9, price: 11.99, emoji: '🥩', reasonEn: "St. Patrick's week +90% spike", reasonEs: 'Pico de +90% semana de San Patricio' },
      { sku: 'SEA-MAR-02', nameEn: 'Spring Cleaning Eco Multi-Surface Kit', nameEs: 'Kit Limpieza de Primavera Ecológico', deptCode: 'HOUSEHOLD', cost: 5.2, price: 10.99, emoji: '🧼', reasonEn: 'Spring cleaning surge in March/April', reasonEs: 'Repunte de limpieza de primavera' },
      { sku: 'SEA-MAR-03', nameEn: 'Easter Surprise Egg & Mini Toys Basket', nameEs: 'Canasta de Pascua con Huevos y Mini Juguetes', deptCode: 'TOYS', cost: 6.4, price: 14.99, emoji: '🐣', reasonEn: 'Early Easter endcap display drives margin', reasonEs: 'Cabecera temprana de Pascua de alto margen' },
    ],
  },
  3: {
    monthNameEn: 'April',
    monthNameEs: 'Abril',
    themeEn: 'Easter Feast & Spring Patio Grilling',
    themeEs: 'Cena de Pascua y Temporada de Parrilla',
    eventsEn: ['Easter Sunday', 'Spring Grilling Kickoff'],
    eventsEs: ['Domingo de Pascua', 'Inicio de Asados de Primavera'],
    focusDepts: { DELI: 1.4, BAKERY: 1.45, PRODUCE: 1.4, TOYS: 1.35 },
    newSkuIdeas: [
      { sku: 'SEA-APR-01', nameEn: 'Spiral-Cut Glazed Easter Ham (per lb)', nameEs: 'Jamón Glaseado Espiral de Pascua (lb)', deptCode: 'DELI', cost: 3.1, price: 5.49, emoji: '🍖', reasonEn: 'Easter centerpiece anchor item', reasonEs: 'Producto ancla para cenas de Pascua' },
    ],
  },
  4: {
    monthNameEn: 'May',
    monthNameEs: 'Mayo',
    themeEn: "Cinco de Mayo, Mother's Day & Memorial Day BBQ",
    themeEs: "Cinco de Mayo, Día de las Madres y BBQ Memorial Day",
    eventsEn: ['Cinco de Mayo', "Mother's Day", 'Memorial Day Weekend'],
    eventsEs: ['Cinco de Mayo', 'Día de las Madres', 'Memorial Day BBQ'],
    focusDepts: { PRODUCE: 1.55, BEVERAGES: 1.5, DELI: 1.4, BAKERY: 1.45 },
    newSkuIdeas: [
      { sku: 'SEA-MAY-01', nameEn: 'Fresh Guacamole & Tortilla Chips Fiesta Combo', nameEs: 'Combo Fiesta Guacamole Fresco y Totopos', deptCode: 'PRODUCE', cost: 3.8, price: 7.99, emoji: '🥑', reasonEn: 'Cinco de Mayo & Memorial Day traffic driver', reasonEs: 'Alto tráfico en Cinco de Mayo y Memorial Day' },
    ],
  },
  5: {
    monthNameEn: 'June',
    monthNameEs: 'Junio',
    themeEn: "Summer Hydration, Father's Day & Stone Fruit",
    themeEs: 'Hidratación de Verano, Día del Padre y Fruta de Temporada',
    eventsEn: ["Father's Day BBQ", 'Summer School Break'],
    eventsEs: ['Día del Padre', 'Vacaciones de Verano'],
    focusDepts: { BEVERAGES: 1.6, PRODUCE: 1.5, DAIRY: 1.35, APPAREL: 1.35 },
    newSkuIdeas: [
      { sku: 'SEA-JUN-01', nameEn: 'Seedless Texas Watermelon (Whole)', nameEs: 'Sandía Sin Semilla de Texas (Entera)', deptCode: 'PRODUCE', cost: 3.5, price: 6.99, emoji: '🍉', reasonEn: 'Texas summer peak produce item', reasonEs: 'Producto estrella del verano en Texas' },
    ],
  },
  6: {
    monthNameEn: 'July',
    monthNameEs: 'Julio',
    themeEn: '4th of July Peak BBQ & Outdoor Summer',
    themeEs: '4 de Julio (Pico Parrilladas) y Verano',
    eventsEn: ['Independence Day (July 4)', 'Mid-Summer Heatwave'],
    eventsEs: ['4 de Julio', 'Ola de Calor de Verano'],
    focusDepts: { BEVERAGES: 1.7, DELI: 1.5, PRODUCE: 1.45, TOYS: 1.3 },
    newSkuIdeas: [
      { sku: 'SEA-JUL-01', nameEn: 'Summer Pool & Backyard Water Toys Pack', nameEs: 'Set de Juguetes Acuáticos de Verano', deptCode: 'TOYS', cost: 6.5, price: 14.99, emoji: '🏖️', reasonEn: 'High summer family impulse sales', reasonEs: 'Compra por impulso familiar en julio' },
    ],
  },
  7: {
    monthNameEn: 'August',
    monthNameEs: 'Agosto',
    themeEn: 'Back-to-School Lunches & Apparel',
    themeEs: 'Regreso a Clases (Lonches y Ropa)',
    eventsEn: ['Back-to-School Tax-Free Weekend', 'Lunchbox Restock'],
    eventsEs: ['Fin de Semana Sin Impuestos Escolar', 'Surtido de Loncheras'],
    focusDepts: { APPAREL: 1.65, GROCERY: 1.45, DAIRY: 1.4, BAKERY: 1.35 },
    newSkuIdeas: [
      { sku: 'SEA-AUG-01', nameEn: 'Kids Lunchbox Snack & Cheese Variety 12ct', nameEs: 'Paquete Lonchera Queso y Snacks 12 pzas', deptCode: 'DAIRY', cost: 4.9, price: 8.99, emoji: '🎒', reasonEn: 'Back-to-school weekly staple', reasonEs: 'Básico semanal de regreso a clases' },
    ],
  },
  8: {
    monthNameEn: 'September',
    monthNameEs: 'Septiembre',
    themeEn: 'Labor Day & Football Tailgate Kickoff',
    themeEs: 'Labor Day y Temporada de Fútbol Americano',
    eventsEn: ['Labor Day Weekend', 'NFL / College Football Kickoff'],
    eventsEs: ['Labor Day', 'Inicio Temporada NFL / Colegial'],
    focusDepts: { BEVERAGES: 1.5, DELI: 1.45, GROCERY: 1.3 },
    newSkuIdeas: [
      { sku: 'SEA-SEP-01', nameEn: 'Tailgate Charcuterie & Cheese Sampler', nameEs: 'Tabla Charcutería y Quesos Tailgate', deptCode: 'DELI', cost: 7.5, price: 14.99, emoji: '🏈', reasonEn: 'Weekend game-day party platter', reasonEs: 'Charola lista para partidos de fin de semana' },
    ],
  },
  9: {
    monthNameEn: 'October',
    monthNameEs: 'Octubre',
    themeEn: 'Halloween, Fall Harvest & Pumpkin Spice',
    themeEs: 'Halloween, Cosecha de Otoño y Calabaza',
    eventsEn: ['Halloween Trick-or-Treat', 'Fall Harvest'],
    eventsEs: ['Halloween', 'Temporada de Otoño'],
    focusDepts: { GROCERY: 1.45, BAKERY: 1.5, TOYS: 1.4, PRODUCE: 1.35 },
    newSkuIdeas: [
      { sku: 'SEA-OCT-01', nameEn: 'Jumbo Trick-or-Treat Candy Variety Bag 150ct', nameEs: 'Bolsa Gigante Dulces Halloween 150 pzas', deptCode: 'GROCERY', cost: 9.8, price: 17.99, emoji: '🎃', reasonEn: 'Top October traffic & basket builder', reasonEs: 'Principal generador de tráfico en octubre' },
    ],
  },
  10: {
    monthNameEn: 'November',
    monthNameEs: 'Noviembre',
    themeEn: 'Thanksgiving Feast & Black Friday Gifting',
    themeEs: 'Acción de Gracias (Thanksgiving) y Black Friday',
    eventsEn: ['Thanksgiving Dinner', 'Black Friday Toys & Apparel'],
    eventsEs: ['Cena de Thanksgiving', 'Black Friday Juguetes y Ropa'],
    focusDepts: { DELI: 1.7, BAKERY: 1.65, GROCERY: 1.55, TOYS: 1.6, APPAREL: 1.45 },
    newSkuIdeas: [
      { sku: 'SEA-NOV-01', nameEn: 'Artisan Pumpkin & Pecan Holiday Pie 10"', nameEs: 'Pay Artesanal de Calabaza y Nuez 10"', deptCode: 'BAKERY', cost: 5.5, price: 11.99, emoji: '🥧', reasonEn: 'Thanksgiving week mandatory bakery SKU', reasonEs: 'Indispensable en semana de Thanksgiving' },
    ],
  },
  11: {
    monthNameEn: 'December',
    monthNameEs: 'Diciembre',
    themeEn: 'Christmas Holidays, Toys & Party Catering',
    themeEs: 'Navidad, Juguetes y Cenas Festivas',
    eventsEn: ['Christmas Gifting', "New Year's Eve Celebration"],
    eventsEs: ['Regalos de Navidad', 'Cena de Fin de Año'],
    focusDepts: { TOYS: 1.85, APPAREL: 1.6, BEVERAGES: 1.65, DELI: 1.55, BAKERY: 1.6 },
    newSkuIdeas: [
      { sku: 'SEA-DEC-01', nameEn: 'Holiday Gift Basket (Coffee, Olive Oil & Treats)', nameEs: 'Canasta Navideña Gourmet (Café y Aceite)', deptCode: 'GROCERY', cost: 14.0, price: 29.99, emoji: '🎁', reasonEn: 'High-margin corporate & family gifting', reasonEs: 'Regalo navideño corporativo de alto margen' },
    ],
  },
};

reportsRouter.get('/reports/seasonal-buying', async (_req, res) => {
  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 29 * 86400000);

  const [products, sales30, departments] = await Promise.all([
    prisma.product.findMany({
      where: { active: true },
      include: { department: true },
    }),
    prisma.sale.findMany({
      where: { status: { not: 'VOIDED' }, createdAt: { gte: thirtyDaysAgo } },
      include: { items: true },
    }),
    prisma.department.findMany(),
  ]);

  const deptByCode = new Map(departments.map((d) => [d.code, d]));
  const units30ByProduct = new Map<string, number>();
  for (const s of sales30) {
    for (const it of s.items) {
      units30ByProduct.set(it.productId, round2((units30ByProduct.get(it.productId) || 0) + it.quantity));
    }
  }

  const horizons = [1, 2, 3].map((monthsAhead) => {
    const targetDate = new Date(now.getFullYear(), now.getMonth() + monthsAhead, 1);
    const cal = US_SEASONAL_CALENDAR[targetDate.getMonth()];

    const restockCandidates = products
      .filter((p) => cal.focusDepts[p.department.code] != null)
      .map((p) => {
        const mult = cal.focusDepts[p.department.code];
        const baseMonthlyUnits = Math.max(8, units30ByProduct.get(p.id) || p.reorderPoint);
        const projectedSeasonalUnits = Math.ceil(baseMonthlyUnits * mult);
        const currentTotalStock = round2(p.stockFloor + p.stockBackroom);
        const recommendedBuyQty = Math.max(10, Math.ceil(projectedSeasonalUnits - currentTotalStock * 0.5));
        const estimatedCostUsd = round2(recommendedBuyQty * p.cost);
        const projectedRevenueUsd = round2(recommendedBuyQty * p.price);
        const marginPct = p.price > 0 ? round2(((p.price - p.cost) / p.price) * 100) : 0;
        return {
          productId: p.id,
          sku: p.sku,
          nameEn: p.nameEn,
          nameEs: p.nameEs,
          emoji: p.imageEmoji,
          deptCode: p.department.code,
          deptNameEn: p.department.nameEn,
          deptNameEs: p.department.nameEs,
          unitType: p.unitType,
          unitCost: p.cost,
          unitPrice: p.price,
          upliftPct: Math.round((mult - 1) * 100),
          currentStock: currentTotalStock,
          projectedSeasonalUnits,
          recommendedBuyQty,
          estimatedCostUsd,
          projectedRevenueUsd,
          marginPct,
          priority: mult >= 1.5 || currentTotalStock < p.reorderPoint ? 'HIGH' : 'MEDIUM',
        };
      })
      .sort((a, b) => b.upliftPct - a.upliftPct || b.estimatedCostUsd - a.estimatedCostUsd)
      .slice(0, 8);

    const existingSkus = new Set(products.map((p) => p.sku));
    const newSkuSuggestions = cal.newSkuIdeas.map((idea) => ({
      ...idea,
      departmentId: deptByCode.get(idea.deptCode)?.id || departments[0]?.id,
      alreadyInCatalog: existingSkus.has(idea.sku),
      marginPct: round2(((idea.price - idea.cost) / idea.price) * 100),
    }));

    const totalBudgetUsd = round2(restockCandidates.reduce((acc, r) => acc + r.estimatedCostUsd, 0));
    const totalProjectedRevUsd = round2(restockCandidates.reduce((acc, r) => acc + r.projectedRevenueUsd, 0));

    return {
      monthsAhead,
      year: targetDate.getFullYear(),
      monthNameEn: cal.monthNameEn,
      monthNameEs: cal.monthNameEs,
      themeEn: cal.themeEn,
      themeEs: cal.themeEs,
      eventsEn: cal.eventsEn,
      eventsEs: cal.eventsEs,
      totalBudgetUsd,
      totalProjectedRevUsd,
      restockCandidates,
      newSkuSuggestions,
    };
  });

  res.json({ generatedAt: now.toISOString(), horizons });
});

reportsRouter.post('/reports/seasonal-buying/create-po', async (req, res) => {
  const { items, label } = req.body; // [{ productId, orderedQty, unitCost }]
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'No items selected for seasonal PO' });
  }
  const supplier = await prisma.supplier.findFirst({ where: { active: true } });
  if (!supplier) return res.status(400).json({ error: 'No active supplier found' });

  const totalCost = round2(items.reduce((a: number, i: any) => a + Number(i.orderedQty) * Number(i.unitCost), 0));
  const count = await prisma.purchaseOrder.count();
  const poNumber = `PO-SEA-${String(1045 + count)}`;

  const po = await prisma.purchaseOrder.create({
    data: {
      poNumber,
      supplierId: supplier.id,
      status: 'SENT',
      totalCost,
      expectedAt: new Date(Date.now() + 5 * 86400000),
      blindCountNotes: label ? `Seasonal Buying Plan: ${label}` : null,
      items: {
        create: items.map((i: any) => ({
          productId: i.productId,
          orderedQty: Number(i.orderedQty),
          unitCost: Number(i.unitCost),
        })),
      },
    },
    include: { supplier: true, items: { include: { product: true } } },
  });

  emitRealtime('po:created', po);
  res.status(201).json(po);
});
