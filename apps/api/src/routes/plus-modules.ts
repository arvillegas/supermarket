import { Router } from 'express';
import { round2 } from '@supermercado/shared';
import { prisma } from '../prisma.js';
import { emitRealtime } from '../realtime.js';

export const plusModulesRouter = Router();

// ==================== #2: SMART RECIPE-TO-CART ASSISTANT ====================
interface RecipeBlueprint {
  keywords: string[];
  titleEn: string;
  titleEs: string;
  prepMinutes: number;
  skus: Array<{ sku: string; baseQty: number; noteEn: string; noteEs: string }>;
  stepsEn: string[];
  stepsEs: string[];
}

const RECIPE_BLUEPRINTS: RecipeBlueprint[] = [
  {
    keywords: ['taco', 'guacamole', 'aguacate', 'avocado', 'pavo', 'turkey', 'mexican', 'cena'],
    titleEn: 'Fresh Turkey & Guacamole Tacos',
    titleEs: 'Tacos de Pavo con Guacamole Fresco',
    prepMinutes: 20,
    skus: [
      { sku: 'DEL-001', baseQty: 1, noteEn: 'Sliced oven-roasted turkey', noteEs: 'Pechuga de pavo rebanada' },
      { sku: 'PRO-001', baseQty: 2, noteEn: 'Ripe Hass avocados for guac', noteEs: 'Aguacate Hass para guacamole' },
      { sku: 'PRO-003', baseQty: 1, noteEn: 'Diced Roma tomatoes', noteEs: 'Tomate Roma picado' },
      { sku: 'DEL-003', baseQty: 1, noteEn: 'Grated sharp cheddar', noteEs: 'Queso cheddar rallado' },
      { sku: 'BEV-002', baseQty: 1, noteEn: 'Sparkling lime water pairing', noteEs: 'Agua mineral con limón' },
    ],
    stepsEn: [
      'Mash ripe Hass avocados with diced Roma tomatoes and a pinch of salt for fresh guacamole.',
      'Warm sliced turkey breast on a skillet and top with shredded sharp cheddar.',
      'Serve warm with guacamole and chilled sparkling lime water.',
    ],
    stepsEs: [
      'Machaca el aguacate Hass con tomate Roma picado y sal para hacer guacamole fresco.',
      'Calienta la pechuga de pavo en sartén y derrite queso cheddar encima.',
      'Sirve con guacamole fresco acompañado de agua mineral con limón.',
    ],
  },
  {
    keywords: ['pasta', 'spaghetti', 'espagueti', 'italiana', 'italian', 'aceite', 'olive'],
    titleEn: 'Classic Italian Spaghetti & Artisan Sourdough',
    titleEs: 'Espagueti Italiano con Aceite de Oliva y Pan Artesanal',
    prepMinutes: 25,
    skus: [
      { sku: 'GRO-001', baseQty: 2, noteEn: 'Barilla Spaghetti (2 for $3 promo!)', noteEs: 'Espagueti Barilla (¡promo 2x$3!)' },
      { sku: 'GRO-002', baseQty: 1, noteEn: 'Extra virgin olive oil', noteEs: 'Aceite de oliva extra virgen' },
      { sku: 'PRO-003', baseQty: 2, noteEn: 'Fresh Roma tomato sauce base', noteEs: 'Tomate Roma para salsa fresca' },
      { sku: 'BAK-001', baseQty: 1, noteEn: 'Warm sourdough loaf for dipping', noteEs: 'Pan de masa madre para acompañar' },
      { sku: 'DEL-003', baseQty: 1, noteEn: 'Aged cheese topping', noteEs: 'Queso añejo para gratinar' },
    ],
    stepsEn: [
      'Simmer diced Roma tomatoes in extra virgin olive oil for 12 minutes until rich and fragrant.',
      'Boil Barilla spaghetti al dente and toss directly into the warm olive oil tomato sauce.',
      'Slice and toast the artisan sourdough loaf, finish pasta with shaved cheese.',
    ],
    stepsEs: [
      'Saltea el tomate Roma picado en aceite de oliva extra virgen 12 minutos hasta formar salsa.',
      'Cuece el espagueti al dente e incorpóralo directo a la salsa tibia.',
      'Tuesta rebanadas de pan artesanal de masa madre y sirve con queso rallado.',
    ],
  },
  {
    keywords: ['desayuno', 'breakfast', 'yogurt', 'avena', 'oats', 'cafe', 'coffee', 'saludable', 'healthy', 'fitness', 'huevo', 'eggs'],
    titleEn: 'High-Protein Organic Breakfast & Colombian Coffee',
    titleEs: 'Desayuno Saludable Alto en Proteína y Café Colombiano',
    prepMinutes: 15,
    skus: [
      { sku: 'DAI-002', baseQty: 2, noteEn: 'Greek yogurt (BOGO 2x1 promo!)', noteEs: 'Yogurt griego (¡promo 2x1!)' },
      { sku: 'GRO-003', baseQty: 1, noteEn: 'Rolled oats for bowls', noteEs: 'Avena tradicional' },
      { sku: 'PRO-004', baseQty: 2, noteEn: 'Fresh organic bananas', noteEs: 'Plátano orgánico' },
      { sku: 'DAI-003', baseQty: 1, noteEn: 'Pasture-raised eggs', noteEs: 'Huevo orgánico' },
      { sku: 'GRO-004', baseQty: 1, noteEn: 'Colombian medium roast coffee', noteEs: 'Café colombiano tostado medio' },
      { sku: 'DAI-001', baseQty: 1, noteEn: 'Organic whole milk', noteEs: 'Leche entera orgánica' },
    ],
    stepsEn: [
      'Brew fresh Colombian coffee and warm organic milk to taste.',
      'Layer Greek yogurt with rolled oats and sliced organic bananas.',
      'Scramble pasture-raised eggs on the side for a balanced high-protein start.',
    ],
    stepsEs: [
      'Prepara café colombiano recién pasado con leche entera orgánica.',
      'Arma bowls de yogurt griego con avena tradicional y rodajas de plátano.',
      'Acompaña con huevos orgánicos revueltos para máxima proteína.',
    ],
  },
  {
    keywords: ['pollo', 'chicken', 'rotisserie', 'rostizado', 'familiar', 'family', 'lunch', 'comida'],
    titleEn: 'Quick Family Rotisserie Chicken & Avocado Salad',
    titleEs: 'Comida Familiar Rápida: Pollo Rostizado y Ensalada Fresca',
    prepMinutes: 10,
    skus: [
      { sku: 'DEL-004', baseQty: 1, noteEn: 'Hot ready-to-eat rotisserie chicken', noteEs: 'Pollo rostizado caliente listo' },
      { sku: 'PRO-001', baseQty: 2, noteEn: 'Fresh Hass avocados', noteEs: 'Aguacate Hass' },
      { sku: 'PRO-003', baseQty: 2, noteEn: 'Roma tomatoes', noteEs: 'Tomate Roma' },
      { sku: 'BAK-001', baseQty: 1, noteEn: 'Country sourdough bread', noteEs: 'Pan artesanal' },
      { sku: 'BEV-002', baseQty: 1, noteEn: 'Sparkling lime 12-pack', noteEs: 'Agua mineral 12-pack' },
    ],
    stepsEn: [
      'Carve the hot rotisserie chicken straight onto a family serving platter.',
      'Toss sliced avocados and Roma tomatoes with a drizzle of olive oil.',
      'Serve alongside warm sliced sourdough bread and sparkling water.',
    ],
    stepsEs: [
      'Sirve el pollo rostizado caliente en una fuente familiar.',
      'Mezcla aguacate Hass y tomate Roma frescos en ensalada.',
      'Acompaña con pan de masa madre y agua mineral fría.',
    ],
  },
  {
    keywords: ['fiesta', 'party', 'queso', 'cheese', 'tabla', 'charcuterie', 'cerveza', 'beer', 'ipa', 'jamon', 'ham', 'super bowl'],
    titleEn: 'Artisan Deli Charcuterie Board & Craft IPA Pairing',
    titleEs: 'Tabla de Salchichonería, Quesos y Cerveza Artesanal IPA',
    prepMinutes: 15,
    skus: [
      { sku: 'DEL-001', baseQty: 1, noteEn: 'Oven-roasted turkey breast', noteEs: 'Pechuga de pavo ahumada' },
      { sku: 'DEL-002', baseQty: 1, noteEn: 'Maple glazed honey ham', noteEs: 'Jamón glaseado a la miel' },
      { sku: 'DEL-003', baseQty: 1, noteEn: 'Sharp aged cheddar', noteEs: 'Queso cheddar añejo' },
      { sku: 'BAK-001', baseQty: 1, noteEn: 'Sliced artisan sourdough', noteEs: 'Pan artesanal en rebanadas' },
      { sku: 'PRO-002', baseQty: 1, noteEn: 'Crisp Honeycrisp apple slices', noteEs: 'Manzana Honeycrisp en gajos' },
      { sku: 'BEV-001', baseQty: 1, noteEn: 'Austin Craft Hazy IPA (21+)', noteEs: 'Cerveza artesanal IPA (21+)' },
    ],
    stepsEn: [
      'Arrange folded turkey, honey ham, and cubed aged cheddar on a wooden board.',
      'Add crisp Honeycrisp apple slices and toasted sourdough rounds.',
      'Chill the Austin Craft Hazy IPA 6-pack and serve immediately.',
    ],
    stepsEs: [
      'Acomoda la pechuga de pavo, jamón glaseado y cubos de cheddar añejo en una tabla.',
      'Complementa con gajos de manzana Honeycrisp y pan artesanal tostado.',
      'Sirve con cerveza artesanal IPA bien fría.',
    ],
  },
];

