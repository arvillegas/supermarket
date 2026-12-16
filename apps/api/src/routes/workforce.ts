import { Router } from 'express';
import { round2 } from '@supermercado/shared';
import { prisma } from '../prisma.js';
import { emitRealtime } from '../realtime.js';

export const workforceRouter = Router();

// ==================== TIME CLOCK (RELOJ CHECADOR) ====================
workforceRouter.get('/timeclock', async (_req, res) => {
  const [entries, staff] = await Promise.all([
    prisma.timeEntry.findMany({
      include: { user: { select: { id: true, name: true, role: true, pinCode: true, hourlyRate: true } } },
      orderBy: { clockIn: 'desc' },
      take: 60,
    }),
    prisma.user.findMany({
      where: { active: true, role: { not: 'CUSTOMER' } },
      select: { id: true, name: true, role: true, pinCode: true, hourlyRate: true },
      orderBy: [{ role: 'asc' }, { name: 'asc' }],
    }),
  ]);

  const activeEntries = entries.filter((e) => e.status !== 'CLOCKED_OUT');
  res.json({
    activeCount: activeEntries.length,
    onBreakCount: activeEntries.filter((e) => e.status === 'ON_BREAK').length,
    activeEntries,
    recentEntries: entries.slice(0, 30),
    staff,
  });
});

workforceRouter.post('/timeclock/punch', async (req, res) => {
  const { pinCode, action } = req.body; // CLOCK_IN, START_BREAK, END_BREAK, CLOCK_OUT
  const user = await prisma.user.findFirst({
    where: { pinCode: String(pinCode || '').trim(), active: true, role: { not: 'CUSTOMER' } },
  });
  if (!user) return res.status(404).json({ error: 'Invalid staff PIN code' });

  const openEntry = await prisma.timeEntry.findFirst({
    where: { userId: user.id, status: { in: ['CLOCKED_IN', 'ON_BREAK'] } },
    orderBy: { clockIn: 'desc' },
  });

  if (action === 'CLOCK_IN') {
    if (openEntry) return res.status(400).json({ error: `${user.name} is already clocked in` });
    const entry = await prisma.timeEntry.create({
      data: { userId: user.id, clockIn: new Date(), status: 'CLOCKED_IN' },
      include: { user: { select: { id: true, name: true, role: true } } },
    });
    emitRealtime('timeclock:updated', entry);
    return res.status(201).json({ message: `✅ ${user.name} clocked IN`, entry });
  }

  if (!openEntry) return res.status(400).json({ error: `${user.name} is not currently clocked in` });

  if (action === 'START_BREAK') {
    const entry = await prisma.timeEntry.update({
      where: { id: openEntry.id },
      data: { status: 'ON_BREAK', breakStart: new Date() },
      include: { user: { select: { id: true, name: true, role: true } } },
    });
    emitRealtime('timeclock:updated', entry);
    return res.json({ message: `☕ ${user.name} started break`, entry });
  }

  if (action === 'END_BREAK') {
    const entry = await prisma.timeEntry.update({
      where: { id: openEntry.id },
      data: { status: 'CLOCKED_IN', breakEnd: new Date() },
      include: { user: { select: { id: true, name: true, role: true } } },
    });
    emitRealtime('timeclock:updated', entry);
    return res.json({ message: `▶️ ${user.name} returned from break`, entry });
  }

  // CLOCK_OUT — compute regular & FLSA overtime (>8h/shift)
  const now = new Date();
  let workedMs = now.getTime() - new Date(openEntry.clockIn).getTime();
  if (openEntry.breakStart) {
    const breakEnd = openEntry.breakEnd ? new Date(openEntry.breakEnd).getTime() : now.getTime();
    workedMs -= Math.max(0, breakEnd - new Date(openEntry.breakStart).getTime());
  }
  const totalHrs = Math.max(0.25, round2(workedMs / 3600000));
  const regularHours = Math.min(8, totalHrs);
  const overtimeHours = Math.max(0, round2(totalHrs - 8));

  const entry = await prisma.timeEntry.update({
    where: { id: openEntry.id },
    data: {
      clockOut: now,
      status: 'CLOCKED_OUT',
      regularHours,
      overtimeHours,
    },
    include: { user: { select: { id: true, name: true, role: true } } },
  });
  emitRealtime('timeclock:updated', entry);
  res.json({ message: `🏁 ${user.name} clocked OUT (${totalHrs}h worked)`, entry });
});

