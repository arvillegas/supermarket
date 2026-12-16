import { Router } from 'express';
import { round2 } from '@supermercado/shared';
import { prisma } from '../prisma.js';
import { emitRealtime } from '../realtime.js';
import type { AuthedRequest } from '../auth.js';

export const retailPlusRouter = Router();

// ==================== OFFERS, WEEKLY AD & DIGITAL COUPONS ====================
retailPlusRouter.get('/offers', async (req: AuthedRequest, res) => {
  const [campaigns, coupons, clipped] = await Promise.all([
    prisma.offerCampaign.findMany({
      include: { product: true, department: true },
      orderBy: [{ active: 'desc' }, { createdAt: 'desc' }],
    }),
    prisma.digitalCoupon.findMany({
      orderBy: [{ active: 'desc' }, { createdAt: 'desc' }],
    }),
    req.authUser
      ? prisma.clippedCoupon.findMany({ where: { userId: req.authUser.userId } })
      : Promise.resolve([]),
  ]);

  const clippedMap = new Map(clipped.map((c) => [c.couponId, c]));
  res.json({
    campaigns,
    coupons: coupons.map((c) => ({
      ...c,
      isClipped: clippedMap.has(c.id),
      isUsed: clippedMap.get(c.id)?.used || false,
    })),
  });
});

retailPlusRouter.post('/offers', async (req, res) => {
  const b = req.body;
  const campaign = await prisma.offerCampaign.create({
    data: {
      titleEn: b.titleEn,
      titleEs: b.titleEs || b.titleEn,
      badgeText: b.badgeText || 'WEEKLY AD',
      scope: b.scope || 'PRODUCT',
      productId: b.scope === 'PRODUCT' ? b.productId || null : null,
      departmentId: b.scope === 'DEPARTMENT' ? b.departmentId || null : null,
      promoType: b.promoType || 'PERCENT_OFF',
      promoValue: b.promoValue ? Number(b.promoValue) : null,
      membersOnly: Boolean(b.membersOnly),
      featuredWeeklyAd: b.featuredWeeklyAd !== false,
      startsAt: new Date(b.startsAt || Date.now()),
      endsAt: new Date(b.endsAt || Date.now() + 7 * 86400000),
      active: true,
    },
    include: { product: true, department: true },
  });

  // Apply promo to affected product(s) and auto-queue Yellow Promo Shelf Tags!
  const targetProducts =
    campaign.scope === 'PRODUCT' && campaign.productId
      ? await prisma.product.findMany({ where: { id: campaign.productId } })
      : campaign.scope === 'DEPARTMENT' && campaign.departmentId
        ? await prisma.product.findMany({ where: { departmentId: campaign.departmentId, active: true }, take: 8 })
        : [];

  for (const p of targetProducts) {
    const newPrice =
      campaign.promoType === 'PERCENT_OFF' && campaign.promoValue
        ? round2(p.price * (1 - campaign.promoValue / 100))
        : p.price;

    await prisma.product.update({
      where: { id: p.id },
      data: {
        promoType: campaign.promoType,
        promoValue: campaign.promoValue,
        promoLabelEn: campaign.titleEn,
        promoLabelEs: campaign.titleEs,
      },
    });

    await prisma.shelfTagJob.create({
      data: {
        productId: p.id,
        tagType: 'PROMO_YELLOW',
        oldPrice: p.price,
        newPrice,
        promoText: `${campaign.badgeText}: ${campaign.titleEn}`.slice(0, 48),
        status: 'PENDING',
      },
    });
  }

  emitRealtime('catalog:updated', { campaignId: campaign.id });
  res.status(201).json(campaign);
});

retailPlusRouter.patch('/offers/:id/toggle', async (req, res) => {
  const existing = await prisma.offerCampaign.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: 'Campaign not found' });
  const updated = await prisma.offerCampaign.update({
    where: { id: existing.id },
    data: { active: !existing.active },
    include: { product: true, department: true },
  });
  res.json(updated);
});

retailPlusRouter.post('/coupons', async (req, res) => {
  const b = req.body;
  const coupon = await prisma.digitalCoupon.create({
    data: {
      code: String(b.code).trim().toUpperCase(),
      titleEn: b.titleEn,
      titleEs: b.titleEs || b.titleEn,
      discountType: b.discountType || 'FIXED_USD',
      discountValue: Number(b.discountValue || 5),
      minPurchaseUsd: Number(b.minPurchaseUsd || 20),
      membersOnly: b.membersOnly !== false,
      expiresAt: new Date(b.expiresAt || Date.now() + 14 * 86400000),
      active: true,
    },
  });
  res.status(201).json(coupon);
});

retailPlusRouter.post('/coupons/:id/clip', async (req: AuthedRequest, res) => {
  if (!req.authUser) return res.status(401).json({ error: 'Sign in to clip digital coupons' });
  const couponId = String(req.params.id);
  const clipped = await prisma.clippedCoupon.upsert({
    where: { userId_couponId: { userId: req.authUser.userId, couponId } },
    update: {},
    create: { userId: req.authUser.userId, couponId },
    include: { coupon: true },
  });
  res.status(201).json(clipped);
});

