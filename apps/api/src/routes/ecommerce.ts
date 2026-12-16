import { Router } from 'express';
import { calculateLineTotals, round2 } from '@supermercado/shared';
import { prisma } from '../prisma.js';
import { emitRealtime } from '../realtime.js';
import type { AuthedRequest } from '../auth.js';
import { sendOrderEmailSummary } from '../email.js';
import { orderQueue } from '../order-queue.js';

export const ecommerceRouter = Router();

ecommerceRouter.get('/orders/queue/status', (_req, res) => {
  res.json(orderQueue.getStatus());
});

function computeTier(points: number): string {
  if (points >= 1000) return 'GOLD';
  if (points >= 300) return 'SILVER';
  return 'BRONZE';
}

// Registered Customer Profile, Loyalty Wallet & Order History
ecommerceRouter.get('/customer/me', async (req: AuthedRequest, res) => {
  if (!req.authUser) return res.status(401).json({ error: 'Authentication required' });

  const user = await prisma.user.findUnique({
    where: { id: req.authUser.userId },
    include: {
      loyaltyTransactions: { orderBy: { createdAt: 'desc' }, take: 30 },
    },
  });
  if (!user) return res.status(404).json({ error: 'User not found' });

  const orders = await prisma.onlineOrder.findMany({
    where: {
      OR: [{ customerId: user.id }, { customerEmail: user.email }],
    },
    include: {
      items: { include: { product: { include: { department: true } } } },
      driver: true,
    },
    orderBy: { createdAt: 'desc' },
  });

  // Compute Customer's Most-Bought Products ("Buy It Again" / Compra de Nuevo)
  const freqMap = new Map<
    string,
    { product: any; timesBought: number; totalQty: number; lastBoughtAt: string }
  >();
  for (const ord of orders) {
    for (const it of ord.items) {
      if (!it.product) continue;
      const existing = freqMap.get(it.productId);
      if (existing) {
        existing.timesBought += 1;
        existing.totalQty = round2(existing.totalQty + it.requestedQty);
      } else {
        freqMap.set(it.productId, {
          product: it.product,
          timesBought: 1,
          totalQty: it.requestedQty,
          lastBoughtAt: ord.createdAt.toISOString(),
        });
      }
    }
  }
  const frequentProducts = Array.from(freqMap.values())
    .sort((a, b) => b.timesBought - a.timesBought || b.totalQty - a.totalQty)
    .slice(0, 8);

  const [clippedCoupons, emails, inStoreSales] = await Promise.all([
    prisma.clippedCoupon.findMany({
      where: { userId: user.id, used: false },
      include: { coupon: true },
    }),
    prisma.emailLog.findMany({
      where: { toEmail: user.email },
      orderBy: { sentAt: 'desc' },
      take: 25,
    }),
    prisma.sale.findMany({
      where: { customerEmail: user.email },
      include: { terminal: true, items: true, payments: true },
      orderBy: { createdAt: 'desc' },
      take: 20,
    }),
  ]);

  const { passwordHash: _ph, ...safeUser } = user;
  res.json({
    user: safeUser,
    wallet: {
      points: user.loyaltyPoints,
      usdBalance: round2(user.loyaltyPoints / 100),
      tier: user.loyaltyTier,
      nextTier: user.loyaltyTier === 'BRONZE' ? 'SILVER' : user.loyaltyTier === 'SILVER' ? 'GOLD' : 'MAX',
      pointsToNextTier:
        user.loyaltyTier === 'BRONZE'
          ? Math.max(0, 300 - user.loyaltyPoints)
          : user.loyaltyTier === 'SILVER'
            ? Math.max(0, 1000 - user.loyaltyPoints)
            : 0,
      earnRate: '2 pts per $1 spent (100 pts = $1.00)',
    },
    transactions: user.loyaltyTransactions,
    orders,
    inStoreSales,
    emails,
    frequentProducts,
    clippedCoupons: clippedCoupons.map((c) => c.coupon),
  });
});

ecommerceRouter.get('/orders', async (_req, res) => {
  const orders = await prisma.onlineOrder.findMany({
    include: {
      picker: true,
      driver: true,
      items: { include: { product: true }, orderBy: { aisle: 'asc' } },
    },
    orderBy: { createdAt: 'desc' },
  });
  res.json(orders);
});