plusModulesRouter.post('/shop/recipe-to-cart', async (req, res) => {
  const prompt = String(req.body.prompt || '').trim();
  const servings = Math.max(1, Math.min(12, Number(req.body.servings || 4)));
  const lower = prompt.toLowerCase();

  const products = await prisma.product.findMany({
    where: { active: true },
    include: { department: true },
  });
  const bySku = new Map(products.map((p) => [p.sku, p]));

  // Score blueprints by keyword hits
  let best: RecipeBlueprint | null = null;
  let bestScore = 0;
  for (const bp of RECIPE_BLUEPRINTS) {
    const score = bp.keywords.reduce((acc, kw) => (lower.includes(kw) ? acc + 1 : acc), 0);
    if (score > bestScore) {
      bestScore = score;
      best = bp;
    }
  }

  const scale = servings <= 2 ? 1 : servings <= 4 ? 1 : servings <= 6 ? 1.5 : 2;
  const matchedItems: any[] = [];

  if (best) {
    for (const s of best.skus) {
      const prod = bySku.get(s.sku);
      if (!prod || prod.stockFloor <= 0) continue;
      const qty = Math.max(1, Math.round(s.baseQty * scale));
      matchedItems.push({
        product: prod,
        quantity: Math.min(qty, Math.max(1, Math.floor(prod.stockFloor))),
        noteEn: s.noteEn,
        noteEs: s.noteEs,
      });
    }
  } else {
    // Dynamic token matching against all catalog products
    const tokens = lower.split(/[^a-záéíóúñ0-9]+/).filter((t) => t.length >= 3);
    const directMatches = products.filter(
      (p) =>
        p.stockFloor > 0 &&
        tokens.some(
          (tok) =>
            p.nameEn.toLowerCase().includes(tok) ||
            p.nameEs.toLowerCase().includes(tok) ||
            p.department.nameEn.toLowerCase().includes(tok) ||
            p.department.nameEs.toLowerCase().includes(tok),
        ),
    );
    const chosen = (directMatches.length > 0 ? directMatches : products.filter((p) => p.stockFloor > 2)).slice(0, 5);
    for (const prod of chosen) {
      matchedItems.push({
        product: prod,
        quantity: Math.max(1, Math.round(scale)),
        noteEn: `Matched from ${prod.department.nameEn}`,
        noteEs: `Seleccionado de ${prod.department.nameEs}`,
      });
    }
  }

  const estimatedTotal = round2(matchedItems.reduce((a, i) => a + i.product.price * i.quantity, 0));

  res.json({
    prompt,
    servings,
    titleEn: best ? best.titleEn : `Custom Smart Basket: "${prompt || 'FreshMarket Essentials'}"`,
    titleEs: best ? best.titleEs : `Canasta Inteligente: "${prompt || 'Esenciales FreshMarket'}"`,
    prepMinutes: best ? best.prepMinutes : 20,
    stepsEn: best
      ? best.stepsEn
      : ['Wash and prep fresh ingredients.', 'Combine and cook to taste.', 'Enjoy fresh from FreshMarket USA!'],
    stepsEs: best
      ? best.stepsEs
      : ['Lava y prepara los ingredientes frescos.', 'Combina y cocina al gusto.', '¡Disfruta con productos frescos de FreshMarket USA!'],
    items: matchedItems,
    estimatedTotal,
  });
});