retailPlusRouter.post('/coupons/validate', async (req, res) => {
  const code = String(req.body.code || '').trim().toUpperCase();
  const subtotal = Number(req.body.subtotal || 0);
  const coupon = await prisma.digitalCoupon.findUnique({ where: { code } });
  if (!coupon || !coupon.active || new Date(coupon.expiresAt).getTime() < Date.now()) {
    return res.status(404).json({ error: 'Invalid or expired coupon code' });
  }
  if (subtotal < coupon.minPurchaseUsd) {
    return res.status(400).json({ error: `Minimum purchase of $${coupon.minPurchaseUsd.toFixed(2)} required` });
  }
  const discountUsd =
    coupon.discountType === 'PERCENT_OFF'
      ? round2(subtotal * (coupon.discountValue / 100))
      : Math.min(subtotal, coupon.discountValue);
  res.json({ coupon, discountUsd });
});

// ==================== SHELF TAGS PRINT QUEUE ====================
retailPlusRouter.get('/shelf-tags', async (_req, res) => {
  const tags = await prisma.shelfTagJob.findMany({
    include: { product: { include: { department: true } } },
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    take: 60,
  });
  res.json({
    pendingCount: tags.filter((t) => t.status === 'PENDING').length,
    tags,
  });
});

retailPlusRouter.post('/shelf-tags', async (req, res) => {
  const { productId, tagType = 'REGULAR_WHITE', promoText } = req.body;
  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product) return res.status(404).json({ error: 'Product not found' });

  const tag = await prisma.shelfTagJob.create({
    data: {
      productId,
      tagType,
      oldPrice: product.price,
      newPrice: product.price,
      promoText: promoText || (tagType === 'REGULAR_WHITE' ? 'REGULAR SHELF PRICE' : product.promoLabelEn || 'SPECIAL OFFER'),
      status: 'PENDING',
    },
    include: { product: { include: { department: true } } },
  });
  res.status(201).json(tag);
});

retailPlusRouter.post('/shelf-tags/print-all', async (_req, res) => {
  const result = await prisma.shelfTagJob.updateMany({
    where: { status: 'PENDING' },
    data: { status: 'PRINTED', printedAt: new Date() },
  });
  res.json({ printedCount: result.count });
});

// ==================== GIFT CARDS & STORE CREDIT ====================
retailPlusRouter.get('/gift-cards', async (_req, res) => {
  const cards = await prisma.giftCard.findMany({
    include: { transactions: { orderBy: { createdAt: 'desc' }, take: 10 } },
    orderBy: { createdAt: 'desc' },
  });
  res.json(cards);
});

retailPlusRouter.get('/gift-cards/lookup/:cardNumber', async (req, res) => {
  const card = await prisma.giftCard.findUnique({
    where: { cardNumber: req.params.cardNumber.trim().toUpperCase() },
    include: { transactions: { orderBy: { createdAt: 'desc' } } },
  });
  if (!card) return res.status(404).json({ error: 'Gift card not found' });
  res.json(card);
});

retailPlusRouter.post('/gift-cards', async (req, res) => {
  const { type = 'GIFT_CARD', amount = 25, issuedToName } = req.body;
  const prefix = type === 'STORE_CREDIT' ? 'SC-FM' : 'GC-FM';
  const count = await prisma.giftCard.count();
  const cardNumber = `${prefix}-${1001 + count + Math.floor(Math.random() * 90)}`;
  const val = Number(amount);

  const card = await prisma.giftCard.create({
    data: {
      cardNumber,
      type,
      initialBalance: val,
      balance: val,
      issuedToName: issuedToName || 'Walk-in Customer',
      status: 'ACTIVE',
      transactions: {
        create: { type: 'ISSUE', amount: val, notes: `Issued ${type}` },
      },
    },
    include: { transactions: true },
  });
  res.status(201).json(card);
});

retailPlusRouter.post('/gift-cards/:id/reload', async (req, res) => {
  const amount = Number(req.body.amount || 0);
  if (amount <= 0) return res.status(400).json({ error: 'Reload amount must be > 0' });

  const card = await prisma.giftCard.update({
    where: { id: req.params.id },
    data: {
      balance: { increment: amount },
      status: 'ACTIVE',
      transactions: {
        create: { type: 'RELOAD', amount, notes: 'Balance reloaded' },
      },
    },
    include: { transactions: { orderBy: { createdAt: 'desc' } } },
  });
  res.json(card);
});

retailPlusRouter.post('/gift-cards/redeem', async (req, res) => {
  const cardNumber = String(req.body.cardNumber || '').trim().toUpperCase();
  const requestedAmount = Number(req.body.amount || 0);
  const referenceId = req.body.referenceId || 'POS-CHECKOUT';

  const card = await prisma.giftCard.findUnique({ where: { cardNumber } });
  if (!card || card.status !== 'ACTIVE' || card.balance <= 0) {
    return res.status(400).json({ error: 'Gift card invalid or zero balance' });
  }

  const applied = Math.min(card.balance, round2(requestedAmount));
  const nextBalance = round2(card.balance - applied);

  const updated = await prisma.giftCard.update({
    where: { id: card.id },
    data: {
      balance: nextBalance,
      status: nextBalance <= 0.005 ? 'DEPLETED' : 'ACTIVE',
      transactions: {
        create: { type: 'REDEEM', amount: -applied, referenceId, notes: `Redeemed on ${referenceId}` },
      },
    },
    include: { transactions: { orderBy: { createdAt: 'desc' } } },
  });

  res.json({ applied, remainingBalance: nextBalance, card: updated });
});
