import { Router } from 'express';
import { prisma } from '../prisma.js';
import { emitRealtime } from '../realtime.js';

export const managerRouter = Router();

// List all Manager Approvals (Pending + Audit History)
managerRouter.get('/approvals', async (_req, res) => {
  const approvals = await prisma.managerApproval.findMany({
    include: {
      terminal: true,
      requestedBy: true,
      approvedBy: true,
    },
    orderBy: { createdAt: 'desc' },
    take: 60,
  });
  res.json(approvals);
});

// Request Manager Approval (from POS, Self-Checkout, or Kiosk)
managerRouter.post('/approvals/request', async (req, res) => {
  const { terminalId, requestedById, actionType, reason, amountImpact, payload } = req.body;

  const approval = await prisma.managerApproval.create({
    data: {
      terminalId,
      requestedById,
      actionType,
      reason: reason || actionType,
      amountImpact: Number(amountImpact || 0),
      payloadJson: payload ? JSON.stringify(payload) : null,
      status: 'PENDING',
    },
    include: {
      terminal: true,
      requestedBy: true,
    },
  });

  // Set terminal alert light to NEEDS_ASSISTANCE for Self-Checkout / Kiosk
  await prisma.terminal.update({
    where: { id: terminalId },
    data: {
      status: 'NEEDS_ASSISTANCE',
      currentAlert: `${actionType}: ${reason || 'Manager required'}`,
    },
  });

  emitRealtime('approval:requested', approval);
  res.status(201).json(approval);
});

// Resolve Approval (Approve or Deny via Push App, NFC Badge, or Manager PIN)
managerRouter.post('/approvals/:id/resolve', async (req, res) => {
  const { status, method, managerPin, nfcBadgeId, approvedById } = req.body;

  let managerUser = null;
  if (nfcBadgeId) {
    managerUser = await prisma.user.findFirst({
      where: { nfcBadgeId, role: { in: ['MANAGER', 'ADMIN'] }, active: true },
    });
    if (!managerUser) return res.status(403).json({ error: 'Invalid NFC Manager Badge' });
  } else if (managerPin) {
    managerUser = await prisma.user.findFirst({
      where: { pinCode: managerPin, role: { in: ['MANAGER', 'ADMIN'] }, active: true },
    });
    if (!managerUser) return res.status(403).json({ error: 'Invalid Manager PIN' });
  } else if (approvedById) {
    managerUser = await prisma.user.findUnique({ where: { id: approvedById } });
  } else {
    managerUser = await prisma.user.findFirst({ where: { role: 'MANAGER' } });
  }

  const resolved = await prisma.managerApproval.update({
    where: { id: req.params.id },
    data: {
      status: status === 'DENIED' ? 'DENIED' : 'APPROVED',
      method: method || (nfcBadgeId ? 'NFC_BADGE' : managerPin ? 'MANAGER_PIN' : 'PUSH_APP'),
      approvedById: managerUser?.id || null,
      resolvedAt: new Date(),
    },
    include: {
      terminal: true,
      requestedBy: true,
      approvedBy: true,
    },
  });

  // Clear terminal alert light if no other pending requests on this terminal
  const remaining = await prisma.managerApproval.count({
    where: { terminalId: resolved.terminalId, status: 'PENDING' },
  });
  if (remaining === 0) {
    const term = await prisma.terminal.update({
      where: { id: resolved.terminalId },
      data: { status: 'ONLINE', currentAlert: null },
    });
    emitRealtime('terminal:updated', term);
  }

  emitRealtime('approval:resolved', resolved);
  res.json(resolved);
});

// Direct Kiosk Assistance Alert (Price Checker "Call Associate")
managerRouter.post('/kiosk/assist', async (req, res) => {
  const { terminalId, aisle, productName } = req.body;
  const cashier = await prisma.user.findFirst({ where: { role: 'CASHIER' } });

  const approval = await prisma.managerApproval.create({
    data: {
      terminalId,
      requestedById: cashier!.id,
      actionType: 'KIOSK_ASSIST',
      reason: productName
        ? `Customer needs help in ${aisle || 'aisle'} for "${productName}"`
        : `Customer requested associate assistance at ${aisle || 'Price Checker'}`,
      amountImpact: 0,
      status: 'PENDING',
    },
    include: { terminal: true, requestedBy: true },
  });

  await prisma.terminal.update({
    where: { id: terminalId },
    data: { status: 'NEEDS_ASSISTANCE', currentAlert: approval.reason },
  });

  emitRealtime('approval:requested', approval);
  res.status(201).json(approval);
});