// ==================== #3: INTERNAL PRODUCTION & RECIPES ====================
plusModulesRouter.get('/production', async (_req, res) => {
  const [recipes, batches] = await Promise.all([
    prisma.productionRecipe.findMany({
      where: { active: true },
      include: { outputProduct: { include: { department: true } } },
      orderBy: { code: 'asc' },
    }),
    prisma.productionBatch.findMany({
      include: { recipe: { include: { outputProduct: true } } },
      orderBy: { createdAt: 'desc' },
      take: 30,
    }),
  ]);

  const totalGood = round2(batches.reduce((a, b) => a + b.actualGoodQty, 0));
  const totalWaste = round2(batches.reduce((a, b) => a + b.wasteQty, 0));
  const totalPlanned = round2(batches.reduce((a, b) => a + b.plannedQty, 0));
  const avgYieldPct = totalPlanned > 0 ? round2((totalGood / totalPlanned) * 100) : 100;

  res.json({
    summary: {
      recipeCount: recipes.length,
      batchCount: batches.length,
      totalGood,
      totalWaste,
      avgYieldPct,
    },
    recipes: recipes.map((r) => ({
      ...r,
      ingredients: JSON.parse(r.ingredientsJson || '[]'),
      totalBatchCost: round2(r.ingredientCostPerBatch + r.laborCostPerBatch),
      unitCostEst: round2((r.ingredientCostPerBatch + r.laborCostPerBatch) / r.yieldQty),
    })),
    batches,
  });
});

