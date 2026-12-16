import { useEffect, useState } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Bell,
  RotateCcw,
  Monitor,
  AlertTriangle,
  History,
} from 'lucide-react';
import { formatUsd } from '@supermercado/shared';
import { apiGet, apiPost, getSocket } from '../lib/api';
import { useI18n } from '../lib/i18n';

export function ManagerPage() {
  const { t } = useI18n();
  const [approvals, setApprovals] = useState<any[]>([]);
  const [terminals, setTerminals] = useState<any[]>([]);
  const [sales, setSales] = useState<any[]>([]);
  const [returnReceipt, setReturnReceipt] = useState('');
  const [foundSale, setFoundSale] = useState<any>(null);
  const [returnReason, setReturnReason] = useState('Customer changed mind');
  const [restockable, setRestockable] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);

  const loadAll = async () => {
    const [a, b, s] = await Promise.all([
      apiGet('/approvals'),
      apiGet('/bootstrap'),
      apiGet('/pos/sales'),
    ]);
    setApprovals(a);
    setTerminals(b.terminals);
    setSales(s);
  };

  useEffect(() => {
    loadAll().catch(console.error);
    const socket = getSocket();
    const reload = () => loadAll().catch(console.error);
    socket.on('approval:requested', reload);
    socket.on('approval:resolved', reload);
    socket.on('terminal:updated', reload);
    socket.on('sale:created', reload);
    return () => {
      socket.off('approval:requested', reload);
      socket.off('approval:resolved', reload);
      socket.off('terminal:updated', reload);
      socket.off('sale:created', reload);
    };
  }, []);

  const resolve = async (id: string, status: 'APPROVED' | 'DENIED', method: 'PUSH_APP' | 'NFC_BADGE') => {
    await apiPost(`/approvals/${id}/resolve`, {
      status,
      method,
      ...(method === 'NFC_BADGE' ? { nfcBadgeId: 'NFC-MGR-001' } : {}),
    });
    loadAll();
  };

  const lookupReceipt = async (receiptNumber: string) => {
    setMsg(null);
    try {
      const res = await apiGet(`/pos/sales/receipt/${receiptNumber.trim()}`);
      setFoundSale(res.sale);
    } catch (err: any) {
      setFoundSale(null);
      setMsg(`⚠️ ${err.message}`);
    }
  };

  const processFullReturn = async () => {
    if (!foundSale) return;
    const returnable = foundSale.items
      .filter((i: any) => i.quantity - i.returnedQty > 0)
      .map((i: any) => ({ saleItemId: i.id, quantity: i.quantity - i.returnedQty }));
    if (returnable.length === 0) {
      setMsg('All items on this receipt have already been returned.');
      return;
    }
    const res = await apiPost('/pos/returns', {
      saleId: foundSale.id,
      processedBy: 'Elena Vance (Manager)',
      refundMethod: 'ORIGINAL_CARD',
      reason: returnReason,
      restockable,
      items: returnable,
    });
    setMsg(`✅ Refund processed for ${foundSale.receiptNumber}: ${formatUsd(res.refundTotal)} (${restockable ? 'Restocked to floor' : 'Marked non-restockable'})`);
    setFoundSale(null);
    setReturnReceipt('');
    loadAll();
  };

  const pending = approvals.filter((a) => a.status === 'PENDING');
  const history = approvals.filter((a) => a.status !== 'PENDING');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl bg-gradient-to-r from-rose-950/60 via-slate-900 to-slate-900 border border-rose-500/30 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-400">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-black text-white">
              {t('Consola de Cajero Manager — Elena Vance', 'Cashier Manager Console — Elena Vance')}
            </h1>
            <p className="text-xs text-slate-300">
              PIN: <strong className="text-white font-mono">1234</strong> • NFC Badge: <strong className="text-emerald-300 font-mono">NFC-MGR-001</strong> • {t('Escuchando alertas en tiempo real', 'Listening for real-time store alerts')}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="px-4 py-2 rounded-xl bg-slate-950 border border-slate-800 text-center">
            <div className="text-[10px] text-slate-400 uppercase">{t('Pendientes', 'Pending')}</div>
            <div className="text-2xl font-black text-rose-400">{pending.length}</div>
          </div>
        </div>
      </div>

      {msg && (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/40 px-4 py-2.5 text-xs text-emerald-200 font-semibold">
          {msg}
        </div>
      )}

      {/* Pending Live Approvals Queue */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
        <h2 className="font-bold text-white text-sm flex items-center gap-2">
          <Bell className="w-4 h-4 text-amber-400" />
          {t('Solicitudes de Autorización en Vivo', 'Live Authorization Queue')} ({pending.length})
        </h2>

        {pending.length === 0 ? (
          <div className="rounded-xl bg-slate-950/60 border border-dashed border-slate-800 p-8 text-center text-xs text-slate-400">
            {t(
              'Sin solicitudes pendientes. Prueba cancelar un artículo en /pos, activar 21+ en /self-checkout o pedir ayuda en /price-checker.',
              'No pending requests. Try voiding an item in /pos, scanning 21+ in /self-checkout, or tapping Call Associate in /price-checker.',
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pending.map((req) => (
              <div
                key={req.id}
                className="rounded-xl bg-amber-950/30 border-2 border-amber-500/60 p-4 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-amber-500 text-slate-950 text-[11px] font-black">
                        {req.terminal?.code}
                      </span>
                      <span className="text-xs font-bold text-amber-200">{req.actionType}</span>
                    </div>
                    <p className="text-sm font-bold text-white mt-1.5">{req.reason}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {t('Solicitado por', 'Requested by')}: {req.requestedBy?.name} •{' '}
                      {new Date(req.createdAt).toLocaleTimeString()}
                    </p>
                  </div>
                  {req.amountImpact > 0 && (
                    <span className="text-base font-black text-rose-400">{formatUsd(req.amountImpact)}</span>
                  )}
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() => resolve(req.id, 'APPROVED', 'PUSH_APP')}
                    className="flex-1 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" /> {t('Aprobar Push', 'Approve Push')}
                  </button>
                  <button
                    onClick={() => resolve(req.id, 'APPROVED', 'NFC_BADGE')}
                    className="px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white cursor-pointer"
                  >
                    💳 NFC
                  </button>
                  <button
                    onClick={() => resolve(req.id, 'DENIED', 'PUSH_APP')}
                    className="px-3 py-2 rounded-lg bg-rose-600/80 hover:bg-rose-600 text-xs font-bold text-white flex items-center gap-1 cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" /> {t('Denegar', 'Deny')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Live 8-Terminal Status Board + Customer Returns Processor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
          <h2 className="font-bold text-white text-sm flex items-center gap-2">
            <Monitor className="w-4 h-4 text-emerald-400" />
            {t('Estado de las 8 Terminales (3 Cajas • 2 Autocobro • 3 Kioscos)', '8-Terminal Live Fleet (3 POS • 2 SCO • 3 Kiosks)')}
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {terminals.map((term) => {
              const needsHelp = term.status === 'NEEDS_ASSISTANCE';
              return (
                <div
                  key={term.id}
                  className={`rounded-xl p-3 border ${
                    needsHelp
                      ? 'bg-amber-500/15 border-amber-500 animate-pulse'
                      : 'bg-slate-950 border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-white">{term.code}</span>
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        needsHelp ? 'bg-amber-400' : 'bg-emerald-400'
                      }`}
                    />
                  </div>
                  <div className="text-[10px] text-slate-400 mt-1 truncate">{term.type.replace('_', ' ')}</div>
                  {term.currentAlert && (
                    <div className="text-[10px] text-amber-300 mt-1 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 shrink-0" /> <span className="truncate">{term.currentAlert}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Returns Processor */}
        <div className="lg:col-span-5 rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
          <h2 className="font-bold text-white text-sm flex items-center gap-2">
            <RotateCcw className="w-4 h-4 text-sky-400" />
            {t('Autorizar Devolución por Ticket', 'Authorized Receipt Return')}
          </h2>

          <div className="flex gap-2">
            <input
              value={returnReceipt}
              onChange={(e) => setReturnReceipt(e.target.value)}
              placeholder="RCP-2026-0001"
              className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono"
            />
            <button
              onClick={() => lookupReceipt(returnReceipt)}
              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white cursor-pointer"
            >
              {t('Buscar', 'Lookup')}
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {sales.slice(0, 4).map((s) => (
              <button
                key={s.id}
                onClick={() => {
                  setReturnReceipt(s.receiptNumber);
                  lookupReceipt(s.receiptNumber);
                }}
                className="px-2 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[10px] font-mono text-slate-300 cursor-pointer"
              >
                {s.receiptNumber} ({formatUsd(s.total)})
              </button>
            ))}
          </div>

          {foundSale && (
            <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 space-y-2.5 text-xs">
              <div className="flex justify-between font-bold text-white">
                <span>{foundSale.receiptNumber}</span>
                <span className="text-emerald-400">{formatUsd(foundSale.total)}</span>
              </div>
              <div className="text-[11px] text-slate-400">
                {foundSale.items.map((i: any) => `${i.quantity}x ${i.productName}`).join(', ')}
              </div>
              <input
                value={returnReason}
                onChange={(e) => setReturnReason(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
              />
              <label className="flex items-center gap-2 text-[11px] text-slate-300">
                <input type="checkbox" checked={restockable} onChange={(e) => setRestockable(e.target.checked)} />
                {t('Reingresar mercancía al inventario en piso', 'Restock returned items to floor inventory')}
              </label>
              <button
                onClick={processFullReturn}
                className="w-full py-2 rounded-lg bg-rose-600 hover:bg-rose-500 font-bold text-white cursor-pointer"
              >
                {t('Autorizar Reembolso Completo', 'Approve & Process Full Refund')}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Anti-Fraud Audit Log */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
        <h2 className="font-bold text-white text-sm flex items-center gap-2">
          <History className="w-4 h-4 text-slate-400" />
          {t('Bitácora de Auditoría Antifraude (CCTV Timestamp)', 'Anti-Fraud Audit Trail (CCTV Timestamp)')}
        </h2>
        {/* Mobile Responsive Audit Cards */}
        <div className="md:hidden space-y-2.5">
          {history.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500">
              {t('Aún no hay eventos resueltos en esta sesión.', 'No resolved manager events yet in this session.')}
            </div>
          ) : (
            history.map((h) => (
              <div key={h.id} className="rounded-xl bg-slate-950 border border-slate-800 p-3 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-white">{h.terminal?.code}</span>
                    <span className="font-mono text-[10px] text-slate-400">{h.actionType}</span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      h.status === 'APPROVED'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-rose-500/20 text-rose-300'
                    }`}
                  >
                    {h.status}
                  </span>
                </div>
                <div className="text-slate-200">{h.reason}</div>
                <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-800/80">
                  <span>{h.approvedBy?.name || '—'} ({h.method})</span>
                  <span className="font-bold text-amber-300">{formatUsd(h.amountImpact)} • {new Date(h.createdAt).toLocaleTimeString()}</span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop & Tablet Audit Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-[11px] text-slate-400 uppercase border-b border-slate-800">
              <tr>
                <th className="py-2 pr-3">{t('Hora', 'Time')}</th>
                <th className="py-2 pr-3">Terminal</th>
                <th className="py-2 pr-3">{t('Acción', 'Action')}</th>
                <th className="py-2 pr-3">{t('Motivo', 'Reason')}</th>
                <th className="py-2 pr-3">{t('Impacto', 'Impact')}</th>
                <th className="py-2 pr-3">{t('Autorizó', 'Resolved By')}</th>
                <th className="py-2">{t('Estado', 'Status')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {history.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-500">
                    {t('Aún no hay eventos resueltos en esta sesión.', 'No resolved manager events yet in this session.')}
                  </td>
                </tr>
              ) : (
                history.map((h) => (
                  <tr key={h.id} className="text-slate-300">
                    <td className="py-2 pr-3 font-mono text-[11px]">{new Date(h.createdAt).toLocaleTimeString()}</td>
                    <td className="py-2 pr-3 font-bold text-white">{h.terminal?.code}</td>
                    <td className="py-2 pr-3 font-mono text-[11px]">{h.actionType}</td>
                    <td className="py-2 pr-3">{h.reason}</td>
                    <td className="py-2 pr-3 font-bold text-amber-300">{formatUsd(h.amountImpact)}</td>
                    <td className="py-2 pr-3">
                      {h.approvedBy?.name || '—'} <span className="text-[10px] text-slate-500">({h.method})</span>
                    </td>
                    <td className="py-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          h.status === 'APPROVED'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {h.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