// Create Online Order via FIFO Queue + PostgreSQL Row-Level Lock (FOR UPDATE) -> Zero Overselling!
ecommerceRouter.post('/orders', async (req: AuthedRequest, res) => {
  const {
    customerName,
    customerPhone,
    customerEmail,
    fulfillmentType,
    pickupSlot,
    deliveryAddress,
    substitutionPref,
    redeemPoints = 0,
    couponCode,
    giftCardNumber,
    paymentMethod = 'APPLE_PAY',
    paymentRef,
    installmentMonths = 1,
    items,
  } = req.body;

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Order items are required' });
  }

  try {
    const result = await orderQueue.enqueue(`Order by ${customerName || 'Shopper'} (${items.length} items)`, async () => {
      return prisma.$transaction(async (tx) => {
        const productIds = Array.from(new Set(items.map((i: any) => String(i.productId)))).sort();

        // Pessimistic row-level lock in PostgreSQL (FOR UPDATE) prevents simultaneous overselling!
        const lockedRows = await tx.$queryRawUnsafe<
          Array<{ id: string; stockFloor: number; onlineSafetyStock: number; nameEn: string }>
        >(
          `SELECT "id", "stockFloor", "onlineSafetyStock", "nameEn" FROM "Product" WHERE "id" = ANY($1::text[]) ORDER BY "id" FOR UPDATE`,
          productIds,
        );
        const lockedMap = new Map(lockedRows.map((r) => [r.id, r]));

        const dbProducts = await tx.product.findMany({
          where: { id: { in: productIds } },
          include: { department: true },
        });
        const map = new Map(dbProducts.map((p) => [p.id, p]));

        // Aggregate requested qty per productId to catch duplicate lines
        const requestedTotals = new Map<string, number>();
        for (const item of items) {
          const pid = String(item.productId);
          requestedTotals.set(pid, round2((requestedTotals.get(pid) || 0) + Number(item.quantity)));
        }

        // Validate real available stock under row lock!
        const shortages: Array<{ productId: string; name: string; requested: number; available: number }> = [];
        for (const [pid, reqQty] of requestedTotals.entries()) {
          const locked = lockedMap.get(pid);
          if (!locked) {
            shortages.push({ productId: pid, name: pid, requested: reqQty, available: 0 });
            continue;
          }
          const available = Math.max(0, round2(locked.stockFloor - locked.onlineSafetyStock));
          if (reqQty > available) {
            shortages.push({
              productId: pid,
              name: locked.nameEn,
              requested: reqQty,
              available,
            });
          }
        }

        if (shortages.length > 0) {
          const err: any = new Error(
            `Insufficient stock (reserved by concurrent order): ${shortages
              .map((s) => `${s.name} (requested ${s.requested}, available ${s.available})`)
              .join('; ')}`,
          );
          err.code = 'OUT_OF_STOCK';
          err.shortages = shortages;
          throw err;
        }

        let subtotal = 0;
        let taxTotal = 0;
        const orderItems: any[] = [];

        for (const item of items) {
          const product = map.get(item.productId);
          if (!product) continue;
          const qty = Number(item.quantity);
          const calc = calculateLineTotals({
            quantity: qty,
            unitPrice: product.price,
            taxable: product.taxable,
            taxRate: product.taxRateOverride ?? product.department.taxRate ?? 0,
            snapEligible: product.snapEligible,
            promoType: product.promoType,
            promoValue: product.promoValue,
          });
          subtotal = round2(subtotal + calc.net);
          taxTotal = round2(taxTotal + calc.tax);
          orderItems.push({
            productId: product.id,
            productName: product.nameEn,
            aisle: product.aisle,
            requestedQty: qty,
            unitPrice: product.price,
          });
        }

        const deliveryFee = fulfillmentType === 'DELIVERY' ? 4.99 : 0;
        const grossTotal = round2(subtotal + taxTotal + deliveryFee);

        let linkedCustomer: any = null;
        if (req.authUser) {
          linkedCustomer = await tx.user.findUnique({ where: { id: req.authUser.userId } });
        } else if (customerEmail) {
          linkedCustomer = await tx.user.findUnique({ where: { email: String(customerEmail).toLowerCase() } });
        }

        let couponDiscount = 0;
        if (couponCode) {
          const cpn = await tx.digitalCoupon.findUnique({ where: { code: String(couponCode).trim().toUpperCase() } });
          if (cpn && cpn.active && subtotal >= cpn.minPurchaseUsd) {
            couponDiscount =
              cpn.discountType === 'PERCENT_OFF'
                ? round2(subtotal * (cpn.discountValue / 100))
                : Math.min(subtotal, cpn.discountValue);
            if (linkedCustomer) {
              await tx.clippedCoupon.updateMany({
                where: { userId: linkedCustomer.id, couponId: cpn.id },
                data: { used: true },
              });
            }
          }
        }

        let pointsRedeemed = 0;
        let loyaltyDiscount = 0;
        const afterCoupon = Math.max(0, round2(grossTotal - couponDiscount));
        if (linkedCustomer && Number(redeemPoints) > 0) {
          const maxPtsByTotal = Math.floor(afterCoupon * 100);
          pointsRedeemed = Math.min(linkedCustomer.loyaltyPoints, Math.floor(Number(redeemPoints)), maxPtsByTotal);
          loyaltyDiscount = round2(pointsRedeemed / 100);
        }

        let giftCardApplied = 0;
        const afterLoyalty = Math.max(0, round2(afterCoupon - loyaltyDiscount));
        if (giftCardNumber && afterLoyalty > 0) {
          const gc = await tx.giftCard.findUnique({ where: { cardNumber: String(giftCardNumber).trim().toUpperCase() } });
          if (gc && gc.status === 'ACTIVE' && gc.balance > 0) {
            giftCardApplied = Math.min(gc.balance, afterLoyalty);
            const nextBal = round2(gc.balance - giftCardApplied);
            await tx.giftCard.update({
              where: { id: gc.id },
              data: {
                balance: nextBal,
                status: nextBal <= 0.005 ? 'DEPLETED' : 'ACTIVE',
                transactions: { create: { type: 'REDEEM', amount: -giftCardApplied, notes: 'Redeemed on Online Order' } },
              },
            });
          }
        }

        const total = Math.max(0, round2(afterLoyalty - giftCardApplied));
        const pointsEarned = linkedCustomer ? Math.max(1, Math.round(total * 2)) : 0;

        const count = await tx.onlineOrder.count();
        const orderNumber = `ORD-2026-${String(101 + count).padStart(4, '0')}`;
        const deliveryPin = String(1000 + Math.floor(Math.random() * 8999));

        // Atomically RESERVE & DEDUCT stockFloor inside the locked transaction!
        for (const [pid, reqQty] of requestedTotals.entries()) {
          const prod = map.get(pid);
          await tx.product.update({
            where: { id: pid },
            data: { stockFloor: { decrement: reqQty } },
          });
          await tx.stockMovement.create({
            data: {
              productId: pid,
              type: 'ONLINE_FULFILLMENT',
              quantity: -reqQty,
              location: 'FLOOR',
              unitCost: prod?.cost ?? 0,
              referenceId: orderNumber,
              notes: `Stock atomically reserved in FIFO queue for ${orderNumber}`,
            },
          });
        }

        const order = await tx.onlineOrder.create({
          data: {
            orderNumber,
            customerId: linkedCustomer?.id || null,
            customerName: customerName || linkedCustomer?.name || 'Online Shopper',
            customerPhone: customerPhone || linkedCustomer?.phone || '(512) 555-0144',
            customerEmail: customerEmail || linkedCustomer?.email || 'shopper@example.com',
            fulfillmentType: fulfillmentType || 'CURBSIDE_PICKUP',
            status: 'NEW',
            pickupSlot: fulfillmentType === 'CURBSIDE_PICKUP' ? pickupSlot || 'Next Available (1 hr)' : null,
            deliveryAddress: fulfillmentType === 'DELIVERY' ? deliveryAddress || '1800 S Congress Ave, Austin, TX 78704' : null,
            deliveryLat: fulfillmentType === 'DELIVERY' ? 30.2455 + (Math.random() - 0.5) * 0.02 : null,
            deliveryLng: fulfillmentType === 'DELIVERY' ? -97.7521 + (Math.random() - 0.5) * 0.02 : null,
            deliveryPin,
            substitutionPref: substitutionPref || 'ALLOW_SIMILAR',
            subtotal,
            taxTotal,
            deliveryFee,
            loyaltyDiscount,
            pointsRedeemed,
            pointsEarned,
            total,
            paymentMethod,
            paymentRef: paymentRef || `${paymentMethod.slice(0, 2).toUpperCase()}-${Math.floor(100000 + Math.random() * 899999)}`,
            installmentMonths: Number(installmentMonths || 1),
            monthlyInstallment: Number(installmentMonths || 1) > 1 ? round2(total / Number(installmentMonths)) : null,
            items: { create: orderItems },
          },
          include: {
            picker: true,
            driver: true,
            items: { include: { product: true }, orderBy: { aisle: 'asc' } },
          },
        });

        if (linkedCustomer) {
          const newBalance = Math.max(0, linkedCustomer.loyaltyPoints - pointsRedeemed + pointsEarned);
          await tx.user.update({
            where: { id: linkedCustomer.id },
            data: {
              loyaltyPoints: newBalance,
              loyaltyTier: computeTier(newBalance),
            },
          });
          if (pointsRedeemed > 0) {
            await tx.loyaltyTransaction.create({
              data: {
                userId: linkedCustomer.id,
                type: 'REDEEM',
                points: -pointsRedeemed,
                usdValue: -loyaltyDiscount,
                description: `Redeemed on Order ${order.orderNumber}`,
                referenceId: order.orderNumber,
              },
            });
          }
          if (pointsEarned > 0) {
            await tx.loyaltyTransaction.create({
              data: {
                userId: linkedCustomer.id,
                type: 'EARN',
                points: pointsEarned,
                usdValue: round2(pointsEarned / 100),
                description: `Earned 2x pts/$1 on Order ${order.orderNumber}`,
                referenceId: order.orderNumber,
              },
            });
          }
        }

        return order;
      });
    });

    const emailLog = await sendOrderEmailSummary(result, 'ORDER_CONFIRMATION');
    emitRealtime('order:created', result);
    res.status(201).json({ ...result, emailSentTo: emailLog?.toEmail || null });
  } catch (err: any) {
    if (err?.code === 'OUT_OF_STOCK') {
      return res.status(409).json({
        error: err.message,
        shortages: err.shortages,
      });
    }
    throw err;
  }
});

