import { useEffect, useState } from 'react';
import { Receipt, Plus, CheckCircle2, Download, TrendingUp, Trash2 } from 'lucide-react';
import { formatUsd } from '@supermercado/shared';
import { apiDelete, apiGet, apiPost } from '../../lib/api';
import { useI18n } from '../../lib/i18n';

const EXPENSE_CATEGORIES = [
  { id: 'RENT', es: 'Renta del Local', en: 'Store Lease / Rent' },
  { id: 'UTILITIES', es: 'Luz, Agua y Gas', en: 'Utilities (Electric/Water)' },
  { id: 'REFRIGERATION_MAINT', es: 'Mantenimiento Frío/Equipo', en: 'Refrigeration & Maint.' },
  { id: 'MARKETING', es: 'Marketing y Folletos', en: 'Marketing & Weekly Ads' },
  { id: 'INSURANCE', es: 'Seguros Comerciales', en: 'Commercial Insurance' },
  { id: 'DELIVERY_FUEL', es: 'Combustible y Reparto', en: 'Delivery Fuel & Bags' },
  { id: 'CLEANING', es: 'Limpieza y Sanitización', en: 'Cleaning & Sanitation' },
  { id: 'SECURITY', es: 'Seguridad y CCTV', en: 'Security & CCTV' },
  { id: 'SOFTWARE_POS', es: 'Software / Internet', en: 'Software & ISP' },
  { id: 'OTHER', es: 'Otros Gastos', en: 'Other Operating' },
];

