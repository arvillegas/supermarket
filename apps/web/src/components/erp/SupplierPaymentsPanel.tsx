import { useEffect, useState } from 'react';
import { CreditCard, AlertCircle, CheckCircle2, Plus, Building } from 'lucide-react';
import { formatUsd } from '@supermercado/shared';
import { apiGet, apiPost } from '../../lib/api';
import { useI18n } from '../../lib/i18n';

export function SupplierPaymentsPanel({
  readOnly = false,
  onNotify,
}: {
  readOnly?: boolean;
  onNotify: (msg: string) => void;
}) {
  const { t } = useI18n();
  const [data, setData] = useState<any>(null);
  const [payingBill, setPayingBill] = useState<any>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('ACH_TRANSFER');
  const [payRef, setPayRef] = useState('');

  // Manual bill form
  const [billModal, setBillModal] = useState(false);
  const [supId, setSupId] = useState('');
  const [billAmt, setBillAmt] = useState('450');
  const [billDue, setBillDue] = useState(new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10));
  const [billNotes, setBillNotes] = useState('');

  const load = () =>
    apiGet('/supplier-bills').then((res) => {
      setData(res);
      if (!supId && res.suppliers[0]) setSupId(res.suppliers[0].id);
    });

  useEffect(() => {
    load().catch(console.error);
  }, []);

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingBill) return;
    const updated = await apiPost(`/supplier-bills/${payingBill.id}/pay`, {
      amount: Number(payAmount || payingBill.balanceDue),
      method: payMethod,
      referenceNumber: payRef || `ACH-${Date.now().toString().slice(-5)}`,
    });
    setPayingBill(null);
    onNotify(`💸 Payment recorded on ${updated.billNumber} (${updated.supplier.name}) — Status: ${updated.status}`);
    load();
  };

  const handleCreateBill = async (e: React.FormEvent) => {
    e.preventDefault();
    const created = await apiPost('/supplier-bills', {
      supplierId: supId,
      amountTotal: Number(billAmt),
      dueDate: billDue,
      notes: billNotes,
    });
    setBillModal(false);
    setBillNotes('');
    onNotify(`📄 Supplier bill ${created.billNumber} registered (${formatUsd(created.amountTotal)}).`);
    load();
  };

  if (!data) return <div className="p-8 text-center text-xs text-slate-400">Loading Supplier Accounts Payable...</div>;

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-black text-white flex items-center gap-2">
            <Building className="w-5 h-5 text-amber-400" />
            {t('Control de Pagos a Proveedores (Cuentas por Pagar / AP)', 'Supplier Payments & Accounts Payable (AP)')}
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {t(
              'Cada recepción en andén genera automáticamente su factura por pagar según los días de crédito (Net 7/15/30/45).',
              'Each dock receipt automatically creates an AP bill based on supplier credit terms (Net 7/15/30/45).',
            )}
          </p>
        </div>
        {!readOnly && (
          <button
            onClick={() => setBillModal(true)}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> {t('Registrar Factura Proveedor', 'Log Supplier Invoice')}
          </button>
        )}
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="text-[11px] text-slate-400">{t('Total Por Pagar', 'Total AP Payable')}</div>
          <div className="text-2xl font-black text-amber-300 mt-1">{formatUsd(data.summary.totalPayable)}</div>
        </div>
        <div className="rounded-2xl bg-rose-950/40 border border-rose-500/50 p-4">
          <div className="text-[11px] text-rose-300 font-bold">{t('Vencidas (Overdue)', 'Overdue Balance')}</div>
          <div className="text-2xl font-black text-rose-400 mt-1">
            {formatUsd(data.summary.overdueAmount)} <span className="text-xs font-normal">({data.summary.overdueCount})</span>
          </div>
        </div>
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="text-[11px] text-slate-400">{t('Vencen en 7 Días', 'Due Next 7 Days')}</div>
          <div className="text-2xl font-black text-sky-300 mt-1">{formatUsd(data.summary.dueSoonAmount)}</div>
        </div>
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="text-[11px] text-slate-400">{t('Total Pagado', 'Total Paid')}</div>
          <div className="text-2xl font-black text-emerald-400 mt-1">{formatUsd(data.summary.totalPaid)}</div>
        </div>
      </div>

      {/* Bills Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {data.bills.map((bill: any) => {
          const isOverdue = bill.status === 'OVERDUE';
          const isPaid = bill.status === 'PAID';
          return (
            <div
              key={bill.id}
              className={`rounded-2xl p-4 border space-y-3 text-xs ${
                isOverdue
                  ? 'bg-rose-950/40 border-rose-500'
                  : isPaid
                    ? 'bg-slate-900/60 border-emerald-500/30'
                    : 'bg-slate-900 border-slate-800'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-black text-white text-sm">{bill.billNumber}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                        isOverdue
                          ? 'bg-rose-500 text-white animate-pulse'
                          : isPaid
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : bill.status === 'PARTIAL'
                              ? 'bg-sky-500/20 text-sky-300'
                              : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {bill.status}
                    </span>
                  </div>
                  <div className="font-bold text-slate-200 mt-1">{bill.supplier.name}</div>
                  <div className="text-[11px] text-slate-400">
                    {t('Vence', 'Due')}: <strong className={isOverdue ? 'text-rose-300' : 'text-slate-200'}>{new Date(bill.dueDate).toLocaleDateString()}</strong>
                    {bill.po && ` • ${bill.po.poNumber}`}
                  </div>
                  {bill.notes && <div className="text-[10px] text-slate-500 mt-0.5">{bill.notes}</div>}
                </div>

                <div className="text-right shrink-0">
                  <div className="text-[10px] text-slate-400">{t('Saldo Pendiente', 'Balance Due')}</div>
                  <div className={`text-xl font-black ${isPaid ? 'text-emerald-400' : 'text-amber-300'}`}>
                    {formatUsd(bill.balanceDue)}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Total {formatUsd(bill.amountTotal)} | Paid {formatUsd(bill.amountPaid)}
                  </div>
                </div>
              </div>

              {bill.payments?.length > 0 && (
                <div className="bg-slate-950 rounded-xl p-2.5 border border-slate-800 space-y-1 text-[11px]">
                  {bill.payments.map((p: any) => (
                    <div key={p.id} className="flex justify-between text-slate-300">
                      <span>✓ {p.method} ({p.referenceNumber})</span>
                      <span className="font-bold text-emerald-400">{formatUsd(p.amount)}</span>
                    </div>
                  ))}
                </div>
              )}

              {!readOnly && !isPaid && (
                <button
                  onClick={() => {
                    setPayingBill(bill);
                    setPayAmount(String(bill.balanceDue));
                    setPayRef(`ACH-${Date.now().toString().slice(-5)}`);
                  }}
                  className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <CreditCard className="w-4 h-4" /> {t('Registrar Pago o Abono', 'Record Payment / Installment')}
                </button>
              )}
              {isPaid && (
                <div className="text-emerald-400 font-semibold flex items-center gap-1 text-[11px]">
                  <CheckCircle2 className="w-3.5 h-3.5" /> {t('Factura liquidada al 100%', 'Paid in full')}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* PAY BILL MODAL */}
      {payingBill && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form onSubmit={handlePay} className="bg-slate-900 border border-emerald-500/40 rounded-2xl max-w-md w-full p-5 space-y-3 text-xs">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-white text-sm">
                {t('Pagar a Proveedor', 'Pay Supplier')} — {payingBill.billNumber}
              </h3>
              <button type="button" onClick={() => setPayingBill(null)} className="text-slate-400 cursor-pointer">✕</button>
            </div>
            <div className="text-slate-300">
              {payingBill.supplier.name} • {t('Saldo', 'Balance')}: <strong className="text-amber-300">{formatUsd(payingBill.balanceDue)}</strong>
            </div>
            <input required type="number" step="0.01" max={payingBill.balanceDue} value={payAmount} onChange={(e) => setPayAmount(e.target.value)} placeholder="Payment Amount USD" className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white text-sm font-bold" />
            <div className="grid grid-cols-2 gap-2">
              <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white">
                <option value="ACH_TRANSFER">ACH Transfer</option>
                <option value="WIRE">Bank Wire</option>
                <option value="CHECK">Business Check</option>
                <option value="CARD">Corporate Card</option>
              </select>
              <input required value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="Reference #" className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono" />
            </div>
            <button className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black cursor-pointer">
              {t('Confirmar Pago', 'Confirm Payment')} {formatUsd(Number(payAmount || 0))}
            </button>
          </form>
        </div>
      )}

      {/* MANUAL BILL MODAL */}
      {billModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form onSubmit={handleCreateBill} className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-5 space-y-3 text-xs">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-white text-sm flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-amber-400" /> {t('Nueva Factura de Proveedor', 'New Supplier Bill')}
              </h3>
              <button type="button" onClick={() => setBillModal(false)} className="text-slate-400 cursor-pointer">✕</button>
            </div>
            <select value={supId} onChange={(e) => setSupId(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white">
              {data.suppliers.map((s: any) => (
                <option key={s.id} value={s.id}>{s.name} ({s.paymentTerms})</option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input required type="number" step="0.01" value={billAmt} onChange={(e) => setBillAmt(e.target.value)} placeholder="Amount USD" className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
              <input required type="date" value={billDue} onChange={(e) => setBillDue(e.target.value)} className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
            </div>
            <input value={billNotes} onChange={(e) => setBillNotes(e.target.value)} placeholder="Invoice / delivery notes" className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
            <button className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer">
              {t('Guardar Cuenta por Pagar', 'Save AP Bill')}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