ecommerceRouter.post('/orders/:id/resend-email', async (req, res) => {
  const order = await prisma.onlineOrder.findUnique({
    where: { id: req.params.id },
    include: { items: true },
  });
  if (!order) return res.status(404).json({ error: 'Order not found' });
  const log = await sendOrderEmailSummary(order, order.status === 'DELIVERED' ? 'ORDER_DELIVERED' : 'ORDER_CONFIRMATION');
  res.json({ sent: true, emailLog: log });
});

// Picker claims order
ecommerceRouter.post('/orders/:id/claim-pick', async (req, res) => {
  const picker = req.body.pickerId
    ? await prisma.user.findUnique({ where: { id: req.body.pickerId } })
    : await prisma.user.findFirst({ where: { role: 'PICKER' } });

  const order = await prisma.onlineOrder.update({
    where: { id: req.params.id },
    data: { status: 'PICKING', pickerId: picker?.id || null },
    include: { picker: true, driver: true, items: { include: { product: true }, orderBy: { aisle: 'asc' } } },
  });
  emitRealtime('order:updated', order);
  res.json(order);
});

// Picker updates an item (PICKED, SUBSTITUTED, OUT_OF_STOCK)
ecommerceRouter.patch('/orders/:orderId/items/:itemId', async (req, res) => {
  const { status, pickedQty, substitutedWith } = req.body;
  const item = await prisma.onlineOrderItem.update({
    where: { id: req.params.itemId },
    data: {
      status,
      pickedQty: pickedQty != null ? Number(pickedQty) : undefined,
      substitutedWith: substitutedWith || null,
    },
  });

  // Check if all items are resolved -> move order to READY_FOR_PICKUP (or ready for driver)
  const order = await prisma.onlineOrder.findUnique({
    where: { id: req.params.orderId },
    include: { items: true },
  });

  if (order && order.items.every((i) => i.status !== 'PENDING')) {
    // Stock was already atomically reserved when order entered FIFO queue!
    // If any item was marked OUT_OF_STOCK or picked short, release unused reserved qty back to stockFloor.
    for (const oi of order.items) {
      const unpicked = round2(oi.requestedQty - oi.pickedQty);
      if (unpicked > 0) {
        await prisma.product.update({
          where: { id: oi.productId },
          data: { stockFloor: { increment: unpicked } },
        });
        await prisma.stockMovement.create({
          data: {
            productId: oi.productId,
            type: 'ADJUSTMENT',
            quantity: unpicked,
            location: 'FLOOR',
            referenceId: order.orderNumber,
            notes: `Released unpicked reserved qty (${oi.status})`,
          },
        });
      }
    }

    const updated = await prisma.onlineOrder.update({
      where: { id: order.id },
      data: { status: 'READY_FOR_PICKUP' },
      include: { picker: true, driver: true, items: { include: { product: true }, orderBy: { aisle: 'asc' } } },
    });
    emitRealtime('order:updated', updated);
    return res.json(updated);
  }

  const refreshed = await prisma.onlineOrder.findUnique({
    where: { id: req.params.orderId },
    include: { picker: true, driver: true, items: { include: { product: true }, orderBy: { aisle: 'asc' } } },
  });
  emitRealtime('order:updated', refreshed);
  res.json(refreshed);
});