plusModulesRouter.post('/production/batches', async (req, res) => {
  const { recipeId, batchesMultiplier = 1, actualGoodQty, wasteQty = 0, producedBy = 'Kitchen Lead' } = req.body;
  const recipe = await prisma.productionRecipe.findUnique({
    where: { id: recipeId },
    include: { outputProduct: true },
  });
  if (!recipe) return res.status(404).json({ error: 'Recipe not found' });

  const mult = Math.max(0.5, Number(batchesMultiplier));
  const plannedQty = round2(recipe.yieldQty * mult);
  const waste = Math.max(0, Number(wasteQty));
  const goodQty = actualGoodQty != null ? Number(actualGoodQty) : Math.max(1, round2(plannedQty - waste));
  const totalBatchCost = round2((recipe.ingredientCostPerBatch + recipe.laborCostPerBatch) * mult);
  const unitCostActual = goodQty > 0 ? round2(totalBatchCost / goodQty) : recipe.outputProduct.cost;

  const count = await prisma.productionBatch.count();
  const batchNumber = `PRD-2026-${String(count + 1).padStart(4, '0')}`;
  const lotNumber = `LOT-PRD-${String(count + 1).padStart(4, '0')}`;
  const expiresAt = new Date(Date.now() + recipe.shelfLifeDays * 86400000);

  const batch = await prisma.productionBatch.create({
    data: {
      batchNumber,
      recipeId: recipe.id,
      batchesMultiplier: mult,
      plannedQty,
      actualGoodQty: goodQty,
      wasteQty: waste,
      totalBatchCost,
      unitCostActual,
      lotNumber,
      expiresAt,
      producedBy,
      status: 'COMPLETED',
    },
    include: { recipe: { include: { outputProduct: true } } },
  });

  // 1. Add finished units straight to sales floor!
  await prisma.product.update({
    where: { id: recipe.outputProductId },
    data: { stockFloor: { increment: goodQty } },
  });

  // 2. Create FEFO InventoryLot automatically!
  await prisma.inventoryLot.create({
    data: {
      productId: recipe.outputProductId,
      lotNumber,
      expiresAt,
      qtyFloor: goodQty,
      qtyBackroom: 0,
      status: recipe.shelfLifeDays <= 3 ? 'EXPIRING_SOON' : 'ACTIVE',
    },
  });

  // 3. Log Kardex production entry
  await prisma.stockMovement.create({
    data: {
      productId: recipe.outputProductId,
      type: 'PRODUCTION',
      quantity: goodQty,
      location: 'FLOOR',
      unitCost: unitCostActual,
      referenceId: batchNumber,
      notes: `Internal production ${recipe.code} (${mult}x batch -> lot ${lotNumber})`,
    },
  });

  // 4. If production waste > 0, record Shrinkage automatically
  if (waste > 0) {
    const manager = await prisma.user.findFirst({ where: { role: { in: ['MANAGER', 'ADMIN'] } } });
    if (manager) {
      await prisma.shrinkageRecord.create({
        data: {
          productId: recipe.outputProductId,
          lotNumber,
          reason: 'DELI_TRIM',
          quantity: waste,
          costImpact: round2(waste * unitCostActual),
          notes: `Production waste during ${batchNumber} (${recipe.nameEn})`,
          reportedById: manager.id,
        },
      });
    }
  }

  emitRealtime('inventory:updated', { batchNumber, productId: recipe.outputProductId });
  res.status(201).json(batch);
});

