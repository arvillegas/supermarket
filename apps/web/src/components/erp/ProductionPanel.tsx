import { useEffect, useState } from 'react';
import { ChefHat, Flame, Layers, CheckCircle2, AlertTriangle, Plus } from 'lucide-react';
import { formatUsd, round2 } from '@supermercado/shared';
import { apiGet, apiPost } from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';

export function ProductionPanel({
  readOnly,
  onNotify,
}: {
  readOnly?: boolean;
  onNotify?: (msg: string) => void;
}) {
  const { lang, t } = useI18n();
  const { user } = useAuth();
  const [data, setData] = useState<any>(null);
  const [selectedRecipeId, setSelectedRecipeId] = useState('');
  const [multiplier, setMultiplier] = useState('1');
  const [wasteQty, setWasteQty] = useState('0');
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    const res = await apiGet('/production');
    setData(res);
    if (!selectedRecipeId && res.recipes?.[0]) {
      setSelectedRecipeId(res.recipes[0].id);
    }
  };

  useEffect(() => {
    load().catch(console.error);
  }, []);

  if (!data) return <div className="p-6 text-slate-400 text-sm">Loading Internal Production...</div>;

  const activeRecipe = data.recipes.find((r: any) => r.id === selectedRecipeId) || data.recipes[0];
  const multNum = Math.max(0.5, Number(multiplier) || 1);
  const wasteNum = Math.max(0, Number(wasteQty) || 0);
  const plannedQty = activeRecipe ? round2(activeRecipe.yieldQty * multNum) : 0;
  const estGoodQty = Math.max(1, round2(plannedQty - wasteNum));
  const estBatchCost = activeRecipe ? round2(activeRecipe.totalBatchCost * multNum) : 0;
  const estUnitCost = estGoodQty > 0 ? round2(estBatchCost / estGoodQty) : 0;

  const handleRunBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRecipe || readOnly) return;
    setSubmitting(true);
    try {
      const batch = await apiPost('/production/batches', {
        recipeId: activeRecipe.id,
        batchesMultiplier: multNum,
        actualGoodQty: estGoodQty,
        wasteQty: wasteNum,
        producedBy: user?.name || 'Kitchen Lead',
      });
      setWasteQty('0');
      setMultiplier('1');
      await load();
      onNotify?.(
        `🥖 ${batch.batchNumber}: +${batch.actualGoodQty} ${activeRecipe.yieldUnit} ${
          lang === 'es' ? activeRecipe.nameEs : activeRecipe.nameEn
        } → Floor Stock & FEFO Lot ${batch.lotNumber} created!`,
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="text-[11px] uppercase tracking-wider text-slate-400 font-bold">
            {t('Recetas Activas', 'Active Recipes')}
          </div>
          <div className="text-2xl font-black text-amber-400 mt-1">{data.summary.recipeCount}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">{t('Panadería, Deli y Cocina', 'Bakery, Deli & Hot Food')}</div>
        </div>
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="text-[11px] uppercase tracking-wider text-slate-400 font-bold">
            {t('Lotes Producidos', 'Batches Produced')}
          </div>
          <div className="text-2xl font-black text-emerald-400 mt-1">{data.summary.batchCount}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">{t('Con lote FEFO automático', 'Auto FEFO lot generated')}</div>
        </div>
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="text-[11px] uppercase tracking-wider text-slate-400 font-bold">
            {t('Unidades a Piso', 'Units to Floor')}
          </div>
          <div className="text-2xl font-black text-white mt-1">{data.summary.totalGood}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">{t('Listas para POS / Online', 'Ready for POS / Online')}</div>
        </div>
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="text-[11px] uppercase tracking-wider text-slate-400 font-bold">
            {t('Rendimiento Promedio', 'Avg Yield %')}
          </div>
          <div className="text-2xl font-black text-sky-400 mt-1">{data.summary.avgYieldPct}%</div>
          <div className="text-[11px] text-rose-400 mt-0.5">
            {t('Merma acumulada:', 'Total waste:')} {data.summary.totalWaste}
          </div>
        </div>
      </div>

      {/* Execute Production Batch Form */}
      {!readOnly && activeRecipe && (
        <form
          onSubmit={handleRunBatch}
          className="rounded-2xl bg-gradient-to-br from-amber-950/35 via-slate-900 to-slate-900 border border-amber-500/35 p-4 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-black text-white flex items-center gap-2">
                <Flame className="w-4 h-4 text-amber-400" />
                {t(
                  'Ejecutar Lote de Producción Interna (Panadería / Deli / Rostizados)',
                  'Run Internal Production Batch (Bakery / Deli / Hot Food)',
                )}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {t(
                  'Calcula costo de insumos + mano de obra, suma stock directo a piso, crea lote FEFO con caducidad y registra merma si existe.',
                  'Calculates ingredient + labor cost, increments floor stock, generates FEFO lot with expiration, and logs waste automatically.',
                )}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="md:col-span-2">
              <label className="text-[11px] font-bold text-slate-400 block mb-1">
                {t('Receta de Producción', 'Production Recipe')}
              </label>
              <select
                value={selectedRecipeId}
                onChange={(e) => setSelectedRecipeId(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
              >
                {data.recipes.map((r: any) => (
                  <option key={r.id} value={r.id}>
                    [{r.code}] {r.outputProduct.imageEmoji} {lang === 'es' ? r.nameEs : r.nameEn} ({r.yieldQty}{' '}
                    {r.yieldUnit}/lote)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-400 block mb-1">
                {t('Multiplicador de Lotes', 'Batch Multiplier')}
              </label>
              <select
                value={multiplier}
                onChange={(e) => setMultiplier(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
              >
                <option value="0.5">0.5x ({t('Medio lote', 'Half batch')})</option>
                <option value="1">1x ({t('1 lote estándar', '1 standard batch')})</option>
                <option value="2">2x ({t('Lote doble', 'Double batch')})</option>
                <option value="3">3x ({t('Triple producción', 'Triple batch')})</option>
              </select>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-400 block mb-1">
                {t('Merma / Recorte', 'Waste / Trim Qty')}
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={wasteQty}
                onChange={(e) => setWasteQty(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
              />
            </div>
          </div>

          <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap gap-4">
              <div>
                <span className="text-slate-400">{t('Planeado:', 'Planned:')}</span>{' '}
                <strong className="text-white">
                  {plannedQty} {activeRecipe.yieldUnit}
                </strong>
              </div>
              <div>
                <span className="text-slate-400">{t('Producto Bueno a Piso:', 'Good to Floor:')}</span>{' '}
                <strong className="text-emerald-400">
                  +{estGoodQty} {activeRecipe.yieldUnit}
                </strong>
              </div>
              <div>
                <span className="text-slate-400">{t('Costo Total Lote:', 'Batch Cost:')}</span>{' '}
                <strong className="text-amber-300">{formatUsd(estBatchCost)}</strong>
              </div>
              <div>
                <span className="text-slate-400">{t('Costo Unitario Real:', 'Unit Cost:')}</span>{' '}
                <strong className="text-sky-300">{formatUsd(estUnitCost)}</strong>
              </div>
              <div>
                <span className="text-slate-400">{t('Vida Útil FEFO:', 'FEFO Shelf Life:')}</span>{' '}
                <strong className="text-white">
                  {activeRecipe.shelfLifeDays} {t('días', 'days')}
                </strong>
              </div>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {submitting
                ? t('Procesando...', 'Running...')
                : t('Producir Lote y Sumar a Piso', 'Run Batch & Stock Floor')}
            </button>
          </div>
        </form>
      )}

      {/* Recipe Cards */}
      <div>
        <h3 className="text-xs font-black uppercase tracking-wider text-slate-300 mb-2.5 flex items-center gap-1.5">
          <ChefHat className="w-4 h-4 text-amber-400" />
          {t('Catálogo de Recetas y Escandallos (BOM)', 'Production Recipes & Bill of Materials (BOM)')}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {data.recipes.map((r: any) => {
            const marginPct =
              r.outputProduct.price > 0
                ? round2(((r.outputProduct.price - r.unitCostEst) / r.outputProduct.price) * 100)
                : 0;
            return (
              <div
                key={r.id}
                className="rounded-2xl bg-slate-900 border border-slate-800 p-4 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="text-2xl">{r.outputProduct.imageEmoji}</span>
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 font-mono text-[10px] font-bold">
                          {r.code}
                        </span>
                        <span className="text-[10px] text-slate-400 uppercase font-bold">{r.departmentCode}</span>
                      </div>
                      <h4 className="text-sm font-black text-white mt-0.5">
                        {lang === 'es' ? r.nameEs : r.nameEn}
                      </h4>
                      <div className="text-[11px] text-slate-400">
                        {t('Produce:', 'Yields:')} <strong className="text-white">{r.yieldQty} {r.yieldUnit}</strong> •{' '}
                        {t('Stock en piso actual:', 'Current floor stock:')}{' '}
                        <strong className="text-emerald-400">{r.outputProduct.stockFloor}</strong>
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-bold text-slate-400">{t('Costo/u', 'Est. Cost/u')}</div>
                    <div className="text-sm font-black text-amber-400">{formatUsd(r.unitCostEst)}</div>
                    <div className="text-[10px] text-emerald-400 font-bold">
                      PVP {formatUsd(r.outputProduct.price)} ({marginPct}%)
                    </div>
                  </div>
                </div>

                {/* Ingredients list */}
                <div className="rounded-xl bg-slate-950/70 border border-slate-800/80 p-2.5 space-y-1">
                  <div className="text-[10px] font-bold uppercase text-slate-400">
                    {t('Insumos por Lote', 'Ingredients per Batch')} ({formatUsd(r.ingredientCostPerBatch)} +{' '}
                    {formatUsd(r.laborCostPerBatch)} {t('mano de obra', 'labor')})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {r.ingredients.map((ing: any, idx: number) => (
                      <span
                        key={idx}
                        className="px-2 py-0.5 rounded-lg bg-slate-900 border border-slate-800 text-[11px] text-slate-300"
                      >
                        {ing.name}: <strong className="text-white">{ing.qty}</strong> ({formatUsd(ing.cost)})
                      </span>
                    ))}
                  </div>
                </div>

                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => setSelectedRecipeId(r.id)}
                    className={`w-full py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                      selectedRecipeId === r.id
                        ? 'bg-amber-500/20 border border-amber-500/50 text-amber-200'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                    }`}
                  >
                    {selectedRecipeId === r.id
                      ? t('✓ Seleccionada arriba para producir', '✓ Selected above for production')
                      : t('Seleccionar esta receta', 'Select this recipe')}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Recent Production Batches */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
        <h3 className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
          <Layers className="w-4 h-4 text-emerald-400" />
          {t('Historial de Lotes Producidos (Kardex + Lotes FEFO)', 'Completed Production Batches (Kardex + FEFO Lots)')}
        </h3>
        <div className="space-y-2">
          {data.batches.map((b: any) => (
            <div
              key={b.id}
              className="rounded-xl bg-slate-950/75 border border-slate-800 p-3 flex flex-wrap items-center justify-between gap-3 text-xs"
            >
              <div className="flex items-center gap-2.5">
                <span className="text-xl">{b.recipe.outputProduct.imageEmoji}</span>
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono font-black text-amber-300">{b.batchNumber}</span>
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> {b.status}
                    </span>
                    <span className="font-mono text-[10px] text-sky-300">FEFO: {b.lotNumber}</span>
                  </div>
                  <div className="font-bold text-white mt-0.5">
                    {lang === 'es' ? b.recipe.nameEs : b.recipe.nameEn} ({b.batchesMultiplier}x)
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {t('Responsable:', 'By:')} {b.producedBy} • {t('Caduca:', 'Exp:')}{' '}
                    {new Date(b.expiresAt).toLocaleDateString()}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-right">
                <div>
                  <div className="text-[10px] text-slate-400">{t('A Piso', 'Good Qty')}</div>
                  <div className="font-black text-emerald-400">
                    +{b.actualGoodQty} {b.recipe.yieldUnit}
                  </div>
                </div>
                {b.wasteQty > 0 && (
                  <div>
                    <div className="text-[10px] text-rose-400 flex items-center gap-0.5">
                      <AlertTriangle className="w-3 h-3" /> {t('Merma', 'Waste')}
                    </div>
                    <div className="font-black text-rose-400">-{b.wasteQty}</div>
                  </div>
                )}
                <div>
                  <div className="text-[10px] text-slate-400">{t('Costo Unit.', 'Unit Cost')}</div>
                  <div className="font-black text-white">{formatUsd(b.unitCostActual)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">{t('Costo Lote', 'Total')}</div>
                  <div className="font-black text-amber-300">{formatUsd(b.totalBatchCost)}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