// Customer Curbside "I'm Here!" Check-in with parking spot number
ecommerceRouter.post('/orders/:id/curbside-arrive', async (req, res) => {
  const parkingSpot = req.body.parkingSpot || 'Spot #2';
  const order = await prisma.onlineOrder.update({
    where: { id: req.params.id },
    data: { status: 'CUSTOMER_ARRIVED', parkingSpot },
    include: { picker: true, driver: true, items: { include: { product: true } } },
  });
  emitRealtime('order:updated', order);
  emitRealtime('curbside:arrived', { orderNumber: order.orderNumber, customerName: order.customerName, parkingSpot });
  res.json(order);
});

// Driver dispatches delivery order
ecommerceRouter.post('/orders/:id/dispatch', async (req, res) => {
  const driver = req.body.driverId
    ? await prisma.user.findUnique({ where: { id: req.body.driverId } })
    : await prisma.user.findFirst({ where: { role: 'DRIVER' } });

  const order = await prisma.onlineOrder.update({
    where: { id: req.params.id },
    data: {
      status: 'OUT_FOR_DELIVERY',
      driverId: driver?.id || null,
      driverLat: 30.2615, // Store location in Austin, TX
      driverLng: -97.7555,
    },
    include: { picker: true, driver: true, items: { include: { product: true } } },
  });
  emitRealtime('order:updated', order);
  res.json(order);
});

