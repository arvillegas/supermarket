import { Router } from 'express';
import { round2 } from '@supermercado/shared';
import { prisma } from '../prisma.js';

export const financeRouter = Router();

// ==================== SUPPLIER ACCOUNTS PAYABLE (PAGOS A PROVEEDORES) ====================
financeRouter.get('/supplier-bills', async (_req, res) => {
  const [bills, suppliers] = await Promise.all([
    prisma.supplierBill.findMany({
      include: {
        supplier: true,
        po: true,
        payments: { orderBy: { paidAt: 'desc' } },
      },
      orderBy: [{ status: 'asc' }, { dueDate: 'asc' }],
    }),
    prisma.supplier.findMany({ orderBy: { name: 'asc' } }),
  ]);

  const now = Date.now();
  const in7Days = now + 7 * 86400000;

  const enriched = bills.map((b) => {
    const isOverdue = b.balanceDue > 0 && new Date(b.dueDate).getTime() < now;
    const effectiveStatus = b.balanceDue <= 0.005 ? 'PAID' : isOverdue ? 'OVERDUE' : b.status;
    return { ...b, status: effectiveStatus };
  });

  const totalPayable = round2(enriched.reduce((a, b) => a + b.balanceDue, 0));
  const overdueBills = enriched.filter((b) => b.status === 'OVERDUE');
  const overdueAmount = round2(overdueBills.reduce((a, b) => a + b.balanceDue, 0));
  const dueSoonAmount = round2(
    enriched
      .filter((b) => b.balanceDue > 0 && new Date(b.dueDate).getTime() >= now && new Date(b.dueDate).getTime() <= in7Days)
      .reduce((a, b) => a + b.balanceDue, 0),
  );
  const totalPaid = round2(enriched.reduce((a, b) => a + b.amountPaid, 0));

  res.json({
    summary: {
      totalPayable,
      overdueCount: overdueBills.length,
      overdueAmount,
      dueSoonAmount,
      totalPaid,
    },
    bills: enriched,
    suppliers,
  });
});

financeRouter.post('/supplier-bills', async (req, res) => {
  const { supplierId, amountTotal, dueDate, notes, billNumber } = req.body;
  const amount = Number(amountTotal);
  if (!supplierId || !amount || amount <= 0) {
    return res.status(400).json({ error: 'Supplier and valid amount are required' });
  }
  const count = await prisma.supplierBill.count();
  const bill = await prisma.supplierBill.create({
    data: {
      billNumber: billNumber || `BILL-2026-${String(count + 1).padStart(4, '0')}`,
      supplierId,
      amountTotal: amount,
      amountPaid: 0,
      balanceDue: amount,
      dueDate: new Date(dueDate || Date.now() + 30 * 86400000),
      status: 'PENDING',
      notes: notes || null,
    },
    include: { supplier: true, payments: true },
  });
  res.status(201).json(bill);
});

financeRouter.post('/supplier-bills/:id/pay', async (req, res) => {
  const { amount, method = 'ACH_TRANSFER', referenceNumber, notes } = req.body;
  const bill = await prisma.supplierBill.findUnique({ where: { id: req.params.id } });
  if (!bill) return res.status(404).json({ error: 'Supplier bill not found' });

  const payAmt = Math.min(bill.balanceDue, round2(Number(amount || bill.balanceDue)));
  if (payAmt <= 0) return res.status(400).json({ error: 'Bill is already paid in full' });

  const newPaid = round2(bill.amountPaid + payAmt);
  const newBalance = Math.max(0, round2(bill.amountTotal - newPaid));
  const nextStatus = newBalance <= 0.005 ? 'PAID' : 'PARTIAL';

  const updated = await prisma.supplierBill.update({
    where: { id: bill.id },
    data: {
      amountPaid: newPaid,
      balanceDue: newBalance,
      status: nextStatus,
      payments: {
        create: {
          amount: payAmt,
          method,
          referenceNumber: referenceNumber || `PAY-${Date.now().toString().slice(-6)}`,
          notes: notes || null,
        },
      },
    },
    include: { supplier: true, po: true, payments: { orderBy: { paidAt: 'desc' } } },
  });

  res.json(updated);
});