// ==================== US PAYROLL (TEXAS — FLSA 1.5x OT + FICA + FEDERAL) ====================
workforceRouter.get('/payroll/runs', async (_req, res) => {
  const [runs, staff] = await Promise.all([
    prisma.payrollRun.findMany({
      include: {
        lines: {
          include: { user: { select: { id: true, name: true, email: true, role: true, hourlyRate: true } } },
          orderBy: { grossPay: 'desc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.user.findMany({
      where: { active: true, role: { not: 'CUSTOMER' } },
      select: { id: true, name: true, role: true, hourlyRate: true, email: true },
      orderBy: [{ role: 'asc' }, { name: 'asc' }],
    }),
  ]);
  res.json({ runs, staff, taxInfo: 'Texas Payroll: 0% State Tax • 12% Fed Withholding • 6.2% Social Security • 1.45% Medicare • 1.5× FLSA Overtime' });
});

workforceRouter.patch('/payroll/rate/:userId', async (req, res) => {
  const hourlyRate = Number(req.body.hourlyRate);
  if (!hourlyRate || hourlyRate < 7.25) {
    return res.status(400).json({ error: 'Hourly rate must meet US federal minimum wage ($7.25/hr)' });
  }
  const updated = await prisma.user.update({
    where: { id: req.params.userId },
    data: { hourlyRate },
    select: { id: true, name: true, role: true, hourlyRate: true },
  });
  res.json(updated);
});

workforceRouter.post('/payroll/runs/generate', async (req, res) => {
  const now = new Date();
  const startDate = req.body.startDate ? new Date(req.body.startDate) : new Date(now.getTime() - 14 * 86400000);
  const endDate = req.body.endDate ? new Date(req.body.endDate) : now;
  const periodLabel =
    req.body.periodLabel ||
    `${startDate.toLocaleDateString('en-US', { month: 'short', day: '2-digit' })} – ${endDate.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })} (Biweekly)`;

  const [staff, entries] = await Promise.all([
    prisma.user.findMany({
      where: { active: true, role: { not: 'CUSTOMER' } },
    }),
    prisma.timeEntry.findMany({
      where: {
        status: 'CLOCKED_OUT',
        clockIn: { gte: startDate, lte: endDate },
      },
    }),
  ]);

  const hoursByUser = new Map<string, { reg: number; ot: number }>();
  for (const e of entries) {
    const prev = hoursByUser.get(e.userId) || { reg: 0, ot: 0 };
    prev.reg = round2(prev.reg + e.regularHours);
    prev.ot = round2(prev.ot + e.overtimeHours);
    hoursByUser.set(e.userId, prev);
  }

  let totalGross = 0;
  let totalTaxes = 0;
  let totalNet = 0;
  const linesData: any[] = [];

  for (const emp of staff) {
    const h = hoursByUser.get(emp.id) || { reg: emp.role === 'ADMIN' || emp.role === 'AUDITOR' ? 80 : 0, ot: 0 };
    if (h.reg + h.ot <= 0) continue;

    const regularPay = round2(h.reg * emp.hourlyRate);
    const overtimePay = round2(h.ot * emp.hourlyRate * 1.5); // US FLSA 1.5x overtime
    const grossPay = round2(regularPay + overtimePay);
    const federalTax = round2(grossPay * 0.12);
    const ficaSocialSecurity = round2(grossPay * 0.062);
    const ficaMedicare = round2(grossPay * 0.0145);
    const lineTaxes = round2(federalTax + ficaSocialSecurity + ficaMedicare);
    const netPay = round2(grossPay - lineTaxes);

    totalGross = round2(totalGross + grossPay);
    totalTaxes = round2(totalTaxes + lineTaxes);
    totalNet = round2(totalNet + netPay);

    linesData.push({
      userId: emp.id,
      hourlyRate: emp.hourlyRate,
      regularHours: h.reg,
      overtimeHours: h.ot,
      regularPay,
      overtimePay,
      grossPay,
      federalTax,
      ficaSocialSecurity,
      ficaMedicare,
      netPay,
    });
  }

  const run = await prisma.payrollRun.create({
    data: {
      periodLabel,
      startDate,
      endDate,
      status: 'DRAFT',
      totalGross,
      totalTaxes,
      totalNet,
      lines: { create: linesData },
    },
    include: {
      lines: {
        include: { user: { select: { id: true, name: true, email: true, role: true, hourlyRate: true } } },
        orderBy: { grossPay: 'desc' },
      },
    },
  });

  res.status(201).json(run);
});

workforceRouter.post('/payroll/runs/:id/status', async (req, res) => {
  const status = req.body.status === 'PAID' ? 'PAID' : 'APPROVED';
  const updated = await prisma.payrollRun.update({
    where: { id: req.params.id },
    data: { status, ...(status === 'PAID' ? { paidAt: new Date() } : {}) },
    include: {
      lines: {
        include: { user: { select: { id: true, name: true, email: true, role: true, hourlyRate: true } } },
      },
    },
  });
  res.json(updated);
});