// Driver live GPS ping (moves driver smoothly toward customer in demo)
ecommerceRouter.post('/orders/:id/driver-location', async (req, res) => {
  const { lat, lng, stepTowardCustomer } = req.body;
  const current = await prisma.onlineOrder.findUnique({ where: { id: req.params.id } });
  if (!current) return res.status(404).json({ error: 'Order not found' });

  let nextLat = lat != null ? Number(lat) : current.driverLat ?? 30.2615;
  let nextLng = lng != null ? Number(lng) : current.driverLng ?? -97.7555;

  if (stepTowardCustomer && current.deliveryLat != null && current.deliveryLng != null) {
    nextLat = Number((nextLat + (current.deliveryLat - nextLat) * 0.4).toFixed(5));
    nextLng = Number((nextLng + (current.deliveryLng - nextLng) * 0.4).toFixed(5));
  }

  const updated = await prisma.onlineOrder.update({
    where: { id: current.id },
    data: { driverLat: nextLat, driverLng: nextLng },
    include: { picker: true, driver: true, items: { include: { product: true } } },
  });

  emitRealtime('driver:location', {
    orderId: updated.id,
    orderNumber: updated.orderNumber,
    driverLat: nextLat,
    driverLng: nextLng,
  });
  res.json(updated);
});

// Complete Delivery or Curbside Handoff (validates 4-digit PIN for Delivery)
ecommerceRouter.post('/orders/:id/deliver', async (req, res) => {
  const { pin, deliveryPhotoNote } = req.body;
  const current = await prisma.onlineOrder.findUnique({ where: { id: req.params.id } });
  if (!current) return res.status(404).json({ error: 'Order not found' });

  if (current.fulfillmentType === 'DELIVERY' && pin && pin !== current.deliveryPin) {
    return res.status(400).json({ error: `Invalid delivery PIN. Expected ${current.deliveryPin}` });
  }

  const updated = await prisma.onlineOrder.update({
    where: { id: current.id },
    data: {
      status: 'DELIVERED',
      deliveredAt: new Date(),
      deliveryPhotoNote: deliveryPhotoNote || 'Handed directly to customer — Cold chain verified',
      driverLat: current.deliveryLat ?? current.driverLat,
      driverLng: current.deliveryLng ?? current.driverLng,
    },
    include: { picker: true, driver: true, items: { include: { product: true } } },
  });

  await sendOrderEmailSummary(updated, 'ORDER_DELIVERED');
  emitRealtime('order:updated', updated);
  res.json(updated);
});