// ==================== STORE OPERATING EXPENSES & P&L (GASTOS DEL SUPERMERCADO) ====================
financeRouter.get('/expenses', async (_req, res) => {
  const thirtyDaysAgo = new Date(Date.now() - 29 * 86400000);
  const [expenses, sales30, stands, supplierPayments, latestPayroll] = await Promise.all([
    prisma.storeExpense.findMany({ orderBy: { incurredAt: 'desc' } }),
    prisma.sale.findMany({
      where: { status: { not: 'VOIDED' }, createdAt: { gte: thirtyDaysAgo } },
      include: { items: { include: { product: true } } },
    }),
    prisma.stand.findMany(),
    prisma.supplierPayment.findMany(),
    prisma.payrollRun.findFirst({ orderBy: { createdAt: 'desc' } }),
  ]);

  const totalExpenses = round2(expenses.reduce((a, e) => a + e.amount, 0));
  const paidExpenses = round2(expenses.filter((e) => e.status === 'PAID').reduce((a, e) => a + e.amount, 0));
  const pendingExpenses = round2(expenses.filter((e) => e.status === 'PENDING').reduce((a, e) => a + e.amount, 0));
  const recurringMonthly = round2(expenses.filter((e) => e.recurring).reduce((a, e) => a + e.amount, 0));

  // Category breakdown
  const catMap = new Map<string, number>();
  for (const e of expenses) {
    catMap.set(e.category, round2((catMap.get(e.category) || 0) + e.amount));
  }
  const byCategory = Array.from(catMap.entries())
    .map(([category, amount]) => ({
      category,
      amount,
      sharePct: totalExpenses > 0 ? round2((amount / totalExpenses) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  // Store P&L Snapshot (30-Day Sales + Stand Rent vs COGS + Operating Expenses + Supplier AP + Payroll)
  let salesRevenue30 = 0;
  let cogs30 = 0;
  for (const s of sales30) {
    salesRevenue30 = round2(salesRevenue30 + (s.total - s.taxTotal));
    for (const it of s.items) {
      cogs30 = round2(cogs30 + (it.product?.cost ?? it.unitPrice * 0.6) * it.quantity);
    }
  }
  const standRentIncome = round2(stands.reduce((a, st) => a + st.monthlyRentUsd, 0));
  const totalInflows = round2(salesRevenue30 + standRentIncome);
  const grossProfit = round2(salesRevenue30 - cogs30 + standRentIncome);
  const supplierPaymentsTotal = round2(supplierPayments.reduce((a, p) => a + p.amount, 0));
  const payrollCost = latestPayroll?.totalGross || 0;
  const netOperatingProfit = round2(grossProfit - totalExpenses);

  res.json({
    summary: {
      totalExpenses,
      paidExpenses,
      pendingExpenses,
      recurringMonthly,
    },
    pnl: {
      salesRevenue30,
      standRentIncome,
      totalInflows,
      cogs30,
      grossProfit,
      operatingExpenses: totalExpenses,
      supplierPaymentsTotal,
      latestPayrollGross: payrollCost,
      netOperatingProfit,
    },
    byCategory,
    expenses,
  });
});

financeRouter.post('/expenses', async (req, res) => {
  const b = req.body;
  const count = await prisma.storeExpense.count();
  const expense = await prisma.storeExpense.create({
    data: {
      expenseNumber: `EXP-2026-${String(count + 1).padStart(4, '0')}`,
      category: b.category || 'OTHER',
      vendorName: b.vendorName || 'Vendor',
      description: b.description || 'Store operating expense',
      amount: Number(b.amount),
      paymentMethod: b.paymentMethod || 'ACH',
      status: b.status || 'PAID',
      recurring: Boolean(b.recurring),
      recordedBy: b.recordedBy || 'Admin',
      incurredAt: b.incurredAt ? new Date(b.incurredAt) : new Date(),
    },
  });
  res.status(201).json(expense);
});

financeRouter.post('/expenses/:id/mark-paid', async (req, res) => {
  const updated = await prisma.storeExpense.update({
    where: { id: req.params.id },
    data: { status: 'PAID' },
  });
  res.json(updated);
});

financeRouter.delete('/expenses/:id', async (req, res) => {
  await prisma.storeExpense.delete({ where: { id: req.params.id } });
  res.json({ deleted: true });
});