export function StoreExpensesPanel({
  readOnly = false,
  onNotify,
}: {
  readOnly?: boolean;
  onNotify: (msg: string) => void;
}) {
  const { lang, t } = useI18n();
  const [data, setData] = useState<any>(null);

  // Add Expense form
  const [category, setCategory] = useState('UTILITIES');
  const [vendorName, setVendorName] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('ACH');
  const [status, setStatus] = useState('PAID');
  const [recurring, setRecurring] = useState(false);

  const load = () => apiGet('/expenses').then(setData).catch(console.error);
  useEffect(() => {
    load();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const created = await apiPost('/expenses', {
      category,
      vendorName,
      description,
      amount: Number(amount),
      paymentMethod,
      status,
      recurring,
    });
    setVendorName('');
    setDescription('');
    setAmount('');
    onNotify(`💸 Expense ${created.expenseNumber} recorded (${formatUsd(created.amount)})!`);
    load();
  };

  const handleMarkPaid = async (id: string) => {
    await apiPost(`/expenses/${id}/mark-paid`, {});
    onNotify('✅ Expense marked as PAID.');
    load();
  };

  const handleDelete = async (id: string) => {
    await apiDelete(`/expenses/${id}`);
    onNotify('🗑️ Expense deleted.');
    load();
  };

  const exportCsv = () => {
    if (!data) return;
    const rows = [
      ['Expense #', 'Category', 'Vendor', 'Description', 'Amount USD', 'Method', 'Status', 'Recurring', 'Date'],
      ...data.expenses.map((e: any) => [
        e.expenseNumber,
        e.category,
        e.vendorName,
        e.description,
        e.amount.toFixed(2),
        e.paymentMethod,
        e.status,
        e.recurring ? 'YES' : 'NO',
        new Date(e.incurredAt).toLocaleDateString(),
      ]),
    ];
    const csv = rows.map((r) => r.map((c: any) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'freshmarket-store-expenses.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!data) return <div className="p-8 text-center text-xs text-slate-400">Loading Store Expenses & P&L...</div>;

  const catLabel = (id: string) => {
    const found = EXPENSE_CATEGORIES.find((c) => c.id === id);
    return found ? (lang === 'es' ? found.es : found.en) : id;
  };
  const maxCat = Math.max(1, ...(data.byCategory.map((c: any) => c.amount) || [1]));

  return (
    <div className="space-y-5">
      {/* P&L Financial Snapshot */}
      <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-amber-950/30 to-slate-900 border border-amber-500/30 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-black text-white flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-amber-400" />
              {t('Control de Gastos del Supermercado y Balance Operativo (P&L)', 'Store Operating Expenses & Financial P&L')}
            </h2>
            <p className="text-xs text-slate-400">
              {t('Control de renta, luz/refrigeración, mantenimiento, seguros, reparto y cruce contra ventas.', 'Track store rent, power/refrigeration, maintenance, insurance, delivery fuel, and store P&L.')}
            </p>
          </div>
          <button
            onClick={exportCsv}
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" /> CSV
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3">
            <div className="text-[10px] text-slate-400">{t('Gastos Operativos Mes', 'Operating Expenses')}</div>
            <div className="text-xl font-black text-rose-400 mt-0.5">{formatUsd(data.summary.totalExpenses)}</div>
            <div className="text-[10px] text-slate-500">Pending: {formatUsd(data.summary.pendingExpenses)}</div>
          </div>
          <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3">
            <div className="text-[10px] text-slate-400">{t('Fijos Recurrentes', 'Fixed Recurring')}</div>
            <div className="text-xl font-black text-amber-300 mt-0.5">{formatUsd(data.summary.recurringMonthly)}</div>
            <div className="text-[10px] text-slate-500">{t('Renta, luz, seguros', 'Rent, power, ins.')}</div>
          </div>
          <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3">
            <div className="text-[10px] text-slate-400">{t('Ingresos 30d + Stands', '30d Sales + Stand Rent')}</div>
            <div className="text-xl font-black text-emerald-400 mt-0.5">{formatUsd(data.pnl.totalInflows)}</div>
            <div className="text-[10px] text-slate-500">Stands: {formatUsd(data.pnl.standRentIncome)}</div>
          </div>
          <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3">
            <div className="text-[10px] text-slate-400">{t('Pagos a Proveedores', 'Supplier AP Paid')}</div>
            <div className="text-xl font-black text-sky-300 mt-0.5">{formatUsd(data.pnl.supplierPaymentsTotal)}</div>
            <div className="text-[10px] text-slate-500">COGS 30d: {formatUsd(data.pnl.cogs30)}</div>
          </div>
          <div className="col-span-2 lg:col-span-1 rounded-xl bg-slate-950/80 border border-slate-800 p-3">
            <div className="text-[10px] text-slate-400">{t('Última Nómina Bruta', 'Latest Payroll Gross')}</div>
            <div className="text-xl font-black text-indigo-300 mt-0.5">{formatUsd(data.pnl.latestPayrollGross)}</div>
            <div className="text-[10px] text-slate-500">Biweekly FLSA</div>
          </div>
        </div>
      </div>

      {/* Category Breakdown + Add Expense Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {!readOnly && (
          <form onSubmit={handleAdd} className="lg:col-span-4 rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3 text-xs h-fit">
            <h3 className="font-bold text-white text-sm flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-emerald-400" /> {t('Registrar Gasto del Supermercado', 'Log Store Expense')}
            </h3>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white">
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>{lang === 'es' ? c.es : c.en}</option>
              ))}
            </select>
            <input required value={vendorName} onChange={(e) => setVendorName(e.target.value)} placeholder={t('Proveedor / Servicio (ej. Austin Energy)', 'Vendor (e.g. Austin Energy)')} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
            <input required value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t('Concepto / Descripción', 'Description')} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
            <div className="grid grid-cols-3 gap-2">
              <input required type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="$ USD" className="bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white font-bold" />
              <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className="bg-slate-950 border border-slate-700 rounded-xl px-2 py-2 text-white">
                <option value="ACH">ACH</option>
                <option value="CARD">Card</option>
                <option value="CHECK">Check</option>
                <option value="CASH">Cash</option>
              </select>
              <select value={status} onChange={(e) => setStatus(e.target.value)} className="bg-slate-950 border border-slate-700 rounded-xl px-2 py-2 text-white">
                <option value="PAID">Paid</option>
                <option value="PENDING">Pending</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
              <input type="checkbox" checked={recurring} onChange={(e) => setRecurring(e.target.checked)} />
              {t('Gasto fijo recurrente mensual', 'Recurring monthly fixed expense')}
            </label>
            <button className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-bold text-white cursor-pointer">
              {t('Guardar Gasto', 'Record Expense')}
            </button>
          </form>
        )}

        <div className={`${readOnly ? 'lg:col-span-12' : 'lg:col-span-8'} space-y-4`}>
          {/* Category Bars */}
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
            <h3 className="font-bold text-white text-sm">{t('Distribución de Gastos por Categoría', 'Expenses by Category')}</h3>
            <div className="space-y-2.5">
              {data.byCategory.map((c: any) => (
                <div key={c.category} className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="font-semibold text-slate-200">{catLabel(c.category)}</span>
                    <span className="font-bold text-amber-300">
                      {formatUsd(c.amount)} <span className="text-slate-500 font-normal">({c.sharePct}%)</span>
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-950 overflow-hidden">
                    <div className="h-full rounded-full bg-gradient-to-r from-rose-500 to-amber-400" style={{ width: `${Math.max(3, Math.round((c.amount / maxCat) * 100))}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Expenses Ledger */}
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
            <h3 className="font-bold text-white text-sm flex items-center gap-1.5">
              <Receipt className="w-4 h-4 text-rose-400" /> {t('Bitácora de Gastos', 'Store Expenses Ledger')}
            </h3>
            <div className="divide-y divide-slate-800">
              {data.expenses.map((e: any) => (
                <div key={e.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] text-slate-400">{e.expenseNumber}</span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 text-[10px] font-bold">{catLabel(e.category)}</span>
                      {e.recurring && <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 text-[9px] font-bold">MONTHLY</span>}
                    </div>
                    <div className="font-bold text-white mt-0.5">{e.vendorName} — {e.description}</div>
                    <div className="text-[10px] text-slate-500">
                      {new Date(e.incurredAt).toLocaleDateString()} • {e.paymentMethod} • {e.recordedBy}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-black text-rose-400 text-sm">-{formatUsd(e.amount)}</span>
                    {e.status === 'PENDING' ? (
                      !readOnly ? (
                        <button
                          onClick={() => handleMarkPaid(e.id)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[10px] cursor-pointer"
                        >
                          {t('Marcar Pagado', 'Mark Paid')}
                        </button>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">PENDING</span>
                      )
                    ) : (
                      <span className="text-emerald-400 text-[10px] font-bold flex items-center gap-0.5">
                        <CheckCircle2 className="w-3 h-3" /> PAID
                      </span>
                    )}
                    {!readOnly && (
                      <button
                        onClick={() => handleDelete(e.id)}
                        className="p-1 rounded bg-slate-800 hover:bg-rose-600/40 text-slate-400 hover:text-rose-200 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
