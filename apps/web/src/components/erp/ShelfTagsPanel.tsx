import { useEffect, useState } from 'react';
import { Printer, Tag, CheckCircle2, Plus } from 'lucide-react';
import { formatUsd } from '@supermercado/shared';
import { apiGet, apiPost } from '../../lib/api';
import { useI18n } from '../../lib/i18n';

export function ShelfTagsPanel({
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
  const [prodId, setProdId] = useState(products[0]?.id || '');
  const [tagType, setTagType] = useState('PROMO_YELLOW');

  const load = () => apiGet('/shelf-tags').then(setData).catch(console.error);
  useEffect(() => {
    load();
  }, []);

  const handleQueue = async () => {
    await apiPost('/shelf-tags', { productId: prodId, tagType });
    onNotify('🏷️ Shelf tag added to print queue.');
    load();
  };

  const handlePrintBatch = async () => {
    const res = await apiPost('/shelf-tags/print-all', {});
    onNotify(`🖨️ Marked ${res.printedCount} shelf tags as PRINTED (Weights & Measures verified).`);
    load();
    window.print();
  };

  if (!data) return <div className="p-8 text-center text-xs text-slate-400">Loading Shelf Tag Queue...</div>;

  const pending = data.tags.filter((x: any) => x.status === 'PENDING');
  const printed = data.tags.filter((x: any) => x.status === 'PRINTED');

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-black text-white flex items-center gap-2">
            <Tag className="w-5 h-5 text-amber-400" />
            {t('Cola de Etiquetas de Anaquel (Precios y Ofertas)', 'Shelf Tag Print Queue (US Scanner Accuracy)')}
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {t(
              'Se generan automáticamente al cambiar precios, activar ofertas (Amarilla) o liquidaciones por caducidad (Roja).',
              'Auto-generated on price changes, Weekly Ad offers (Yellow), or expiry clearance (Red).',
            )}
          </p>
        </div>

        {!readOnly && (
          <div className="flex flex-wrap items-center gap-2">
            <select value={prodId} onChange={(e) => setProdId(e.target.value)} className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white max-w-[200px]">
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.imageEmoji} {p.nameEn}</option>
              ))}
            </select>
            <select value={tagType} onChange={(e) => setTagType(e.target.value)} className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white">
              <option value="PROMO_YELLOW">{t('Amarilla Oferta', 'Yellow Promo')}</option>
              <option value="CLEARANCE_RED">{t('Roja Liquidación', 'Red Clearance')}</option>
              <option value="REGULAR_WHITE">{t('Blanca Regular', 'White Regular')}</option>
            </select>
            <button onClick={handleQueue} className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white flex items-center gap-1 cursor-pointer">
              <Plus className="w-3.5 h-3.5" /> {t('Encolar', 'Queue')}
            </button>
            <button
              disabled={pending.length === 0}
              onClick={handlePrintBatch}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" /> {t(`Imprimir Lote (${pending.length})`, `Print Batch (${pending.length})`)}
            </button>
          </div>
        )}
      </div>

      {/* Visual Printable Shelf Tags Preview */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-amber-300">
          {t('Pendientes de Imprimir y Colocar en Anaquel', 'Pending Shelf Tags to Print')} ({pending.length})
        </h3>
        {pending.length === 0 ? (
          <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-6 text-center text-xs text-emerald-300 flex items-center justify-center gap-2">
            <CheckCircle2 className="w-5 h-5" /> {t('Todas las etiquetas de precio están al día en anaquel.', 'All shelf tags are printed and synced with POS prices.')}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {pending.map((tag: any) => {
              const isYellow = tag.tagType === 'PROMO_YELLOW';
              const isRed = tag.tagType === 'CLEARANCE_RED';
              return (
                <div
                  key={tag.id}
                  className={`rounded-xl p-4 border-4 shadow-xl font-sans ${
                    isYellow
                      ? 'bg-amber-300 text-slate-950 border-amber-500'
                      : isRed
                        ? 'bg-rose-600 text-white border-rose-300'
                        : 'bg-white text-slate-950 border-slate-300'
                  }`}
                >
                  <div className="flex justify-between items-center text-[10px] font-black uppercase tracking-wider border-b border-current/20 pb-1">
                    <span>{tag.promoText || tag.tagType}</span>
                    <span>{tag.product.aisle}</span>
                  </div>
                  <div className="font-black text-sm mt-2 leading-tight">
                    {lang === 'es' ? tag.product.nameEs : tag.product.nameEn}
                  </div>
                  <div className="flex items-end justify-between mt-3">
                    <div className="font-mono text-[10px] opacity-80">
                      <div>SKU {tag.product.sku}</div>
                      <div>UPC {tag.product.upc}</div>
                      {tag.oldPrice && tag.oldPrice !== tag.newPrice && (
                        <div className="line-through font-bold">WAS {formatUsd(tag.oldPrice)}</div>
                      )}
                    </div>
                    <div className="text-3xl font-black tracking-tight">
                      {formatUsd(tag.newPrice)}
                      {tag.product.unitType === 'LB' && <span className="text-xs font-bold">/lb</span>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {printed.length > 0 && (
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-2">
          <h3 className="text-xs font-bold text-slate-400 uppercase">{t('Impresas Recientemente', 'Recently Printed')} ({printed.length})</h3>
          <div className="flex flex-wrap gap-2">
            {printed.slice(0, 12).map((tag: any) => (
              <span key={tag.id} className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-slate-300">
                ✓ {tag.product.nameEn} ({formatUsd(tag.newPrice)})
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