// ==================== #5: CYCLE COUNT (INVENTARIO FISICO CICLICO) ====================
plusModulesRouter.get('/cycle-counts', async (_req, res) => {
  const sessions = await prisma.cycleCountSession.findMany({
    include: {
      lines: {
        include: { product: { include: { department: true } } },
        orderBy: { product: { nameEn: 'asc' } },
      },
    },
    orderBy: { createdAt: 'desc' },
    take: 25,
  });
  res.json(sessions);
});

plusModulesRouter.post('/cycle-counts/start', async (req, res) => {
  const { departmentCode = 'DAIRY', countedBy = 'Warehouse Staff' } = req.body;

  const products = await prisma.product.findMany({
    where: {
      active: true,
      ...(departmentCode !== 'ALL' ? { department: { code: departmentCode } } : {}),
    },
    include: { department: true },
    orderBy: { nameEn: 'asc' },
  });

  if (products.length === 0) return res.status(404).json({ error: 'No active products found for selected department' });

  const count = await prisma.cycleCountSession.count();
  const countNumber = `CC-2026-${String(count + 1).padStart(4, '0')}`;
  const aisleScope =
    departmentCode === 'ALL'
      ? 'Full Store Cycle Count'
      : `${products[0].department.nameEn} (${products[0].department.aisleRange})`;

  const session = await prisma.cycleCountSession.create({
    data: {
      countNumber,
      departmentCode,
      aisleScope,
      status: 'IN_PROGRESS',
      countedBy,
      totalItems: products.length,
      lines: {
        create: products.map((p) => ({
          productId: p.id,
          expectedFloor: p.stockFloor,
          expectedBack: p.stockBackroom,
          countedFloor: p.stockFloor,
          countedBack: p.stockBackroom,
          varianceQty: 0,
          varianceCostUsd: 0,
        })),
      },
    },
    include: {
      lines: {
        include: { product: { include: { department: true } } },
        orderBy: { product: { nameEn: 'asc' } },
      },
    },
  });

  res.status(201).json(session);
});

