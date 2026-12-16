import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/auth.js';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding FreshMarket USA database...');

  // Clean in reverse dependency order for repeatable seeding
  await prisma.cycleCountLine.deleteMany();
  await prisma.cycleCountSession.deleteMany();
  await prisma.productionBatch.deleteMany();
  await prisma.productionRecipe.deleteMany();
  await prisma.supplierReturn.deleteMany();
  await prisma.emailLog.deleteMany();
  await prisma.storeExpense.deleteMany();
  await prisma.supplierPayment.deleteMany();
  await prisma.supplierBill.deleteMany();
  await prisma.payrollLine.deleteMany();
  await prisma.payrollRun.deleteMany();
  await prisma.timeEntry.deleteMany();
  await prisma.giftCardTransaction.deleteMany();
  await prisma.giftCard.deleteMany();
  await prisma.shelfTagJob.deleteMany();
  await prisma.clippedCoupon.deleteMany();
  await prisma.digitalCoupon.deleteMany();
  await prisma.offerCampaign.deleteMany();
  await prisma.loyaltyTransaction.deleteMany();
  await prisma.invoice.deleteMany();
  await prisma.onlineOrderItem.deleteMany();
  await prisma.onlineOrder.deleteMany();
  await prisma.assetMaintenance.deleteMany();
  await prisma.fixedAsset.deleteMany();
  await prisma.stand.deleteMany();
  await prisma.purchaseOrderItem.deleteMany();
  await prisma.purchaseOrder.deleteMany();
  await prisma.supplier.deleteMany();
  await prisma.returnRecord.deleteMany();
  await prisma.managerApproval.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.saleItem.deleteMany();
  await prisma.sale.deleteMany();
  await prisma.cashierShift.deleteMany();
  await prisma.shrinkageRecord.deleteMany();
  await prisma.stockMovement.deleteMany();
  await prisma.inventoryLot.deleteMany();
  await prisma.product.deleteMany();
  await prisma.department.deleteMany();
  await prisma.terminal.deleteMany();
  await prisma.user.deleteMany();

  // 1. Users (default demo password for all accounts: demo123 + Texas US hourly wages)
  const defaultPwd = hashPassword('demo123');
  const admin = await prisma.user.create({
    data: { email: 'admin@freshmarketusa.com', name: 'Robert Hayes', role: 'ADMIN', hourlyRate: 38.0, passwordHash: defaultPwd, pinCode: '9999', nfcBadgeId: 'NFC-ADM-001', phone: '(512) 555-0101' },
  });
  const manager = await prisma.user.create({
    data: { email: 'manager@freshmarketusa.com', name: 'Elena Vance', role: 'MANAGER', hourlyRate: 28.0, passwordHash: defaultPwd, pinCode: '1234', nfcBadgeId: 'NFC-MGR-001', phone: '(512) 555-0102' },
  });
  const cashier1 = await prisma.user.create({
    data: { email: 'carlos@freshmarketusa.com', name: 'Carlos Mendez', role: 'CASHIER', hourlyRate: 16.5, passwordHash: defaultPwd, pinCode: '1111', phone: '(512) 555-0103' },
  });
  const cashier2 = await prisma.user.create({
    data: { email: 'sarah@freshmarketusa.com', name: 'Sarah Jenkins', role: 'CASHIER', hourlyRate: 17.0, passwordHash: defaultPwd, pinCode: '2222', phone: '(512) 555-0104' },
  });
  const cashier3 = await prisma.user.create({
    data: { email: 'marcus@freshmarketusa.com', name: 'Marcus Chen', role: 'CASHIER', hourlyRate: 16.5, passwordHash: defaultPwd, pinCode: '3333', phone: '(512) 555-0105' },
  });
  const picker = await prisma.user.create({
    data: { email: 'diego@freshmarketusa.com', name: 'Diego Morales', role: 'PICKER', hourlyRate: 16.0, passwordHash: defaultPwd, pinCode: '4444', phone: '(512) 555-0106' },
  });
  const driver1 = await prisma.user.create({
    data: { email: 'liam@freshmarketusa.com', name: 'Liam Brooks', role: 'DRIVER', hourlyRate: 18.0, passwordHash: defaultPwd, pinCode: '5555', phone: '(512) 555-0107' },
  });
  const driver2 = await prisma.user.create({
    data: { email: 'sofia@freshmarketusa.com', name: 'Sofia Alvarez', role: 'DRIVER', hourlyRate: 18.0, passwordHash: defaultPwd, pinCode: '6666', phone: '(512) 555-0108' },
  });
  const warehouse1 = await prisma.user.create({
    data: { email: 'almacen@freshmarketusa.com', name: 'Jorge Ramirez', role: 'WAREHOUSE', hourlyRate: 18.5, passwordHash: defaultPwd, pinCode: '7001', phone: '(512) 555-0109' },
  });
  const receiver1 = await prisma.user.create({
    data: { email: 'anden@freshmarketusa.com', name: 'Patricia Gomez', role: 'RECEIVER', hourlyRate: 19.0, passwordHash: defaultPwd, pinCode: '7002', phone: '(512) 555-0110' },
  });
  await prisma.user.create({
    data: { email: 'auditor@freshmarketusa.com', name: 'Daniel Sterling (CPA)', role: 'AUDITOR', hourlyRate: 35.0, passwordHash: defaultPwd, pinCode: '8000', phone: '(512) 555-0111' },
  });
  const csLead = await prisma.user.create({
    data: { email: 'cs@freshmarketusa.com', name: 'Valeria Soto', role: 'CUSTOMER_SERVICE', hourlyRate: 19.5, passwordHash: defaultPwd, pinCode: '6001', nfcBadgeId: 'NFC-CS-001', phone: '(512) 555-0112' },
  });
  const customer1 = await prisma.user.create({
    data: { email: 'rachel@example.com', name: 'Rachel Green', role: 'CUSTOMER', hourlyRate: 0, passwordHash: defaultPwd, pinCode: '7777', phone: '(512) 555-9012', loyaltyPoints: 480, loyaltyTier: 'SILVER' },
  });

  // 2. Terminals (3 Traditional POS, 2 Self-Checkout, 3 Price Checkers)
  const reg01 = await prisma.terminal.create({
    data: { code: 'REG-01', name: 'Register 1 (Main Lane)', type: 'TRADITIONAL_POS', status: 'ONLINE', aisleLocation: 'Front End - Lane 1', printerModel: 'Epson TM-T88VII', paymentTerminalId: 'STRIPE-S700-01', scaleConnected: true },
  });
  await prisma.terminal.createMany({
    data: [
      { code: 'REG-02', name: 'Register 2 (Express 15 Items)', type: 'TRADITIONAL_POS', status: 'ONLINE', aisleLocation: 'Front End - Lane 2', printerModel: 'Epson TM-T88VII', paymentTerminalId: 'STRIPE-S700-02', scaleConnected: true },
      { code: 'REG-03', name: 'Register 3 (Full Service)', type: 'TRADITIONAL_POS', status: 'ONLINE', aisleLocation: 'Front End - Lane 3', printerModel: 'Epson TM-T88VII', paymentTerminalId: 'STRIPE-S700-03', scaleConnected: true },
      { code: 'SCO-01', name: 'Self-Checkout 1', type: 'SELF_CHECKOUT', status: 'ONLINE', aisleLocation: 'Front End - SCO Pod A', printerModel: 'Epson TM-m30III', paymentTerminalId: 'STRIPE-WISEPOS-01', scaleConnected: true },
      { code: 'SCO-02', name: 'Self-Checkout 2', type: 'SELF_CHECKOUT', status: 'ONLINE', aisleLocation: 'Front End - SCO Pod B', printerModel: 'Epson TM-m30III', paymentTerminalId: 'STRIPE-WISEPOS-02', scaleConnected: true },
      { code: 'KIOSK-01', name: 'Price Checker 1 (Dairy & Grocery)', type: 'PRICE_CHECKER', status: 'ONLINE', aisleLocation: 'Aisle 2 Endcap' },
      { code: 'KIOSK-02', name: 'Price Checker 2 (Produce & Deli)', type: 'PRICE_CHECKER', status: 'ONLINE', aisleLocation: 'Fresh Perimeter' },
      { code: 'KIOSK-03', name: 'Price Checker 3 (Apparel & Toys)', type: 'PRICE_CHECKER', status: 'ONLINE', aisleLocation: 'Aisle 7 Center' },
    ],
  });

  // 3. Departments
  const deptDefs = [
    { code: 'DELI', nameEn: 'Deli & Charcuterie', nameEs: 'Salchichonería y Deli', taxRate: 0.0, snapEligibleDefault: true, isWeightedDefault: true, aisleRange: 'Perimeter West', color: '#ef4444' },
    { code: 'DAIRY', nameEn: 'Dairy & Eggs', nameEs: 'Lácteos y Huevo', taxRate: 0.0, snapEligibleDefault: true, isWeightedDefault: false, aisleRange: 'Back Wall Coolers', color: '#3b82f6' },
    { code: 'PRODUCE', nameEn: 'Fresh Produce', nameEs: 'Frutas y Verduras', taxRate: 0.0, snapEligibleDefault: true, isWeightedDefault: true, aisleRange: 'Entrance Fresh Market', color: '#22c55e' },
    { code: 'BAKERY', nameEn: 'Artisan Bakery', nameEs: 'Panadería', taxRate: 0.0, snapEligibleDefault: true, isWeightedDefault: false, aisleRange: 'Perimeter East', color: '#f59e0b' },
    { code: 'GROCERY', nameEn: 'Groceries & Pantry', nameEs: 'Abarrotes', taxRate: 0.0, snapEligibleDefault: true, isWeightedDefault: false, aisleRange: 'Aisles 1 - 4', color: '#8b5cf6' },
    { code: 'BEVERAGES', nameEn: 'Beverages & Beer/Wine', nameEs: 'Bebidas y Vinos', taxRate: 0.0825, snapEligibleDefault: false, isWeightedDefault: false, ageRestrictedDefault: true, aisleRange: 'Aisle 5', color: '#06b6d4' },
    { code: 'APPAREL', nameEn: 'Apparel & Basics', nameEs: 'Ropa y Calzado', taxRate: 0.0825, snapEligibleDefault: false, isWeightedDefault: false, aisleRange: 'Aisle 6', color: '#ec4899' },
    { code: 'TOYS', nameEn: 'Toys & Games', nameEs: 'Juguetes', taxRate: 0.0825, snapEligibleDefault: false, isWeightedDefault: false, aisleRange: 'Aisle 7', color: '#f97316' },
    { code: 'HOUSEHOLD', nameEn: 'Home & Cleaning', nameEs: 'Hogar y Limpieza', taxRate: 0.0825, snapEligibleDefault: false, isWeightedDefault: false, aisleRange: 'Aisle 8', color: '#64748b' },
  ];

  const depts: Record<string, any> = {};
  for (const d of deptDefs) {
    depts[d.code] = await prisma.department.create({ data: d });
  }

  // 4. Products (26 items across all departments)
  const productDefs = [
    // DELI
    { sku: 'DEL-001', upc: '041190010011', scalePlu: '01001', nameEn: "Boar's Head OvenGold Turkey Breast", nameEs: 'Pechuga de Pavo Ahumada (Salchichonería)', departmentId: depts.DELI.id, price: 11.99, cost: 7.4, unitType: 'LB', taxable: false, snapEligible: true, expectedWeightLb: 1.0, aisle: 'Deli Counter', standCode: 'DELI-CASE-1', stockFloor: 24, stockBackroom: 40, reorderPoint: 15, imageEmoji: '🦃' },
    { sku: 'DEL-002', upc: '041190010028', scalePlu: '01002', nameEn: 'Maple Glazed Honey Ham', nameEs: 'Jamón Glaseado a la Miel', departmentId: depts.DELI.id, price: 10.49, cost: 6.3, unitType: 'LB', taxable: false, snapEligible: true, expectedWeightLb: 1.0, aisle: 'Deli Counter', standCode: 'DELI-CASE-1', stockFloor: 18, stockBackroom: 32, reorderPoint: 12, imageEmoji: '🍖' },
    { sku: 'DEL-003', upc: '041190010035', scalePlu: '01003', nameEn: 'Sharp Aged Cheddar Block', nameEs: 'Queso Cheddar Añejo', departmentId: depts.DELI.id, price: 9.99, cost: 5.9, unitType: 'LB', taxable: false, snapEligible: true, expectedWeightLb: 0.75, aisle: 'Deli Counter', standCode: 'DELI-CASE-1', stockFloor: 15, stockBackroom: 25, reorderPoint: 10, imageEmoji: '🧀' },
    { sku: 'DEL-004', upc: '041190010042', scalePlu: null, nameEn: 'Hot Rotisserie Chicken (Ready-to-Eat)', nameEs: 'Pollo Rostizado Caliente', departmentId: depts.DELI.id, price: 7.99, cost: 4.5, unitType: 'EACH', taxable: true, taxRateOverride: 0.0825, snapEligible: false, expectedWeightLb: 2.8, aisle: 'Deli Counter', standCode: 'DELI-CASE-1', stockFloor: 2, stockBackroom: 2, reorderPoint: 8, imageEmoji: '🍗' },

    // DAIRY
    { sku: 'DAI-001', upc: '078742351865', nameEn: 'Organic Whole Milk 1 Gallon', nameEs: 'Leche Entera Orgánica 1 Galón', departmentId: depts.DAIRY.id, price: 5.49, cost: 3.4, unitType: 'EACH', taxable: false, snapEligible: true, expectedWeightLb: 8.6, aisle: 'Dairy Wall', standCode: 'COOLER-D1', stockFloor: 28, stockBackroom: 48, reorderPoint: 20, imageEmoji: '🥛' },
    { sku: 'DAI-002', upc: '036632027054', nameEn: 'Greek Plain Yogurt 32 oz', nameEs: 'Yogurt Griego Natural 32 oz', departmentId: depts.DAIRY.id, price: 4.99, cost: 2.9, unitType: 'EACH', taxable: false, snapEligible: true, expectedWeightLb: 2.1, aisle: 'Dairy Wall', standCode: 'COOLER-D1', stockFloor: 14, stockBackroom: 24, reorderPoint: 12, promoType: 'BOGO', promoLabelEn: 'Buy 1 Get 1 Free', promoLabelEs: '2x1 en Yogurt Griego', imageEmoji: '🥣' },
    { sku: 'DAI-003', upc: '071514111011', nameEn: 'Pasture-Raised Large Eggs 12ct', nameEs: 'Huevo Orgánico 12 piezas', departmentId: depts.DAIRY.id, price: 4.79, cost: 2.85, unitType: 'EACH', taxable: false, snapEligible: true, expectedWeightLb: 1.5, aisle: 'Dairy Wall', standCode: 'COOLER-D1', stockFloor: 6, stockBackroom: 36, reorderPoint: 15, imageEmoji: '🥚' },
    { sku: 'DAI-004', upc: '034500151368', nameEn: 'Sweet Cream Unsalted Butter 16 oz', nameEs: 'Mantequilla Sin Sal 16 oz', departmentId: depts.DAIRY.id, price: 4.49, cost: 2.7, unitType: 'EACH', taxable: false, snapEligible: true, expectedWeightLb: 1.05, aisle: 'Dairy Wall', standCode: 'COOLER-D1', stockFloor: 22, stockBackroom: 30, reorderPoint: 15, imageEmoji: '🧈' },

    // PRODUCE
    { sku: 'PRO-001', upc: '033383404602', scalePlu: '04046', nameEn: 'Hass Avocados (Fresh)', nameEs: 'Aguacate Hass Fresco', departmentId: depts.PRODUCE.id, price: 2.99, cost: 1.65, unitType: 'LB', taxable: false, snapEligible: true, expectedWeightLb: 1.0, aisle: 'Produce Market', standCode: 'ISLAND-P1', stockFloor: 55, stockBackroom: 80, reorderPoint: 30, imageEmoji: '🥑' },
    { sku: 'PRO-002', upc: '033383328301', scalePlu: '03283', nameEn: 'Honeycrisp Apples', nameEs: 'Manzana Honeycrisp', departmentId: depts.PRODUCE.id, price: 2.49, cost: 1.35, unitType: 'LB', taxable: false, snapEligible: true, expectedWeightLb: 1.0, aisle: 'Produce Market', standCode: 'ISLAND-P1', stockFloor: 70, stockBackroom: 90, reorderPoint: 35, imageEmoji: '🍎' },
    { sku: 'PRO-003', upc: '033383408709', scalePlu: '04087', nameEn: 'Vine-Ripened Roma Tomatoes', nameEs: 'Tomate Roma Fresco', departmentId: depts.PRODUCE.id, price: 1.79, cost: 0.9, unitType: 'LB', taxable: false, snapEligible: true, expectedWeightLb: 1.0, aisle: 'Produce Market', standCode: 'ISLAND-P1', stockFloor: 48, stockBackroom: 65, reorderPoint: 25, imageEmoji: '🍅' },
    { sku: 'PRO-004', upc: '033383940113', scalePlu: '94011', nameEn: 'Organic Bananas', nameEs: 'Plátano Orgánico', departmentId: depts.PRODUCE.id, price: 0.79, cost: 0.42, unitType: 'LB', taxable: false, snapEligible: true, expectedWeightLb: 1.5, aisle: 'Produce Market', standCode: 'ISLAND-P1', stockFloor: 95, stockBackroom: 110, reorderPoint: 40, imageEmoji: '🍌' },

    // BAKERY
    { sku: 'BAK-001', upc: '073410112018', nameEn: 'Artisan Country Sourdough Loaf', nameEs: 'Pan Artesanal de Masa Madre', departmentId: depts.BAKERY.id, price: 4.5, cost: 1.9, unitType: 'EACH', taxable: false, snapEligible: true, expectedWeightLb: 1.5, aisle: 'Bakery', standCode: 'BAKERY-1', stockFloor: 16, stockBackroom: 10, reorderPoint: 8, imageEmoji: '🍞' },
    { sku: 'BAK-002', upc: '073410112025', nameEn: 'All-Butter Croissants 6ct', nameEs: 'Croissants de Mantequilla 6 pzas', departmentId: depts.BAKERY.id, price: 5.99, cost: 2.6, unitType: 'EACH', taxable: false, snapEligible: true, expectedWeightLb: 0.85, aisle: 'Bakery', standCode: 'BAKERY-1', stockFloor: 0, stockBackroom: 0, reorderPoint: 8, imageEmoji: '🥐' },

    // GROCERY
    { sku: 'GRO-001', upc: '076808501094', nameEn: 'Barilla Spaghetti No. 5 (16 oz)', nameEs: 'Espagueti Barilla 16 oz', departmentId: depts.GROCERY.id, price: 1.99, cost: 1.05, unitType: 'EACH', taxable: false, snapEligible: true, expectedWeightLb: 1.05, aisle: 'Aisle 1', standCode: 'AISLE-1', stockFloor: 64, stockBackroom: 120, reorderPoint: 30, promoType: 'BUNDLE_2_FOR', promoValue: 3.0, promoLabelEn: '2 for $3.00', promoLabelEs: '2 por $3.00', imageEmoji: '🍝' },
    { sku: 'GRO-002', upc: '041790001602', nameEn: 'Extra Virgin Olive Oil 500ml', nameEs: 'Aceite de Oliva Extra Virgen 500ml', departmentId: depts.GROCERY.id, price: 11.49, cost: 6.9, unitType: 'EACH', taxable: false, snapEligible: true, expectedWeightLb: 1.9, aisle: 'Aisle 2', standCode: 'AISLE-2', stockFloor: 24, stockBackroom: 36, reorderPoint: 12, imageEmoji: '🫒' },
    { sku: 'GRO-003', upc: '030000010402', nameEn: 'Old Fashioned Rolled Oats 42 oz', nameEs: 'Avena Tradicional 42 oz', departmentId: depts.GROCERY.id, price: 4.89, cost: 2.75, unitType: 'EACH', taxable: false, snapEligible: true, expectedWeightLb: 2.8, aisle: 'Aisle 2', standCode: 'AISLE-2', stockFloor: 31, stockBackroom: 40, reorderPoint: 15, imageEmoji: '🌾' },
    { sku: 'GRO-004', upc: '025500003770', nameEn: 'Colombian Medium Roast Coffee 12 oz', nameEs: 'Café Colombiano Tostado Medio 12 oz', departmentId: depts.GROCERY.id, price: 9.99, cost: 5.8, unitType: 'EACH', taxable: false, snapEligible: true, expectedWeightLb: 0.85, aisle: 'Aisle 3', standCode: 'ENDCAP-A1', stockFloor: 20, stockBackroom: 45, reorderPoint: 15, imageEmoji: '☕' },

    // BEVERAGES
    { sku: 'BEV-001', upc: '083820123456', nameEn: 'Austin Craft Hazy IPA 6-Pack (21+)', nameEs: 'Cerveza Artesanal IPA 6-Pack (21+)', departmentId: depts.BEVERAGES.id, price: 11.99, cost: 7.5, unitType: 'EACH', taxable: true, snapEligible: false, ageRestricted: 21, expectedWeightLb: 5.2, aisle: 'Aisle 5', standCode: 'ENDCAP-B1', stockFloor: 18, stockBackroom: 36, reorderPoint: 12, imageEmoji: '🍺' },
    { sku: 'BEV-002', upc: '049000050103', nameEn: 'Sparkling Lime Water 12-Pack', nameEs: 'Agua Mineral con Limón 12-Pack', departmentId: depts.BEVERAGES.id, price: 5.99, cost: 3.4, unitType: 'EACH', taxable: true, snapEligible: true, expectedWeightLb: 10.1, aisle: 'Aisle 5', standCode: 'ENDCAP-B1', stockFloor: 42, stockBackroom: 84, reorderPoint: 20, imageEmoji: '🥤' },

    // APPAREL
    { sku: 'APP-001', upc: '889123400101', nameEn: 'Organic Cotton Tee - Medium / Navy', nameEs: 'Playera Algodón Orgánico - M / Marino', departmentId: depts.APPAREL.id, price: 14.99, cost: 6.5, unitType: 'EACH', taxable: true, snapEligible: false, variantGroup: 'COTTON-TEE', size: 'M', color: 'Navy', expectedWeightLb: 0.45, aisle: 'Aisle 6', standCode: 'APPAREL-R1', stockFloor: 14, stockBackroom: 20, reorderPoint: 8, imageEmoji: '👕' },
    { sku: 'APP-002', upc: '889123400102', nameEn: 'Organic Cotton Tee - Large / Olive', nameEs: 'Playera Algodón Orgánico - G / Olivo', departmentId: depts.APPAREL.id, price: 14.99, cost: 6.5, unitType: 'EACH', taxable: true, snapEligible: false, variantGroup: 'COTTON-TEE', size: 'L', color: 'Olive', expectedWeightLb: 0.48, aisle: 'Aisle 6', standCode: 'APPAREL-R1', stockFloor: 12, stockBackroom: 18, reorderPoint: 8, imageEmoji: '👕' },
    { sku: 'APP-003', upc: '889123400201', nameEn: 'Canvas Utility Jacket - Large / Indigo', nameEs: 'Chamarra de Lona - G / Índigo', departmentId: depts.APPAREL.id, price: 39.99, cost: 18.0, unitType: 'EACH', taxable: true, snapEligible: false, variantGroup: 'JACKET', size: 'L', color: 'Indigo', expectedWeightLb: 1.8, aisle: 'Aisle 6', standCode: 'APPAREL-R1', stockFloor: 7, stockBackroom: 10, reorderPoint: 4, imageEmoji: '🧥' },

    // TOYS
    { sku: 'TOY-001', upc: '673419231558', nameEn: 'LEGO Classic Creative Brick Box', nameEs: 'Caja Creativa LEGO Classic', departmentId: depts.TOYS.id, price: 24.99, cost: 14.5, unitType: 'EACH', taxable: true, snapEligible: false, expectedWeightLb: 1.75, aisle: 'Aisle 7', standCode: 'TOYS-E1', stockFloor: 16, stockBackroom: 24, reorderPoint: 8, promoType: 'PERCENT_OFF', promoValue: 15, promoLabelEn: '15% Off Holiday Promo', promoLabelEs: '15% de Descuento', imageEmoji: '🧱' },
    { sku: 'TOY-002', upc: '673419231992', nameEn: 'Cuddly Plush Teddy Bear 12"', nameEs: 'Oso de Peluche 30 cm', departmentId: depts.TOYS.id, price: 12.99, cost: 5.5, unitType: 'EACH', taxable: true, snapEligible: false, expectedWeightLb: 0.65, aisle: 'Aisle 7', standCode: 'TOYS-E1', stockFloor: 19, stockBackroom: 15, reorderPoint: 8, imageEmoji: '🧸' },

    // HOUSEHOLD
    { sku: 'HOU-001', upc: '037000741237', nameEn: 'Ultra Paper Towels 6 Giant Rolls', nameEs: 'Toallas de Papel 6 Rollos Gigantes', departmentId: depts.HOUSEHOLD.id, price: 9.49, cost: 5.4, unitType: 'EACH', taxable: true, snapEligible: false, expectedWeightLb: 3.1, aisle: 'Aisle 8', standCode: 'AISLE-8', stockFloor: 26, stockBackroom: 50, reorderPoint: 15, imageEmoji: '🧻' },
  ];

  const products: Record<string, any> = {};
  for (const p of productDefs) {
    products[p.sku] = await prisma.product.create({ data: p });
  }

  // 5. Inventory Lots (including expiring soon lots for anti-shrinkage clearance!)
  const now = new Date();
  const daysFromNow = (d: number) => new Date(now.getTime() + d * 86400000);

  await prisma.inventoryLot.createMany({
    data: [
      { productId: products['DAI-002'].id, lotNumber: 'LOT-YOG-2612X', expiresAt: daysFromNow(-2), qtyFloor: 4, qtyBackroom: 0, status: 'EXPIRED' },
      { productId: products['DEL-003'].id, lotNumber: 'LOT-CHD-2612X', expiresAt: daysFromNow(-1), qtyFloor: 3.5, qtyBackroom: 0, status: 'EXPIRED' },
      { productId: products['BAK-001'].id, lotNumber: 'LOT-SRD-2612T', expiresAt: daysFromNow(0), qtyFloor: 5, qtyBackroom: 0, status: 'EXPIRING_SOON' },
      { productId: products['DAI-001'].id, lotNumber: 'LOT-MLK-2612A', expiresAt: daysFromNow(2), qtyFloor: 10, qtyBackroom: 4, status: 'EXPIRING_SOON' },
      { productId: products['DAI-001'].id, lotNumber: 'LOT-MLK-2612B', expiresAt: daysFromNow(14), qtyFloor: 18, qtyBackroom: 44, status: 'ACTIVE' },
      { productId: products['DAI-002'].id, lotNumber: 'LOT-YOG-2612A', expiresAt: daysFromNow(3), qtyFloor: 8, qtyBackroom: 6, status: 'EXPIRING_SOON' },
      { productId: products['DEL-001'].id, lotNumber: 'LOT-TRK-2612A', expiresAt: daysFromNow(4), qtyFloor: 10, qtyBackroom: 8, status: 'EXPIRING_SOON' },
      { productId: products['DAI-003'].id, lotNumber: 'LOT-EGG-2612A', expiresAt: daysFromNow(18), qtyFloor: 6, qtyBackroom: 36, status: 'ACTIVE' },
    ],
  });

  // 6. Stands / Planogram (Visual Store Floor Map)
  await prisma.stand.createMany({
    data: [
      { code: 'ISLAND-P1', nameEn: 'Fresh Produce Island', nameEs: 'Isla de Frutas y Verduras', zone: 'PERIMETER', aisle: 'Produce Market', type: 'ISLAND', departmentId: depts.PRODUCE.id, fillLevelPct: 92, mapX: 1, mapY: 1, mapW: 3, mapH: 2 },
      { code: 'DELI-CASE-1', nameEn: 'Deli & Charcuterie Service Case', nameEs: 'Vitrina de Salchichonería', zone: 'REFRIGERATED', aisle: 'Deli Counter', type: 'REFRIGERATED_CASE', departmentId: depts.DELI.id, rentedByBrand: "Boar's Head", monthlyRentUsd: 850, leaseEndsAt: daysFromNow(120), fillLevelPct: 88, mapX: 1, mapY: 4, mapW: 2, mapH: 3 },
      { code: 'COOLER-D1', nameEn: 'Back Wall Dairy Coolers', nameEs: 'Refrigeradores de Lácteos', zone: 'REFRIGERATED', aisle: 'Dairy Wall', type: 'REFRIGERATED_CASE', departmentId: depts.DAIRY.id, fillLevelPct: 22, mapX: 4, mapY: 1, mapW: 5, mapH: 1 },
      { code: 'BAKERY-1', nameEn: 'Artisan Bakery Table', nameEs: 'Mesa de Panadería', zone: 'PERIMETER', aisle: 'Bakery', type: 'ISLAND', departmentId: depts.BAKERY.id, fillLevelPct: 78, mapX: 10, mapY: 1, mapW: 2, mapH: 2 },
      { code: 'AISLE-1', nameEn: 'Aisle 1 - Pasta & Sauces', nameEs: 'Pasillo 1 - Pastas y Salsas', zone: 'CENTER_STORE', aisle: 'Aisle 1', type: 'GONDOLA', departmentId: depts.GROCERY.id, fillLevelPct: 86, mapX: 4, mapY: 3, mapW: 1, mapH: 4 },
      { code: 'AISLE-2', nameEn: 'Aisle 2 - Oils & Breakfast', nameEs: 'Pasillo 2 - Aceites y Desayuno', zone: 'CENTER_STORE', aisle: 'Aisle 2', type: 'GONDOLA', departmentId: depts.GROCERY.id, fillLevelPct: 81, mapX: 6, mapY: 3, mapW: 1, mapH: 4 },
      { code: 'ENDCAP-A1', nameEn: 'Coffee Feature Endcap', nameEs: 'Cabecera Destacada de Café', zone: 'CENTER_STORE', aisle: 'Aisle 3', type: 'ENDCAP', departmentId: depts.GROCERY.id, rentedByBrand: 'Juan Valdez USA', monthlyRentUsd: 600, leaseEndsAt: daysFromNow(45), fillLevelPct: 95, mapX: 7, mapY: 3, mapW: 1, mapH: 1 },
      { code: 'ENDCAP-B1', nameEn: 'Beverage & Craft Beer Endcap', nameEs: 'Cabecera de Bebidas y Cerveza', zone: 'CENTER_STORE', aisle: 'Aisle 5', type: 'ENDCAP', departmentId: depts.BEVERAGES.id, rentedByBrand: 'Coca-Cola / Topo Chico', monthlyRentUsd: 1100, leaseEndsAt: daysFromNow(90), fillLevelPct: 90, mapX: 8, mapY: 3, mapW: 1, mapH: 4 },
      { code: 'APPAREL-R1', nameEn: 'Apparel & Basics Racks', nameEs: 'Exhibidores de Ropa', zone: 'CENTER_STORE', aisle: 'Aisle 6', type: 'GONDOLA', departmentId: depts.APPAREL.id, fillLevelPct: 74, mapX: 10, mapY: 4, mapW: 1, mapH: 3 },
      { code: 'TOYS-E1', nameEn: 'Toys Feature Endcap', nameEs: 'Cabecera de Juguetes', zone: 'CENTER_STORE', aisle: 'Aisle 7', type: 'ENDCAP', departmentId: depts.TOYS.id, rentedByBrand: 'LEGO Retail Partner', monthlyRentUsd: 750, leaseEndsAt: daysFromNow(60), fillLevelPct: 84, mapX: 11, mapY: 4, mapW: 1, mapH: 3 },
    ],
  });

  // 7. Fixed Assets / Mobiliario & Equipment
  const coolerDairy = await prisma.fixedAsset.create({
    data: { assetTag: 'AST-CLR-001', nameEn: 'Walk-In Dairy Cooler #1', nameEs: 'Cámara Fría de Lácteos #1', category: 'REFRIGERATION', brand: 'Hussmann', model: 'RLN-4D', serialNumber: 'HSM-2024-8821', location: 'Dairy Wall', status: 'OPERATIONAL', purchaseDate: new Date('2024-03-15'), warrantyUntil: new Date('2029-03-15'), purchaseCost: 18500, hasTempSensor: true, currentTempF: 36.8, minTempF: 33, maxTempF: 40 },
  });
  const coolerDeli = await prisma.fixedAsset.create({
    data: { assetTag: 'AST-CLR-002', nameEn: 'Deli Refrigerated Service Case', nameEs: 'Vitrina Refrigerada de Salchichonería', category: 'REFRIGERATION', brand: 'Hillphoenix', model: 'C3DM-12', serialNumber: 'HLP-2024-4410', location: 'Deli Counter', status: 'ALERT', purchaseDate: new Date('2024-04-01'), warrantyUntil: new Date('2029-04-01'), purchaseCost: 14200, hasTempSensor: true, currentTempF: 43.4, minTempF: 33, maxTempF: 40 },
  });
  await prisma.fixedAsset.createMany({
    data: [
      { assetTag: 'AST-SCL-001', nameEn: 'Deli Labeling Scale #1', nameEs: 'Báscula Etiquetadora Salchichonería #1', category: 'SCALE', brand: 'Hobart', model: 'HTi-7', serialNumber: 'HBT-99102', location: 'Deli Counter', status: 'OPERATIONAL', purchaseDate: new Date('2025-01-10'), warrantyUntil: new Date('2028-01-10'), purchaseCost: 3450, hasTempSensor: false },
      { assetTag: 'AST-SCL-002', nameEn: 'Produce Labeling Scale #2', nameEs: 'Báscula Etiquetadora Verduras #2', category: 'SCALE', brand: 'Mettler Toledo', model: 'bPro U2', serialNumber: 'MTL-77412', location: 'Produce Market', status: 'OPERATIONAL', purchaseDate: new Date('2025-01-10'), warrantyUntil: new Date('2028-01-10'), purchaseCost: 3100, hasTempSensor: false },
      { assetTag: 'AST-POS-001', nameEn: 'POS Lane Bundle (3x Registers + PinPads + Epson)', nameEs: 'Paquete 3 Cajas POS + PinPads + Impresoras', category: 'POS_HARDWARE', brand: 'Epson / Stripe', model: 'TM-T88VII + S700', serialNumber: 'POS-BNDL-01', location: 'Front End Lanes 1-3', status: 'OPERATIONAL', purchaseDate: new Date('2025-06-01'), warrantyUntil: new Date('2028-06-01'), purchaseCost: 6900, hasTempSensor: false },
      { assetTag: 'AST-SCO-001', nameEn: 'Self-Checkout Twin Pod (2x Lanes + Bag Scales)', nameEs: 'Módulo Doble Autocobro (2 Carriles)', category: 'POS_HARDWARE', brand: 'Diebold / Custom', model: 'SCO-200', serialNumber: 'SCO-2025-002', location: 'Front End SCO Pod', status: 'OPERATIONAL', purchaseDate: new Date('2025-08-15'), warrantyUntil: new Date('2028-08-15'), purchaseCost: 12400, hasTempSensor: false },
      { assetTag: 'AST-KSK-001', nameEn: 'Price Checker Kiosks (3x Wall Tablets)', nameEs: '3 Consultores de Precios en Pasillo', category: 'KIOSK', brand: 'Zebra', model: 'CC6000', serialNumber: 'ZBR-KSK-03', location: 'Aisles 2, Fresh & 7', status: 'OPERATIONAL', purchaseDate: new Date('2025-08-20'), warrantyUntil: new Date('2028-08-20'), purchaseCost: 2850, hasTempSensor: false },
      { assetTag: 'AST-CRT-001', nameEn: 'Shopping Cart Fleet (120 Units)', nameEs: 'Flotilla de Carritos de Súper (120 u.)', category: 'CART_FLEET', brand: 'Unarco', model: 'ShopMax 180L', serialNumber: 'UNR-120-LOT', location: 'Main Entrance', status: 'MAINTENANCE_DUE', purchaseDate: new Date('2024-02-01'), warrantyUntil: new Date('2027-02-01'), purchaseCost: 19200, hasTempSensor: false },
      { assetTag: 'AST-MHE-001', nameEn: 'Electric Pallet Jack 4500 lb', nameEs: 'Patín Eléctrico de Carga 4500 lb', category: 'MATERIAL_HANDLING', brand: 'Crown', model: 'WP 3200', serialNumber: 'CRW-55301', location: 'Receiving Dock', status: 'OPERATIONAL', purchaseDate: new Date('2024-07-01'), warrantyUntil: new Date('2027-07-01'), purchaseCost: 5600, hasTempSensor: false },
    ],
  });

  await prisma.assetMaintenance.createMany({
    data: [
      { assetId: coolerDairy.id, type: 'PREVENTIVE', description: 'Condenser coil cleaning & refrigerant check', cost: 280, technician: 'CoolTech Austin LLC', performedAt: daysFromNow(-25), nextDueAt: daysFromNow(65) },
      { assetId: coolerDeli.id, type: 'REPAIR', description: 'Thermostat drift warning — scheduled compressor inspection', cost: 0, technician: 'CoolTech Austin LLC', performedAt: daysFromNow(-1), nextDueAt: daysFromNow(1) },
    ],
  });

  // 8. Suppliers & Purchase Orders
  const sup1 = await prisma.supplier.create({
    data: { code: 'SUP-UNFI', name: 'UNFI Natural & Grocery Distributors', category: 'Grocery & Dairy', contactName: 'Hannah Brooks', phone: '(800) 555-2211', email: 'orders@unfi-demo.com', paymentTerms: 'Net 30', leadTimeDays: 2, rating: 4.9 },
  });
  const sup2 = await prisma.supplier.create({
    data: { code: 'SUP-BH', name: "Boar's Head Provisions Texas", category: 'Deli & Charcuterie', contactName: 'Marco Rossi', phone: '(512) 555-8833', email: 'txdeli@boarshead-demo.com', paymentTerms: 'Net 15', leadTimeDays: 1, rating: 4.95 },
  });
  const sup3 = await prisma.supplier.create({
    data: { code: 'SUP-TXP', name: 'Lone Star Fresh Produce Co-op', category: 'Fresh Produce', contactName: 'Elena Cruz', phone: '(512) 555-7744', email: 'dispatch@lonestarproduce-demo.com', paymentTerms: 'Net 7', leadTimeDays: 1, rating: 4.7 },
  });
  const sup4 = await prisma.supplier.create({
    data: { code: 'SUP-GM', name: 'Heartland General Merchandise (Apparel & Toys)', category: 'Apparel & Toys', contactName: 'David Kim', phone: '(214) 555-3399', email: 'sales@heartlandgm-demo.com', paymentTerms: 'Net 45', leadTimeDays: 5, rating: 4.6 },
  });

  await prisma.purchaseOrder.create({
    data: {
      poNumber: 'PO-2026-1042',
      supplierId: sup1.id,
      status: 'SENT',
      totalCost: 628.0,
      expectedAt: daysFromNow(0),
      items: {
        create: [
          { productId: products['DAI-001'].id, orderedQty: 50, unitCost: 3.4 },
          { productId: products['DAI-003'].id, orderedQty: 60, unitCost: 2.85 },
          { productId: products['GRO-004'].id, orderedQty: 30, unitCost: 5.8 },
          { productId: products['GRO-001'].id, orderedQty: 100, unitCost: 1.05 },
        ],
      },
    },
  });

  const poReceived = await prisma.purchaseOrder.create({
    data: {
      poNumber: 'PO-2026-1039',
      supplierId: sup2.id,
      status: 'RECEIVED',
      totalCost: 353.0,
      expectedAt: daysFromNow(-2),
      receivedAt: daysFromNow(-2),
      blindCountNotes: 'Exact match on cold chain dock inspection (36°F truck temp).',
      items: {
        create: [
          { productId: products['DEL-001'].id, orderedQty: 30, receivedQty: 30, unitCost: 7.4, discrepancy: 0 },
          { productId: products['DEL-002'].id, orderedQty: 20, receivedQty: 20, unitCost: 6.3, discrepancy: 0 },
        ],
      },
    },
  });

  // 9. Shrinkage Records (Mermas)
  await prisma.shrinkageRecord.createMany({
    data: [
      { productId: products['DEL-001'].id, lotNumber: 'LOT-TRK-2612A', reason: 'DELI_TRIM', quantity: 1.8, costImpact: 13.32, notes: 'End-of-loaf slicing trim waste', reportedById: manager.id, createdAt: daysFromNow(-1) },
      { productId: products['PRO-003'].id, reason: 'DAMAGED_FLOOR', quantity: 4.5, costImpact: 4.05, notes: 'Bruised tomatoes culled during morning check', reportedById: cashier1.id, createdAt: daysFromNow(-1) },
      { productId: products['DAI-002'].id, lotNumber: 'LOT-YOG-2611Z', reason: 'EXPIRED', quantity: 3, costImpact: 8.7, notes: 'Pulled from cooler past sell-by date', reportedById: manager.id, createdAt: daysFromNow(-2) },
    ],
  });

  // 10. Open Cashier Shift on REG-01 + Historical Sales + Sample B2B Invoice
  const shift1 = await prisma.cashierShift.create({
    data: { terminalId: reg01.id, cashierId: cashier1.id, openingFloat: 250.0, expectedCash: 282.45, status: 'OPEN' },
  });

  const sale1 = await prisma.sale.create({
    data: {
      receiptNumber: 'RCP-2026-0001',
      terminalId: reg01.id,
      shiftId: shift1.id,
      cashierId: cashier1.id,
      channel: 'POS',
      subtotal: 41.96,
      discountTotal: 3.75,
      taxTotal: 1.75,
      snapEligibleTotal: 16.97,
      total: 39.96,
      status: 'COMPLETED',
      customerName: 'Austin Bistro Catering LLC',
      customerEmail: 'ap@austinbistro.com',
      items: {
        create: [
          { productId: products['DAI-001'].id, productName: products['DAI-001'].nameEn, upc: products['DAI-001'].upc, quantity: 1, unitType: 'EACH', unitPrice: 5.49, discount: 0, taxAmount: 0, lineTotal: 5.49, taxable: false, snapEligible: true },
          { productId: products['GRO-002'].id, productName: products['GRO-002'].nameEn, upc: products['GRO-002'].upc, quantity: 1, unitType: 'EACH', unitPrice: 11.49, discount: 0, taxAmount: 0, lineTotal: 11.49, taxable: false, snapEligible: true },
          { productId: products['TOY-001'].id, productName: products['TOY-001'].nameEn, upc: products['TOY-001'].upc, quantity: 1, unitType: 'EACH', unitPrice: 24.99, discount: 3.75, taxAmount: 1.75, lineTotal: 22.99, taxable: true, snapEligible: false },
        ],
      },
      payments: {
        create: [
          { method: 'CARD_CONTACTLESS', amount: 39.96, cardLast4: '4242', cardBrand: 'VISA', authCode: 'AUTH84921', terminalTxId: 'pi_demo_0001' },
        ],
      },
    },
  });

  await prisma.invoice.create({
    data: {
      invoiceNumber: 'INV-2026-0001',
      saleId: sale1.id,
      customerName: 'Chef Mateo Silva',
      companyName: 'Austin Bistro Catering LLC',
      taxExemptId: 'TX-RESALE-884910',
      billingAddress: '904 Congress Ave, Austin, TX 78701',
      email: 'ap@austinbistro.com',
      subtotal: 38.21,
      taxAmount: 1.75,
      total: 39.96,
    },
  });

  // 10b. Historical 30-Day Sales across all 9 Departments (for Daily / Weekly / Monthly Reports!)
  const allProductList = Object.values(products);
  const allCashiers = [cashier1, cashier2, cashier3];
  const payMethods = ['CARD_CONTACTLESS', 'CARD_EMV', 'CASH', 'EBT_SNAP'];
  const allTerms = await prisma.terminal.findMany({ where: { type: { in: ['TRADITIONAL_POS', 'SELF_CHECKOUT'] } } });

  let rcptSeq = 2;
  // Seed today (8 extra sales), past 6 days (3 sales/day), and days 7..29 (2 sales/day)
  const dayPlan: Array<{ daysAgo: number; count: number }> = [
    { daysAgo: 0, count: 8 },
    ...Array.from({ length: 6 }, (_, i) => ({ daysAgo: i + 1, count: 3 })),
    ...Array.from({ length: 22 }, (_, i) => ({ daysAgo: i + 7, count: 2 })),
  ];

  for (const plan of dayPlan) {
    for (let sIdx = 0; sIdx < plan.count; sIdx++) {
      const createdAt = new Date(
        now.getTime() - plan.daysAgo * 86400000 - (sIdx * 45 + (plan.daysAgo === 0 ? 15 : 180)) * 60000,
      );
      const cashier = allCashiers[(rcptSeq + sIdx) % allCashiers.length];
      const term = allTerms[(rcptSeq + sIdx) % allTerms.length];
      const itemCount = 3 + ((rcptSeq + sIdx) % 4);

      let sub = 0;
      let tax = 0;
      let snap = 0;
      const saleItemsData: any[] = [];

      for (let k = 0; k < itemCount; k++) {
        const prod = allProductList[(rcptSeq * 3 + k * 5) % allProductList.length];
        const qty = prod.unitType === 'LB' ? Number((1 + ((k + sIdx) % 3) * 0.45).toFixed(2)) : 1 + ((rcptSeq + k) % 3);
        const gross = Number((qty * prod.price).toFixed(2));
        const itemTax = prod.taxable ? Number((gross * 0.0825).toFixed(2)) : 0;
        const lineTotal = Number((gross + itemTax).toFixed(2));
        sub = Number((sub + gross).toFixed(2));
        tax = Number((tax + itemTax).toFixed(2));
        if (prod.snapEligible) snap = Number((snap + gross).toFixed(2));

        saleItemsData.push({
          productId: prod.id,
          productName: prod.nameEn,
          upc: prod.upc,
          quantity: qty,
          unitType: prod.unitType,
          unitPrice: prod.price,
          discount: 0,
          taxAmount: itemTax,
          lineTotal,
          taxable: prod.taxable,
          snapEligible: prod.snapEligible,
          isScaleItem: Boolean(prod.scalePlu),
        });
      }

      const total = Number((sub + tax).toFixed(2));
      const method = payMethods[(rcptSeq + sIdx) % payMethods.length];

      await prisma.sale.create({
        data: {
          receiptNumber: `RCP-2026-${String(rcptSeq++).padStart(4, '0')}`,
          terminalId: term.id,
          cashierId: cashier.id,
          channel: term.type === 'SELF_CHECKOUT' ? 'SELF_CHECKOUT' : 'POS',
          subtotal: sub,
          discountTotal: 0,
          taxTotal: tax,
          snapEligibleTotal: snap,
          total,
          status: 'COMPLETED',
          createdAt,
          items: { create: saleItemsData },
          payments: {
            create: [
              {
                method: method === 'EBT_SNAP' && snap < total ? 'CARD_CONTACTLESS' : method,
                amount: total,
                cardLast4: method === 'CASH' ? null : String(1000 + ((rcptSeq * 137) % 8999)),
                cardBrand: method === 'CASH' ? null : method === 'EBT_SNAP' ? 'TX LONE STAR EBT' : 'VISA',
                authCode: method === 'CASH' ? null : `AUTH${10000 + rcptSeq}`,
                createdAt,
              },
            ],
          },
        },
      });
    }
  }

  // 11. Sample Online Orders (linked to registered customer Rachel Green + Delivery order)
  await prisma.onlineOrder.create({
    data: {
      orderNumber: 'ORD-2026-0101',
      customerId: customer1.id,
      customerName: 'Rachel Green',
      customerPhone: '(512) 555-9012',
      customerEmail: 'rachel@example.com',
      fulfillmentType: 'CURBSIDE_PICKUP',
      status: 'NEW',
      pickupSlot: 'Today 4:00 PM - 5:00 PM',
      parkingSpot: 'Spot #3',
      deliveryPin: '7319',
      substitutionPref: 'ALLOW_SIMILAR',
      subtotal: 30.71,
      taxTotal: 1.24,
      deliveryFee: 0,
      pointsEarned: 64,
      total: 31.95,
      items: {
        create: [
          { productId: products['PRO-001'].id, productName: products['PRO-001'].nameEn, aisle: 'Produce Market', requestedQty: 2, unitPrice: 2.99 },
          { productId: products['GRO-001'].id, productName: products['GRO-001'].nameEn, aisle: 'Aisle 1', requestedQty: 2, unitPrice: 1.99 },
          { productId: products['DAI-001'].id, productName: products['DAI-001'].nameEn, aisle: 'Dairy Wall', requestedQty: 1, unitPrice: 5.49 },
          { productId: products['APP-001'].id, productName: products['APP-001'].nameEn, aisle: 'Aisle 6', requestedQty: 1, unitPrice: 14.99 },
        ],
      },
    },
  });

  // Historical delivered order for Rachel Green's Order History & Loyalty Wallet
  await prisma.onlineOrder.create({
    data: {
      orderNumber: 'ORD-2026-0088',
      customerId: customer1.id,
      customerName: 'Rachel Green',
      customerPhone: '(512) 555-9012',
      customerEmail: 'rachel@example.com',
      fulfillmentType: 'DELIVERY',
      status: 'DELIVERED',
      deliveryAddress: '1402 Barton Springs Rd, Austin, TX 78704',
      deliveryLat: 30.2588,
      deliveryLng: -97.7611,
      driverId: driver2.id,
      pickerId: picker.id,
      deliveryPin: '6192',
      subtotal: 58.4,
      taxTotal: 1.95,
      deliveryFee: 4.99,
      pointsEarned: 130,
      total: 65.34,
      createdAt: daysFromNow(-8),
      deliveredAt: daysFromNow(-8),
      deliveryPhotoNote: 'Left safely at front porch — Cold bag verified',
      items: {
        create: [
          { productId: products['DEL-001'].id, productName: products['DEL-001'].nameEn, aisle: 'Deli Counter', requestedQty: 1.5, pickedQty: 1.5, unitPrice: 11.99, status: 'PICKED' },
          { productId: products['GRO-004'].id, productName: products['GRO-004'].nameEn, aisle: 'Aisle 3', requestedQty: 2, pickedQty: 2, unitPrice: 9.99, status: 'PICKED' },
          { productId: products['TOY-002'].id, productName: products['TOY-002'].nameEn, aisle: 'Aisle 7', requestedQty: 1, pickedQty: 1, unitPrice: 12.99, status: 'PICKED' },
        ],
      },
    },
  });

  await prisma.loyaltyTransaction.createMany({
    data: [
      { userId: customer1.id, type: 'BONUS', points: 100, usdValue: 1.0, description: 'Welcome Bonus — FreshMarket Rewards', createdAt: daysFromNow(-25) },
      { userId: customer1.id, type: 'EARN', points: 286, usdValue: 2.86, description: 'In-store purchases (Monthly Rewards)', createdAt: daysFromNow(-15) },
      { userId: customer1.id, type: 'EARN', points: 130, usdValue: 1.3, description: 'Order ORD-2026-0088 (2x pts/$1)', referenceId: 'ORD-2026-0088', createdAt: daysFromNow(-8) },
      { userId: customer1.id, type: 'REDEEM', points: -100, usdValue: -1.0, description: 'Redeemed $1.00 Wallet Credit in-store', createdAt: daysFromNow(-4) },
      { userId: customer1.id, type: 'EARN', points: 64, usdValue: 0.64, description: 'Order ORD-2026-0101 (2x pts/$1)', referenceId: 'ORD-2026-0101', createdAt: daysFromNow(0) },
    ],
  });

  await prisma.onlineOrder.create({
    data: {
      orderNumber: 'ORD-2026-0102',
      customerName: 'Michael Torres',
      customerPhone: '(512) 555-3318',
      customerEmail: 'mtorres@example.com',
      fulfillmentType: 'DELIVERY',
      status: 'OUT_FOR_DELIVERY',
      deliveryAddress: '2108 S Lamar Blvd, Apt 204, Austin, TX 78704',
      deliveryLat: 30.2489,
      deliveryLng: -97.7686,
      driverId: driver1.id,
      driverLat: 30.2562,
      driverLng: -97.7618,
      pickerId: picker.id,
      deliveryPin: '4821',
      substitutionPref: 'CALL_ME',
      subtotal: 35.46,
      taxTotal: 0.78,
      deliveryFee: 4.99,
      total: 41.23,
      items: {
        create: [
          { productId: products['DEL-001'].id, productName: products['DEL-001'].nameEn, aisle: 'Deli Counter', requestedQty: 1, pickedQty: 1, unitPrice: 11.99, status: 'PICKED' },
          { productId: products['DAI-003'].id, productName: products['DAI-003'].nameEn, aisle: 'Dairy Wall', requestedQty: 2, pickedQty: 2, unitPrice: 4.79, status: 'PICKED' },
          { productId: products['BAK-001'].id, productName: products['BAK-001'].nameEn, aisle: 'Bakery', requestedQty: 1, pickedQty: 1, unitPrice: 4.5, status: 'PICKED' },
          { productId: products['HOU-001'].id, productName: products['HOU-001'].nameEn, aisle: 'Aisle 8', requestedQty: 1, pickedQty: 1, unitPrice: 9.49, status: 'PICKED' },
        ],
      },
    },
  });

  // 12. Offers, Weekly Ad & Digital Coupons
  await prisma.offerCampaign.createMany({
    data: [
      { titleEn: 'Greek Yogurt Buy 1 Get 1 Free', titleEs: 'Yogurt Griego 2x1 (Folleto Semanal)', badgeText: 'BOGO WEEKLY AD', scope: 'PRODUCT', productId: products['DAI-002'].id, promoType: 'BOGO', membersOnly: false, featuredWeeklyAd: true, startsAt: daysFromNow(-2), endsAt: daysFromNow(5) },
      { titleEn: 'Holiday Toys 15% Off', titleEs: '15% de Descuento en Juguetes LEGO', badgeText: '15% OFF', scope: 'PRODUCT', productId: products['TOY-001'].id, promoType: 'PERCENT_OFF', promoValue: 15, membersOnly: false, featuredWeeklyAd: true, startsAt: daysFromNow(-3), endsAt: daysFromNow(10) },
      { titleEn: 'Barilla Pasta 2 for $3.00', titleEs: 'Pasta Barilla 2 por $3.00', badgeText: '2 FOR $3', scope: 'PRODUCT', productId: products['GRO-001'].id, promoType: 'BUNDLE_2_FOR', promoValue: 3.0, membersOnly: false, featuredWeeklyAd: true, startsAt: daysFromNow(-1), endsAt: daysFromNow(6) },
      { titleEn: 'Members Exclusive: 10% Off Artisan Bakery', titleEs: 'Exclusivo Miembros: 10% en Panadería', badgeText: 'MEMBERS ONLY', scope: 'DEPARTMENT', departmentId: depts.BAKERY.id, promoType: 'PERCENT_OFF', promoValue: 10, membersOnly: true, featuredWeeklyAd: true, startsAt: daysFromNow(0), endsAt: daysFromNow(7) },
    ],
  });

  const cpn1 = await prisma.digitalCoupon.create({
    data: { code: 'SAVE5', titleEn: '$5.00 Off Orders $35+', titleEs: '$5.00 de Descuento en Compras de $35+', discountType: 'FIXED_USD', discountValue: 5.0, minPurchaseUsd: 35, membersOnly: true, expiresAt: daysFromNow(14) },
  });
  await prisma.digitalCoupon.createMany({
    data: [
      { code: 'FRESH15', titleEn: '15% Off Weekly Groceries (Members)', titleEs: '15% de Descuento en tu Súper (Miembros)', discountType: 'PERCENT_OFF', discountValue: 15, minPurchaseUsd: 20, membersOnly: true, expiresAt: daysFromNow(10) },
      { code: 'DELI3', titleEn: '$3.00 Off Deli & Cheese Counter', titleEs: '$3.00 menos en Salchichonería', discountType: 'FIXED_USD', discountValue: 3.0, minPurchaseUsd: 15, membersOnly: false, expiresAt: daysFromNow(7) },
    ],
  });
  await prisma.clippedCoupon.create({
    data: { userId: customer1.id, couponId: cpn1.id },
  });

  // 13. Pending Shelf Tags Print Queue
  await prisma.shelfTagJob.createMany({
    data: [
      { productId: products['DAI-002'].id, tagType: 'PROMO_YELLOW', oldPrice: 4.99, newPrice: 4.99, promoText: 'BUY 1 GET 1 FREE — WEEKLY AD', status: 'PENDING' },
      { productId: products['TOY-001'].id, tagType: 'PROMO_YELLOW', oldPrice: 24.99, newPrice: 21.24, promoText: '15% OFF HOLIDAY PROMO', status: 'PENDING' },
      { productId: products['BAK-001'].id, tagType: 'CLEARANCE_RED', oldPrice: 4.5, newPrice: 2.25, promoText: '50% OFF — MANAGER FRESH CLEARANCE', status: 'PENDING' },
      { productId: products['GRO-004'].id, tagType: 'REGULAR_WHITE', oldPrice: 9.49, newPrice: 9.99, promoText: 'NEW REGULAR PRICE', status: 'PENDING' },
    ],
  });

  // 14. Gift Cards & Store Credit
  await prisma.giftCard.create({
    data: {
      cardNumber: 'GC-FM-1001',
      type: 'GIFT_CARD',
      initialBalance: 50.0,
      balance: 50.0,
      issuedToName: 'Gift Card — Austin Family',
      transactions: { create: { type: 'ISSUE', amount: 50.0, notes: 'Activated at REG-01' } },
    },
  });
  await prisma.giftCard.create({
    data: {
      cardNumber: 'GC-FM-1002',
      type: 'GIFT_CARD',
      initialBalance: 25.0,
      balance: 18.5,
      issuedToName: 'Rachel Green',
      transactions: {
        create: [
          { type: 'ISSUE', amount: 25.0, notes: 'Holiday Gift Card' },
          { type: 'REDEEM', amount: -6.5, referenceId: 'RCP-2026-0005', notes: 'Redeemed at POS' },
        ],
      },
    },
  });
  await prisma.giftCard.create({
    data: {
      cardNumber: 'SC-FM-2001',
      type: 'STORE_CREDIT',
      initialBalance: 14.99,
      balance: 14.99,
      issuedToName: 'Return Store Credit',
      transactions: { create: { type: 'ISSUE', amount: 14.99, notes: 'Issued for Apparel exchange' } },
    },
  });

  // 15. Repeat Customer Order for Rich "Buy It Again" Analytics (Rachel Green)
  await prisma.onlineOrder.create({
    data: {
      orderNumber: 'ORD-2026-0074',
      customerId: customer1.id,
      customerName: 'Rachel Green',
      customerPhone: '(512) 555-9012',
      customerEmail: 'rachel@example.com',
      fulfillmentType: 'CURBSIDE_PICKUP',
      status: 'DELIVERED',
      pickupSlot: 'Last Week',
      deliveryPin: '2910',
      subtotal: 29.45,
      taxTotal: 0,
      deliveryFee: 0,
      pointsEarned: 58,
      total: 29.45,
      createdAt: daysFromNow(-16),
      deliveredAt: daysFromNow(-16),
      items: {
        create: [
          { productId: products['DAI-001'].id, productName: products['DAI-001'].nameEn, aisle: 'Dairy Wall', requestedQty: 2, pickedQty: 2, unitPrice: 5.49, status: 'PICKED' },
          { productId: products['PRO-001'].id, productName: products['PRO-001'].nameEn, aisle: 'Produce Market', requestedQty: 2, pickedQty: 2, unitPrice: 2.99, status: 'PICKED' },
          { productId: products['GRO-004'].id, productName: products['GRO-004'].nameEn, aisle: 'Aisle 3', requestedQty: 1, pickedQty: 1, unitPrice: 9.99, status: 'PICKED' },
        ],
      },
    },
  });

  // 16. Time Clock Entries (Current Biweekly Period + Live Clocked-In Staff!)
  const staffForClock = [
    { user: manager, days: 9, hrs: 8.5 },
    { user: cashier1, days: 9, hrs: 8.0 },
    { user: cashier2, days: 8, hrs: 8.5 },
    { user: cashier3, days: 7, hrs: 7.5 },
    { user: picker, days: 8, hrs: 8.0 },
    { user: driver1, days: 9, hrs: 8.5 },
    { user: warehouse1, days: 9, hrs: 8.0 },
    { user: receiver1, days: 8, hrs: 8.0 },
  ];

  for (const s of staffForClock) {
    for (let d = 1; d <= s.days; d++) {
      const start = new Date(now.getTime() - d * 86400000);
      start.setHours(8, 0, 0, 0);
      const end = new Date(start.getTime() + s.hrs * 3600000);
      const reg = Math.min(8, s.hrs);
      const ot = Math.max(0, Number((s.hrs - 8).toFixed(2)));
      await prisma.timeEntry.create({
        data: {
          userId: s.user.id,
          clockIn: start,
          clockOut: end,
          regularHours: reg,
          overtimeHours: ot,
          status: 'CLOCKED_OUT',
        },
      });
    }
  }
  // Currently Clocked-In right now on shift!
  await prisma.timeEntry.createMany({
    data: [
      { userId: manager.id, clockIn: new Date(now.getTime() - 3.2 * 3600000), status: 'CLOCKED_IN' },
      { userId: cashier1.id, clockIn: new Date(now.getTime() - 2.5 * 3600000), status: 'CLOCKED_IN' },
      { userId: picker.id, clockIn: new Date(now.getTime() - 1.8 * 3600000), status: 'ON_BREAK', breakStart: new Date(now.getTime() - 0.25 * 3600000) },
      { userId: driver1.id, clockIn: new Date(now.getTime() - 4.0 * 3600000), status: 'CLOCKED_IN' },
    ],
  });

  // 17. Supplier Bills & Payments (Accounts Payable)
  await prisma.supplierBill.create({
    data: {
      billNumber: 'BILL-2026-0001',
      supplierId: sup2.id,
      poId: poReceived.id,
      amountTotal: 353.0,
      amountPaid: 150.0,
      balanceDue: 203.0,
      dueDate: daysFromNow(13),
      status: 'PARTIAL',
      notes: 'Linked to PO-2026-1039 (Deli provisions)',
      payments: {
        create: { amount: 150.0, method: 'ACH_TRANSFER', referenceNumber: 'ACH-88412', notes: 'Initial partial installment', paidAt: daysFromNow(-1) },
      },
    },
  });
  await prisma.supplierBill.create({
    data: {
      billNumber: 'BILL-2026-0002',
      supplierId: sup3.id,
      amountTotal: 485.5,
      amountPaid: 0,
      balanceDue: 485.5,
      dueDate: daysFromNow(-2),
      status: 'OVERDUE',
      notes: 'Weekly Fresh Produce delivery (Net 7)',
    },
  });
  await prisma.supplierBill.create({
    data: {
      billNumber: 'BILL-2026-0003',
      supplierId: sup1.id,
      amountTotal: 1240.0,
      amountPaid: 0,
      balanceDue: 1240.0,
      dueDate: daysFromNow(18),
      status: 'PENDING',
      notes: 'Monthly Dairy & Pantry restock invoice',
    },
  });
  await prisma.supplierBill.create({
    data: {
      billNumber: 'BILL-2026-0004',
      supplierId: sup4.id,
      amountTotal: 890.0,
      amountPaid: 890.0,
      balanceDue: 0,
      dueDate: daysFromNow(-5),
      status: 'PAID',
      notes: 'Holiday Toys & Apparel seasonal batch',
      payments: {
        create: { amount: 890.0, method: 'WIRE', referenceNumber: 'WIRE-90211', notes: 'Paid in full', paidAt: daysFromNow(-6) },
      },
    },
  });

  // 18. Store Operating Expenses (Gastos del Supermercado)
  await prisma.storeExpense.createMany({
    data: [
      { expenseNumber: 'EXP-2026-0001', category: 'RENT', vendorName: 'Oak Ridge Commercial Properties LLC', description: 'Monthly Supermarket Building Lease (12,000 sq ft)', amount: 4800.0, paymentMethod: 'ACH', status: 'PAID', recurring: true, recordedBy: admin.name, incurredAt: daysFromNow(-10) },
      { expenseNumber: 'EXP-2026-0002', category: 'UTILITIES', vendorName: 'Austin Energy & Water', description: 'Electricity (Walk-in Coolers, HVAC & Lighting)', amount: 1640.0, paymentMethod: 'ACH', status: 'PAID', recurring: true, recordedBy: admin.name, incurredAt: daysFromNow(-6) },
      { expenseNumber: 'EXP-2026-0003', category: 'REFRIGERATION_MAINT', vendorName: 'CoolTech Austin LLC', description: 'Dairy Cooler Condenser Cleaning & Refrigerant Check', amount: 280.0, paymentMethod: 'CARD', status: 'PAID', recurring: false, recordedBy: manager.name, incurredAt: daysFromNow(-5) },
      { expenseNumber: 'EXP-2026-0004', category: 'MARKETING', vendorName: 'Austin Local Digital & Print', description: 'Weekly Ad Flyers + Local Social Media Ads', amount: 420.0, paymentMethod: 'CARD', status: 'PAID', recurring: false, recordedBy: admin.name, incurredAt: daysFromNow(-4) },
      { expenseNumber: 'EXP-2026-0005', category: 'INSURANCE', vendorName: 'Texas Commercial Retail Insurance', description: 'General Liability, Inventory & Equipment Coverage', amount: 650.0, paymentMethod: 'ACH', status: 'PENDING', recurring: true, recordedBy: admin.name, incurredAt: daysFromNow(-1) },
      { expenseNumber: 'EXP-2026-0006', category: 'DELIVERY_FUEL', vendorName: 'Fleet Fuel & Thermal Supplies', description: 'Delivery Van Fuel & Cold-Chain Insulated Bags', amount: 215.4, paymentMethod: 'CARD', status: 'PAID', recurring: false, recordedBy: manager.name, incurredAt: daysFromNow(-2) },
      { expenseNumber: 'EXP-2026-0007', category: 'CLEANING', vendorName: 'EcoClean Food-Safe Supplies', description: 'Deli Sanitizer, Floor Cleaner & Paper Supplies', amount: 195.0, paymentMethod: 'CARD', status: 'PAID', recurring: false, recordedBy: manager.name, incurredAt: daysFromNow(-3) },
      { expenseNumber: 'EXP-2026-0008', category: 'SECURITY', vendorName: 'Lone Star CCTV & Alarm Systems', description: '24/7 Store Surveillance & POS Camera Sync', amount: 145.0, paymentMethod: 'ACH', status: 'PAID', recurring: true, recordedBy: admin.name, incurredAt: daysFromNow(-8) },
    ],
  });

  // 19. Sample Sent Email Summary for Registered Customer (Rachel Green)
  await prisma.emailLog.create({
    data: {
      toEmail: customer1.email,
      recipientName: customer1.name,
      subject: 'FreshMarket USA — Order Summary ORD-2026-0101 ($31.95)',
      type: 'ORDER_CONFIRMATION',
      referenceId: 'ORD-2026-0101',
      htmlBody: `<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#0f172a">
        <h2 style="color:#059669;margin-bottom:4px">FreshMarket USA — Order Confirmed</h2>
        <p style="font-size:13px;color:#475569">Hi Rachel Green, thank you for shopping with us! Here is your order summary:</p>
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px;font-size:13px">
          <strong>Order #:</strong> ORD-2026-0101<br/>
          <strong>Fulfillment:</strong> CURBSIDE_PICKUP (Spot #3)<br/>
          <strong>Payment:</strong> APPLE_PAY (AUTH-AP9921)<br/>
          <strong>Pickup PIN:</strong> 7319
        </div>
        <ul style="font-size:13px;padding-left:18px;margin-top:12px">
          <li>2× Hass Avocados — $5.98</li>
          <li>2× Barilla Spaghetti — $3.98</li>
          <li>1× Organic Whole Milk 1 Gal — $5.49</li>
          <li>1× Organic Cotton Tee (M/Navy) — $14.99</li>
        </ul>
        <p style="font-size:14px"><strong>Total Paid: $31.95</strong> • <span style="color:#059669">+64 Rewards Points Earned!</span></p>
      </div>`,
      status: 'SENT',
    },
  });

  // 20. Sample Vendor RMAs (Supplier Returns & Replacements for Defective / Expired Goods)
  await prisma.supplierReturn.createMany({
    data: [
      {
        rmaNumber: 'RMA-2026-0001',
        supplierId: sup1.id,
        productId: products['DAI-002'].id,
        lotNumber: 'LOT-YOG-2612X',
        quantity: 4,
        unitCost: 2.9,
        totalValue: 11.6,
        reason: 'EXPIRED',
        resolutionType: 'CREDIT_MEMO',
        status: 'PENDING_CS_AUTH',
        notes: 'Expired lot pulled from cooler — requesting supplier credit memo under freshness guarantee',
      },
      {
        rmaNumber: 'RMA-2026-0002',
        supplierId: sup4.id,
        productId: products['TOY-001'].id,
        quantity: 2,
        unitCost: 14.5,
        totalValue: 29.0,
        reason: 'DEFECTIVE',
        resolutionType: 'PRODUCT_REPLACEMENT',
        status: 'APPROVED',
        authorizedBy: `${csLead.name} (CUSTOMER_SERVICE)`,
        notes: 'Damaged factory seal / missing pieces reported by customer — vendor sending 2 fresh replacement units',
      },
    ],
  });

  // 21. Internal Production Recipes (Bakery & Deli / Hot Food) + Sample Batch
  const recCroissants = await prisma.productionRecipe.create({
    data: {
      code: 'REC-BAK-01',
      nameEn: 'All-Butter Croissants 6ct (Oven Batch)',
      nameEs: 'Horneado de Croissants de Mantequilla 6 pzas',
      departmentCode: 'BAKERY',
      outputProductId: products['BAK-002'].id,
      yieldQty: 12,
      ingredientCostPerBatch: 22.8,
      laborCostPerBatch: 8.4,
      shelfLifeDays: 3,
      ingredientsJson: JSON.stringify([
        { name: 'French Pastry Flour', qty: 8, unit: 'lb', cost: 7.2 },
        { name: 'Unsalted Cultured Butter', qty: 4.5, unit: 'lb', cost: 11.4 },
        { name: 'Eggs, Yeast & Milk Wash', qty: 1, unit: 'lot', cost: 2.4 },
        { name: 'Clear Clamshell Boxes (12ct)', qty: 12, unit: 'pcs', cost: 1.8 },
      ]),
    },
  });
  const recSourdough = await prisma.productionRecipe.create({
    data: {
      code: 'REC-BAK-02',
      nameEn: 'Artisan Country Sourdough Loaf (15 Loaves)',
      nameEs: 'Horneado Pan Artesanal Masa Madre (15 pzas)',
      departmentCode: 'BAKERY',
      outputProductId: products['BAK-001'].id,
      yieldQty: 15,
      ingredientCostPerBatch: 19.5,
      laborCostPerBatch: 9.0,
      shelfLifeDays: 4,
      ingredientsJson: JSON.stringify([
        { name: 'Organic Bread Flour', qty: 14, unit: 'lb', cost: 13.5 },
        { name: 'House Levain Starter & Sea Salt', qty: 1, unit: 'lot', cost: 3.0 },
        { name: 'Kraft Bakery Bags', qty: 15, unit: 'pcs', cost: 3.0 },
      ]),
    },
  });
  await prisma.productionRecipe.createMany({
    data: [
      {
        code: 'REC-DEL-01',
        nameEn: 'Hot Rotisserie Chicken Roast (12 Chickens)',
        nameEs: 'Rostizado de Pollo Caliente Deli (12 pzas)',
        departmentCode: 'DELI',
        outputProductId: products['DEL-004'].id,
        yieldQty: 12,
        ingredientCostPerBatch: 44.4,
        laborCostPerBatch: 9.6,
        shelfLifeDays: 1,
        ingredientsJson: JSON.stringify([
          { name: 'Whole Fresh Chickens (3.2 lb avg)', qty: 12, unit: 'pcs', cost: 36.0 },
          { name: 'Herb & Citrus Brine Seasoning', qty: 1, unit: 'lot', cost: 3.6 },
          { name: 'Hot Dome Rotisserie Containers', qty: 12, unit: 'pcs', cost: 4.8 },
        ]),
      },
      {
        code: 'REC-DEL-02',
        nameEn: 'Fresh-Sliced Deli Turkey Grab & Go (10 lb)',
        nameEs: 'Rebanado y Empaque Pechuga de Pavo Deli (10 lb)',
        departmentCode: 'DELI',
        outputProductId: products['DEL-001'].id,
        yieldQty: 10,
        ingredientCostPerBatch: 64.0,
        laborCostPerBatch: 10.0,
        shelfLifeDays: 5,
        ingredientsJson: JSON.stringify([
          { name: "Boar's Head Whole Turkey Breast Loaf", qty: 10.6, unit: 'lb', cost: 61.5 },
          { name: 'Deli Parchment & Zip Pouches', qty: 20, unit: 'pcs', cost: 2.5 },
        ]),
      },
    ],
  });

  await prisma.productionBatch.create({
    data: {
      batchNumber: 'PRD-2026-0001',
      recipeId: recSourdough.id,
      batchesMultiplier: 1,
      plannedQty: 15,
      actualGoodQty: 14,
      wasteQty: 1,
      totalBatchCost: 28.5,
      unitCostActual: 2.04,
      lotNumber: 'LOT-PRD-0001',
      expiresAt: daysFromNow(4),
      producedBy: `${manager.name} (Bakery Lead)`,
      status: 'COMPLETED',
    },
  });

  // 22. Sample Reconciled Cycle Count Session
  await prisma.cycleCountSession.create({
    data: {
      countNumber: 'CC-2026-0001',
      departmentCode: 'DAIRY',
      aisleScope: 'Dairy & Eggs (Back Wall Coolers)',
      status: 'RECONCILED',
      countedBy: `${warehouse1.name} (WAREHOUSE)`,
      totalItems: 2,
      varianceUnits: -1,
      varianceValueUsd: -3.4,
      createdAt: daysFromNow(-2),
      reconciledAt: daysFromNow(-2),
      lines: {
        create: [
          { productId: products['DAI-001'].id, expectedFloor: 29, expectedBack: 48, countedFloor: 28, countedBack: 48, varianceQty: -1, varianceCostUsd: -3.4, notes: '1 gallon damaged cap' },
          { productId: products['DAI-004'].id, expectedFloor: 22, expectedBack: 30, countedFloor: 22, countedBack: 30, varianceQty: 0, varianceCostUsd: 0, notes: 'Exact match' },
        ],
      },
    },
  });

  console.log({ recCroissants: recCroissants.code });
  console.log('✅ Seed completed! Users, 8 Terminals (3 POS, 2 SCO, 3 Kiosks), 9 Departments, 26 Products, Stands, Assets, POs & Online Orders ready.');
  console.log({ admin: admin.email, manager: manager.email, cashiers: [cashier1.name, cashier2.name, cashier3.name], drivers: [driver1.name, driver2.name] });
}

main()
  .catch((e) => {
    console.error('❌ Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
