import { useEffect, useState } from 'react';
import { AlertOctagon, PackagePlus, ShoppingCart, CheckCircle2 } from 'lucide-react';
import { formatUsd } from '@supermercado/shared';
import { apiGet, apiPost } from '../../lib/api';
import { useI18n } from '../../lib/i18n';

export function StockAlertsPanel({
  onAction,
}: {
  onAction: (message: string) => void;
}) {
  const { lang, t } = useI18n();
  const [data, setData] = useState<any>(null);

  const load = () => apiGet('/alerts/stock').then(setData).catch(console.error);

  useEffect(() => {
    load();
  }, []);

  const handleRestock = async (productId: string, name: string) => {
    await apiPost(`/products/${productId}/restock-floor`, { quantity: 10 });
    onAction(`📦 ${name}: +10 moved from Backroom to Sales Floor!`);
    load();
  };

  const handleQuickPo = async (productId: string, qty: number, name: string) => {
    const po = await apiPost(`/alerts/stock/${productId}/quick-po`, { quantity: qty });
    onAction(`📝 Purchase Order ${po.poNumber} generated for ${qty}× ${name} (${formatUsd(po.totalCost)})!`);
    load();
  };

  if (!data) return <div className="p-8 text-center text-xs text-slate-400">Checking stock alerts...</div>;

  return (
    <div className="space-y-4">
      {/* Alert Counters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-2xl bg-rose-950/40 border border-rose-500/50 p-4">
          <div className="text-xs text-rose-300 font-bold uppercase">{t('Agotados Total (0 Stock)', 'Out of Stock (0 Units)')}</div>
          <div className="text-3xl font-black text-rose-400 mt-1">{data.counts.outOfStock}</div>
        </div>
        <div className="rounded-2xl bg-amber-950/40 border border-amber-500/50 p-4">
          <div className="text-xs text-amber-300 font-bold uppercase">{t('Bajo Punto de Reorden', 'Critical Reorder Point')}</div>
          <div className="text-3xl font-black text-amber-300 mt-1">{data.counts.criticalReorder}</div>
        </div>
        <div className="rounded-2xl bg-sky-950/40 border border-sky-500/50 p-4">
          <div className="text-xs text-sky-300 font-bold uppercase">{t('Anaquel Bajo (Hay en Bodega)', 'Low Floor (In Backroom)')}</div>
          <div className="text-3xl font-black text-sky-300 mt-1">{data.counts.lowFloor}</div>
        </div>
      </div>

      {data.alerts.length === 0 ? (
        <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-8 text-center text-sm text-emerald-300 flex flex-col items-center gap-2">
          <CheckCircle2 className="w-8 h-8" />
          {t('¡Todo el inventario está saludable! No hay alertas activas.', 'All inventory levels are healthy! Zero active stock alerts.')}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {data.alerts.map((a: any) => {
            const p = a.product;
            const isOut = a.severity === 'OUT_OF_STOCK';
            const isLowFloor = a.severity === 'LOW_FLOOR_HAS_BACKROOM';
            return (
              <div
                key={a.productId}
                className={`rounded-2xl p-4 border flex flex-col justify-between gap-3 ${
                  isOut
                    ? 'bg-rose-950/35 border-rose-500/60'
                    : isLowFloor
                      ? 'bg-sky-950/30 border-sky-500/40'
                      : 'bg-amber-950/30 border-amber-500/50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <AlertOctagon className={`w-4 h-4 ${isOut ? 'text-rose-400' : isLowFloor ? 'text-sky-400' : 'text-amber-400'}`} />
                      <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-950 text-white">
                        {a.severity.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="font-bold text-white text-sm mt-1.5">
                      {p.imageEmoji} {lang === 'es' ? p.nameEs : p.nameEn}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {lang === 'es' ? p.department?.nameEs : p.department?.nameEn} • {p.aisle} • SKU {p.sku}
                    </div>
                  </div>
                  <div className="text-right text-xs shrink-0">
                    <div className="text-slate-400">{t('Piso / Bodega', 'Floor / Back')}</div>
                    <div className="font-black text-base text-white">
                      <span className={p.stockFloor <= 2 ? 'text-rose-400' : 'text-amber-300'}>{p.stockFloor}</span> / {p.stockBackroom}
                    </div>
                    <div className="text-[10px] text-slate-500">Min: {p.reorderPoint}</div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-2 border-t border-white/10">
                  {p.stockBackroom > 0 && (
                    <button
                      onClick={() => handleRestock(p.id, p.nameEn)}
                      className="flex-1 py-2 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <PackagePlus className="w-3.5 h-3.5" /> {t('Reponer +10 de Bodega', 'Restock +10 from Backroom')}
                    </button>
                  )}
                  {!isLowFloor && (
                    <button
                      onClick={() => handleQuickPo(p.id, a.suggestedOrder, p.nameEn)}
                      className="flex-1 py-2 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ShoppingCart className="w-3.5 h-3.5" />
                      {t(`Pedir ${a.suggestedOrder} u. (${formatUsd(a.estimatedPoCost)})`, `Order ${a.suggestedOrder} u. (${formatUsd(a.estimatedPoCost)})`)}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