plusModulesRouter.post('/cycle-counts/:id/reconcile', async (req, res) => {
  const { counts } = req.body; // [{ lineId, countedFloor, countedBack, notes }]
  const sessionId = String(req.params.id);
  const session = await prisma.cycleCountSession.findUnique({
    where: { id: sessionId },
    include: { lines: { include: { product: true } } },
  });
  if (!session) return res.status(404).json({ error: 'Cycle count session not found' });

  const manager = await prisma.user.findFirst({ where: { role: { in: ['MANAGER', 'ADMIN'] } } });
  let totalVarianceUnits = 0;
  let totalVarianceValue = 0;

  for (const line of session.lines) {
    const entry = (counts || []).find((c: any) => c.lineId === line.id);
    const countedFloor = entry?.countedFloor != null ? Number(entry.countedFloor) : line.expectedFloor;
    const countedBack = entry?.countedBack != null ? Number(entry.countedBack) : line.expectedBack;
    const expectedTotal = round2(line.expectedFloor + line.expectedBack);
    const countedTotal = round2(countedFloor + countedBack);
    const varianceQty = round2(countedTotal - expectedTotal);
    const varianceCostUsd = round2(varianceQty * line.product.cost);

    totalVarianceUnits = round2(totalVarianceUnits + varianceQty);
    totalVarianceValue = round2(totalVarianceValue + varianceCostUsd);

    await prisma.cycleCountLine.update({
      where: { id: line.id },
      data: {
        countedFloor,
        countedBack,
        varianceQty,
        varianceCostUsd,
        notes: entry?.notes || (varianceQty === 0 ? 'Exact match' : `Adjusted by ${varianceQty}`),
      },
    });

    if (countedFloor !== line.expectedFloor || countedBack !== line.expectedBack) {
      await prisma.product.update({
        where: { id: line.productId },
        data: { stockFloor: countedFloor, stockBackroom: countedBack },
      });
      await prisma.stockMovement.create({
        data: {
          productId: line.productId,
          type: 'ADJUSTMENT',
          quantity: varianceQty,
          location: 'FLOOR',
          unitCost: line.product.cost,
          referenceId: session.countNumber,
          notes: `Cycle Count ${session.countNumber} reconciliation (${expectedTotal} -> ${countedTotal})`,
        },
      });
      if (varianceQty < 0 && manager) {
        await prisma.shrinkageRecord.create({
          data: {
            productId: line.productId,
            reason: 'THEFT_SUSPECTED',
            quantity: Math.abs(varianceQty),
            costImpact: Math.abs(varianceCostUsd),
            notes: `Shortage detected in Cycle Count ${session.countNumber}`,
            reportedById: manager.id,
          },
        });
      }
    }
  }

  const reconciled = await prisma.cycleCountSession.update({
    where: { id: session.id },
    data: {
      status: 'RECONCILED',
      varianceUnits: totalVarianceUnits,
      varianceValueUsd: totalVarianceValue,
      reconciledAt: new Date(),
    },
    include: {
      lines: {
        include: { product: { include: { department: true } } },
        orderBy: { product: { nameEn: 'asc' } },
      },
    },
  });

  emitRealtime('inventory:updated', { countNumber: reconciled.countNumber });
  res.json(reconciled);
});
