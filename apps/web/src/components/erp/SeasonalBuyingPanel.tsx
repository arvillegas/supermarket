import { useEffect, useState } from 'react';
import {
  CalendarRange,
  Sparkles,
  ShoppingCart,
  PlusCircle,
  CheckCircle2,
  TrendingUp,
} from 'lucide-react';
import { formatUsd } from '@supermercado/shared';
import { apiGet, apiPost } from '../../lib/api';
import { useI18n } from '../../lib/i18n';

export function SeasonalBuyingPanel({
  readOnly = false,
  onNotify,
}: {
  readOnly?: boolean;
  onNotify: (msg: string) => void;
}) {
  const { lang, t } = useI18n();
  const [data, setData] = useState<any>(null);
  const [selectedHorizon, setSelectedHorizon] = useState<number>(1);
  const [busy, setBusy] = useState(false);

  const load = () => apiGet('/reports/seasonal-buying').then(setData).catch(console.error);

  useEffect(() => {
    load();
  }, []);

  if (!data) return <div className="p-8 text-center text-xs text-slate-400">Analyzing seasonal demand...</div>;

  const current = data.horizons.find((h: any) => h.monthsAhead === selectedHorizon) || data.horizons[0];

  const handleOrderSingle = async (item: any) => {
    setBusy(true);
    try {
      const po = await apiPost('/reports/seasonal-buying/create-po', {
        label: `${current.monthNameEn} Seasonal — ${item.nameEn}`,
        items: [{ productId: item.productId, orderedQty: item.recommendedBuyQty, unitCost: item.unitCost }],
      });
      onNotify(`📝 Seasonal PO ${po.poNumber} created for ${item.recommendedBuyQty}× ${item.nameEn} (${formatUsd(po.totalCost)})!`);
    } finally {
      setBusy(false);
    }
  };

  const handleOrderFullMonth = async () => {
    setBusy(true);
    try {
      const po = await apiPost('/reports/seasonal-buying/create-po', {
        label: `${current.monthNameEn} ${current.year} Full Seasonal Plan`,
        items: current.restockCandidates.map((r: any) => ({
          productId: r.productId,
          orderedQty: r.recommendedBuyQty,
          unitCost: r.unitCost,
        })),
      });
      onNotify(`🚀 Full Seasonal PO ${po.poNumber} created for ${current.monthNameEn} (${po.items.length} SKUs • ${formatUsd(po.totalCost)})!`);
    } finally {
      setBusy(false);
    }
  };

  const handleOnboardSeasonalSku = async (idea: any) => {
    setBusy(true);
    try {
      await apiPost('/products', {
        sku: idea.sku,
        upc: `088776${Math.floor(100000 + Math.random() * 899999)}`,
        nameEn: idea.nameEn,
        nameEs: idea.nameEs,
        departmentId: idea.departmentId,
        price: idea.price,
        cost: idea.cost,
        unitType: 'EACH',
        taxable: ['APPAREL', 'TOYS', 'HOUSEHOLD', 'BEVERAGES'].includes(idea.deptCode),
        snapEligible: ['PRODUCE', 'DAIRY', 'DELI', 'BAKERY', 'GROCERY'].includes(idea.deptCode),
        aisle: 'Seasonal Endcap',
        stockFloor: 15,
        stockBackroom: 30,
        reorderPoint: 10,
        imageEmoji: idea.emoji,
      });
      onNotify(`✨ Added seasonal SKU "${idea.nameEn}" to live store catalog!`);
      load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-2xl bg-gradient-to-r from-violet-950/60 via-slate-900 to-slate-900 border border-violet-500/40 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-black text-white flex items-center gap-2">
              <CalendarRange className="w-5 h-5 text-violet-400" />
              {t(
                'Análisis de Compras por Temporada (Próximos 1, 2 y 3 Meses)',
                'Seasonal Buying & Acquisition Planner (Next 1, 2 & 3 Months)',
              )}
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              {t(
                'Anticipa picos de demanda en EE.UU. (Super Bowl, San Valentín, Primavera, Pascua) para comprar con margen antes de que suban costos.',
                'Anticipate US retail peaks (Super Bowl, Valentine’s, Spring, Easter) to buy ahead of supplier price surges.',
              )}
            </p>
          </div>
          {!readOnly && (
            <button
              disabled={busy}
              onClick={handleOrderFullMonth}
              className="px-4 py-2.5 rounded-xl bg-violet-500 hover:bg-violet-400 disabled:opacity-40 text-white font-black text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <ShoppingCart className="w-4 h-4" />
              {t(`Generar OC Completa (${current.monthNameEs})`, `Generate Full PO (${current.monthNameEn})`)}
            </button>
          )}
        </div>

        {/* 1 / 2 / 3 Month Horizon Selector Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {data.horizons.map((h: any) => {
            const active = h.monthsAhead === selectedHorizon;
            return (
              <button
                key={h.monthsAhead}
                onClick={() => setSelectedHorizon(h.monthsAhead)}
                className={`text-left rounded-2xl p-4 border transition-all cursor-pointer ${
                  active
                    ? 'bg-violet-500/20 border-violet-400 shadow-lg shadow-violet-500/10'
                    : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-violet-500/30 text-violet-200">
                    {t(`+${h.monthsAhead} ${h.monthsAhead === 1 ? 'Mes' : 'Meses'}`, `+${h.monthsAhead} Month${h.monthsAhead > 1 ? 's' : ''}`)}
                  </span>
                  <span className="text-xs font-bold text-emerald-400">{formatUsd(h.totalBudgetUsd)} est.</span>
                </div>
                <div className="text-lg font-black text-white mt-2">
                  {lang === 'es' ? h.monthNameEs : h.monthNameEn} {h.year}
                </div>
                <div className="text-[11px] text-slate-300 mt-0.5 line-clamp-2">
                  {lang === 'es' ? h.themeEs : h.themeEn}
                </div>
                <div className="text-[10px] text-slate-400 mt-2">
                  {t('Venta estacional esperada', 'Expected Seasonal Rev')}:{' '}
                  <strong className="text-sky-300">{formatUsd(h.totalProjectedRevUsd)}</strong>
                </div>
              </button>
            );
          })}
        </div>

        {/* Active Month Retail Events */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-[11px] text-slate-400 font-semibold">
            {t('Eventos clave del mes:', 'Key Seasonal Drivers:')}
          </span>
          {(lang === 'es' ? current.eventsEs : current.eventsEn).map((ev: string, i: number) => (
            <span
              key={i}
              className="px-2.5 py-1 rounded-lg bg-slate-950 border border-violet-500/30 text-violet-200 text-[11px] font-semibold"
            >
              🎯 {ev}
            </span>
          ))}
        </div>
      </div>

      {/* Section 1: Existing Catalog Products to Stock Up */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
        <h3 className="text-sm font-black text-white flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-emerald-400" />
          {t(
            `Productos Actuales a Reforzar para ${current.monthNameEs} (${current.restockCandidates.length} SKUs)`,
            `Existing SKUs to Stock Up for ${current.monthNameEn} (${current.restockCandidates.length} SKUs)`,
          )}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {current.restockCandidates.map((item: any) => (
            <div
              key={item.productId}
              className="rounded-xl bg-slate-950 border border-slate-800 p-3.5 flex flex-col justify-between gap-3 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-2xl shrink-0">{item.emoji}</span>
                  <div className="min-w-0">
                    <div className="font-bold text-white truncate">
                      {lang === 'es' ? item.nameEs : item.nameEn}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {lang === 'es' ? item.deptNameEs : item.deptNameEn} • Stock actual: {item.currentStock} {item.unitType}
                    </div>
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                    item.priority === 'HIGH'
                      ? 'bg-rose-500/20 text-rose-300'
                      : 'bg-amber-500/20 text-amber-300'
                  }`}
                >
                  +{item.upliftPct}% {t('demanda', 'demand')}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 bg-slate-900/80 rounded-lg p-2 text-center">
                <div>
                  <div className="text-[10px] text-slate-400">{t('Comprar', 'Buy Qty')}</div>
                  <div className="font-black text-white">{item.recommendedBuyQty} {item.unitType}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">{t('Inversión', 'PO Cost')}</div>
                  <div className="font-black text-amber-300">{formatUsd(item.estimatedCostUsd)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">{t('Margen', 'Margin')}</div>
                  <div className="font-black text-emerald-400">{item.marginPct}%</div>
                </div>
              </div>

              {!readOnly && (
                <button
                  disabled={busy}
                  onClick={() => handleOrderSingle(item)}
                  className="w-full py-2 rounded-lg bg-slate-800 hover:bg-emerald-600 text-white font-bold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <ShoppingCart className="w-3.5 h-3.5" />
                  {t('Generar Orden de Compra', 'Create Purchase Order')}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Section 2: Suggested NEW Seasonal Products to Acquire */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
        <h3 className="text-sm font-black text-white flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-amber-400" />
          {t(
            `Nuevos Productos Estacionales Sugeridos para Adquirir (${current.monthNameEs})`,
            `Recommended New Seasonal SKUs to Onboard (${current.monthNameEn})`,
          )}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {current.newSkuSuggestions.map((idea: any) => (
            <div
              key={idea.sku}
              className="rounded-xl bg-slate-950 border border-amber-500/30 p-4 flex flex-col justify-between gap-3 text-xs"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-3xl">{idea.emoji}</span>
                  <span className="px-2 py-0.5 rounded bg-slate-900 text-amber-300 font-mono text-[10px] font-bold">
                    {idea.deptCode} • {idea.marginPct}% mgn
                  </span>
                </div>
                <div className="font-bold text-white text-sm">
                  {lang === 'es' ? idea.nameEs : idea.nameEn}
                </div>
                <p className="text-[11px] text-slate-400">
                  💡 {lang === 'es' ? idea.reasonEs : idea.reasonEn}
                </p>
                <div className="flex justify-between pt-1 text-[11px]">
                  <span className="text-slate-400">Cost: <strong className="text-white">{formatUsd(idea.cost)}</strong></span>
                  <span className="text-slate-400">Retail: <strong className="text-emerald-400">{formatUsd(idea.price)}</strong></span>
                </div>
              </div>

              {idea.alreadyInCatalog ? (
                <div className="py-2 rounded-lg bg-emerald-500/15 text-emerald-300 font-bold text-center flex items-center justify-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> {t('Ya en Catálogo', 'Added to Catalog')}
                </div>
              ) : (
                !readOnly && (
                  <button
                    disabled={busy}
                    onClick={() => handleOnboardSeasonalSku(idea)}
                    className="w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <PlusCircle className="w-3.5 h-3.5" /> {t('Adquirir y Agregar al Catálogo', 'Onboard to Store Catalog')}
                  </button>
                )
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
