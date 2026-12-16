import { useEffect, useState } from 'react';
import {
  CalendarX2,
  Trash2,
  Sparkles,
  Plus,
  CheckCircle2,
  ShieldAlert,
  Clock,
} from 'lucide-react';
import { formatUsd } from '@supermercado/shared';
import { apiGet, apiPost } from '../../lib/api';
import { useI18n } from '../../lib/i18n';

export function ExpiryControlPanel({
  products,
  readOnly = false,
  onNotify,
}: {
  products: any[];
  readOnly?: boolean;
  onNotify: (msg: string) => void;
}) {
  const { lang, t } = useI18n();
  const [data, setData] = useState<any>(null);
  const [filter, setFilter] = useState<'ALL' | 'EXPIRED' | 'SOON' | 'ACTIVE' | 'DISPOSED'>('ALL');
  const [modalOpen, setModalOpen] = useState(false);

  // New Lot Form
  const [productId, setProductId] = useState(products[0]?.id || '');
  const [lotNumber, setLotNumber] = useState(`LOT-${Date.now().toString().slice(-5)}`);
  const [expiresAt, setExpiresAt] = useState(
    new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
  );
  const [qtyFloor, setQtyFloor] = useState('12');
  const [qtyBackroom, setQtyBackroom] = useState('24');

  const load = () => apiGet('/inventory/expiry-control').then(setData).catch(console.error);

  useEffect(() => {
    load();
  }, []);

  const handleDispose = async (lot: any) => {
    const res = await apiPost(`/inventory/lots/${lot.id}/dispose`, {
      notes: `Expired lot ${lot.lotNumber} pulled from shelf and disposed`,
    });
    onNotify(
      `🗑️ Lot ${lot.lotNumber} (${lot.product.nameEn}) retired & disposed: -${res.disposedQty} units logged to Shrinkage (${formatUsd(res.costImpact)}).`,
    );
    load();
  };

  const handleMarkdown = async (lot: any, discountPct: number) => {
    await apiPost(`/products/${lot.productId}/clearance`, { discountPct });
    onNotify(`🏷️ ${lot.product.nameEn}: -${discountPct}% Clearance promo activated to sell before expiry!`);
    load();
  };

  const handleCreateLot = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiPost('/inventory/lots', {
      productId,
      lotNumber,
      expiresAt,
      qtyFloor: Number(qtyFloor),
      qtyBackroom: Number(qtyBackroom),
    });
    setModalOpen(false);
    setLotNumber(`LOT-${Date.now().toString().slice(-5)}`);
    onNotify(`✅ Lot ${lotNumber} registered with expiry ${expiresAt}.`);
    load();
  };

  if (!data) return <div className="p-8 text-center text-xs text-slate-400">Loading Expiry Control (FEFO)...</div>;

  const filteredLots = data.lots.filter((l: any) => {
    if (filter === 'ALL') return true;
    if (filter === 'EXPIRED') return l.bucket === 'EXPIRED' || l.bucket === 'EXPIRES_TODAY';
    if (filter === 'SOON') return l.bucket === 'EXPIRING_SOON' || l.bucket === 'CLEARANCE';
    if (filter === 'ACTIVE') return l.bucket === 'ACTIVE';
    if (filter === 'DISPOSED') return l.bucket === 'DISPOSED';
    return true;
  });

  return (
    <div className="space-y-5">
      {/* Header & Register Lot Button */}
      <div className="rounded-2xl bg-gradient-to-r from-rose-950/60 via-slate-900 to-slate-900 border border-rose-500/40 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-black text-white flex items-center gap-2">
            <CalendarX2 className="w-5 h-5 text-rose-400" />
            {t('Control de Productos Caducados y Caducidades (FEFO)', 'Expired Products & Shelf-Life Control (FEFO)')}
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">
            {t(
              'Bloqueo y retiro obligatorio de lotes caducados (con descuento automático en Mermas y Kardex) + liquidación preventiva.',
              'Mandatory shelf pull & disposal of expired lots (auto-logged to Shrinkage & Kardex) + proactive clearance markdowns.',
            )}
          </p>
        </div>
        {!readOnly && (
          <button
            onClick={() => setModalOpen(true)}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> {t('Registrar Lote / Caducidad', 'Register New Lot')}
          </button>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-rose-950/40 border border-rose-500/50 p-4">
          <div className="text-[11px] text-rose-300 font-bold uppercase">{t('Caducados (Retirar Ya)', 'Expired (Pull Now)')}</div>
          <div className="text-2xl font-black text-rose-400 mt-1">
            {data.summary.expiredCount} <span className="text-xs font-normal text-rose-200">({data.summary.expiredUnits} u.)</span>
          </div>
          <div className="text-[10px] text-rose-300/80">
            {t('Costo en riesgo', 'Cost at risk')}: {formatUsd(data.summary.expiredCostAtRisk)}
          </div>
        </div>
        <div className="rounded-2xl bg-orange-950/40 border border-orange-500/50 p-4">
          <div className="text-[11px] text-orange-300 font-bold uppercase">{t('Vencen Hoy', 'Expires Today')}</div>
          <div className="text-2xl font-black text-orange-300 mt-1">{data.summary.expiresTodayCount}</div>
          <div className="text-[10px] text-slate-400">{t('Liquidar -50% o retirar', 'Markdown -50% or pull')}</div>
        </div>
        <div className="rounded-2xl bg-amber-950/35 border border-amber-500/40 p-4">
          <div className="text-[11px] text-amber-300 font-bold uppercase">{t('Próximos 5 Días', 'Next 5 Days')}</div>
          <div className="text-2xl font-black text-amber-300 mt-1">{data.summary.expiringSoonCount}</div>
          <div className="text-[10px] text-slate-400">{t('Candidatos a -30%', 'Eligible for -30%')}</div>
        </div>
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="text-[11px] text-slate-400 font-bold uppercase">{t('Dados de Baja', 'Disposed / Retired')}</div>
          <div className="text-2xl font-black text-emerald-400 mt-1">{data.summary.disposedCount}</div>
          <div className="text-[10px] text-slate-500">{t('Auditados en Mermas', 'Logged in Shrinkage')}</div>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { id: 'ALL', label: `${t('Todos', 'All')} (${data.lots.length})` },
            { id: 'EXPIRED', label: `🚨 ${t('Caducados / Hoy', 'Expired / Today')} (${data.summary.urgentTotal})` },
            { id: 'SOON', label: `⏳ ${t('Próximos 5d', 'Expiring Soon')} (${data.summary.expiringSoonCount})` },
            { id: 'ACTIVE', label: `✓ ${t('Vigentes', 'Healthy')}` },
            { id: 'DISPOSED', label: `🗑️ ${t('Dados de Baja', 'Disposed')} (${data.summary.disposedCount})` },
          ] as const
        ).map((f) => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
              filter === f.id ? 'bg-white text-slate-950' : 'bg-slate-900 text-slate-300 border border-slate-800'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Lots List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {filteredLots.map((lot: any) => {
          const isExpired = lot.bucket === 'EXPIRED';
          const isToday = lot.bucket === 'EXPIRES_TODAY';
          const isSoon = lot.bucket === 'EXPIRING_SOON' || lot.bucket === 'CLEARANCE';
          const isDisposed = lot.bucket === 'DISPOSED';

          return (
            <div
              key={lot.id}
              className={`rounded-2xl p-4 border flex flex-col justify-between gap-3 text-xs ${
                isExpired
                  ? 'bg-rose-950/45 border-rose-500'
                  : isToday
                    ? 'bg-orange-950/40 border-orange-500/70'
                    : isSoon
                      ? 'bg-amber-950/25 border-amber-500/40'
                      : isDisposed
                        ? 'bg-slate-950/60 border-slate-800 opacity-65'
                        : 'bg-slate-900 border-slate-800'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 mb-1">
                    {isExpired && (
                      <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center gap-1 animate-pulse">
                        <ShieldAlert className="w-3 h-3" /> {t(`CADUCADO (${Math.abs(lot.daysRemaining)}d)`, `EXPIRED (${Math.abs(lot.daysRemaining)}d ago)`)}
                      </span>
                    )}
                    {isToday && (
                      <span className="px-2 py-0.5 rounded-full bg-orange-500 text-slate-950 text-[10px] font-black">
                        ⚠️ {t('VENCE HOY', 'EXPIRES TODAY')}
                      </span>
                    )}
                    {isSoon && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-black flex items-center gap-1">
                        <Clock className="w-3 h-3" /> {lot.daysRemaining}d {t('restantes', 'left')}
                      </span>
                    )}
                    {lot.bucket === 'ACTIVE' && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                        ✓ {lot.daysRemaining}d
                      </span>
                    )}
                    {isDisposed && (
                      <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 text-[10px] font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-400" /> {t('RETIRADO / DADO DE BAJA', 'DISPOSED')}
                      </span>
                    )}
                    <span className="font-mono text-[10px] text-slate-400">{lot.lotNumber}</span>
                  </div>

                  <div className="font-bold text-white text-sm">
                    {lot.product.imageEmoji} {lang === 'es' ? lot.product.nameEs : lot.product.nameEn}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {lang === 'es' ? lot.product.department?.nameEs : lot.product.department?.nameEn} • {lot.product.aisle} •{' '}
                    {t('Caducidad', 'Exp')}: <strong className="text-slate-200">{new Date(lot.expiresAt).toLocaleDateString()}</strong>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-[10px] text-slate-400">{t('Piso / Bodega', 'Floor / Back')}</div>
                  <div className="font-black text-base text-white">
                    {lot.qtyFloor} / {lot.qtyBackroom}
                  </div>
                  <div className="text-[10px] text-amber-300 font-semibold">{formatUsd(lot.costAtRisk)}</div>
                </div>
              </div>

              {!readOnly && !isDisposed && (
                <div className="flex flex-wrap gap-2 pt-2 border-t border-white/10">
                  {isExpired ? (
                    <button
                      onClick={() => handleDispose(lot)}
                      className="w-full py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {t('Retirar de Anaquel y Registrar Merma', 'Pull from Shelf & Log Expired Shrinkage')}
                    </button>
                  ) : (
                    <>
                      {(isToday || isSoon) && (
                        <button
                          onClick={() => handleMarkdown(lot, isToday ? 50 : 30)}
                          className="flex-1 py-2 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          {t(`Liquidar -${isToday ? 50 : 30}%`, `Clearance -${isToday ? 50 : 30}%`)}
                        </button>
                      )}
                      <button
                        onClick={() => handleDispose(lot)}
                        className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-rose-600 text-slate-200 hover:text-white font-bold text-xs flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> {t('Dar de Baja', 'Dispose')}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* NEW LOT MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form onSubmit={handleCreateLot} className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-5 space-y-3 text-xs">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-white text-sm">{t('Registrar Nuevo Lote con Caducidad', 'Register Product Lot & Expiry')}</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400 cursor-pointer">✕</button>
            </div>
            <select value={productId} onChange={(e) => setProductId(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white">
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.imageEmoji} {lang === 'es' ? p.nameEs : p.nameEn}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input required value={lotNumber} onChange={(e) => setLotNumber(e.target.value)} placeholder="Lot #" className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono" />
              <input required type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] text-slate-400">{t('Cantidad en Piso', 'Floor Qty')}</label>
                <input type="number" step="0.1" value={qtyFloor} onChange={(e) => setQtyFloor(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
              </div>
              <div>
                <label className="text-[10px] text-slate-400">{t('Cantidad en Bodega', 'Backroom Qty')}</label>
                <input type="number" step="0.1" value={qtyBackroom} onChange={(e) => setQtyBackroom(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
              </div>
            </div>
            <button className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-bold text-white cursor-pointer">
              {t('Guardar Lote', 'Save Lot')}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
