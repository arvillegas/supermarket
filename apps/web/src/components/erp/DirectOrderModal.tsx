import { useState } from 'react';
import { Plus, Trash2, Send, AlertTriangle } from 'lucide-react';
import { formatUsd, round2 } from '@supermercado/shared';
import { apiPost } from '../../lib/api';
import { useI18n } from '../../lib/i18n';

export function DirectOrderModal({
  suppliers,
  products,
  onClose,
  onCreated,
}: {
  suppliers: any[];
  products: any[];
  onClose: () => void;
  onCreated: (msg: string) => void;
}) {
  const { lang, t } = useI18n();
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id || '');
  const [expectedDays, setExpectedDays] = useState('2');
  const [pickProdId, setPickProdId] = useState(products[0]?.id || '');
  const [pickQty, setPickQty] = useState('24');
  const [lines, setLines] = useState<Array<{ product: any; orderedQty: number; unitCost: number }>>([]);
  const [busy, setBusy] = useState(false);

  const selectedSupplier = suppliers.find((s) => s.id === supplierId);

  const addLine = () => {
    const prod = products.find((p) => p.id === pickProdId);
    if (!prod) return;
    const qty = Math.max(1, Number(pickQty || 1));
    setLines((prev) => {
      const exists = prev.findIndex((l) => l.product.id === prod.id);
      if (exists >= 0) {
        const copy = [...prev];
        copy[exists] = { ...copy[exists], orderedQty: copy[exists].orderedQty + qty };
        return copy;
      }
      return [...prev, { product: prod, orderedQty: qty, unitCost: prod.cost }];
    });
  };

  const loadLowStockItems = () => {
    const low = products.filter((p) => p.stockFloor + p.stockBackroom <= p.reorderPoint * 1.5);
    if (low.length === 0) return;
    setLines(
      low.map((p) => ({
        product: p,
        orderedQty: Math.max(20, p.reorderPoint * 2),
        unitCost: p.cost,
      })),
    );
  };

  const totalCost = round2(lines.reduce((a, l) => a + l.orderedQty * l.unitCost, 0));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierId || lines.length === 0) return;
    setBusy(true);
    try {
      const po = await apiPost('/purchase-orders', {
        supplierId,
        expectedDays: Number(expectedDays || 2),
        items: lines.map((l) => ({
          productId: l.product.id,
          orderedQty: l.orderedQty,
          unitCost: l.unitCost,
        })),
      });
      onCreated(
        `🚚 Direct Purchase Order ${po.poNumber} sent to ${po.supplier.name} (${lines.length} SKUs • ${formatUsd(po.totalCost)}). Ready for Blind Dock Receiving!`,
      );
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-slate-900 border border-emerald-500/40 rounded-2xl max-w-2xl w-full p-5 space-y-4 text-xs max-h-[90vh] overflow-y-auto"
      >
        <div className="flex justify-between items-center">
          <h3 className="font-black text-white text-base">
            {t('Pedido Directo a Proveedor (Orden de Compra)', 'Direct Supplier Purchase Order')}
          </h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">✕</button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="sm:col-span-2">
            <label className="text-[10px] text-slate-400">{t('Proveedor', 'Supplier')}</label>
            <select
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
            >
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.paymentTerms} • {s.leadTimeDays}d)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[10px] text-slate-400">{t('Entrega estimada (días)', 'ETA (days)')}</label>
            <input
              type="number"
              min="1"
              value={expectedDays}
              onChange={(e) => setExpectedDays(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
            />
          </div>
        </div>

        {selectedSupplier && (
          <div className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-[11px] text-slate-300 flex flex-wrap justify-between gap-2">
            <span>📧 {selectedSupplier.email} • 📞 {selectedSupplier.phone}</span>
            <span className="text-emerald-400 font-bold">Terms: {selectedSupplier.paymentTerms}</span>
          </div>
        )}

        {/* Product Picker Row */}
        <div className="flex flex-wrap gap-2 items-end bg-slate-950/70 p-3 rounded-xl border border-slate-800">
          <div className="flex-1 min-w-[180px]">
            <label className="text-[10px] text-slate-400">{t('Agregar Producto', 'Add Product')}</label>
            <select
              value={pickProdId}
              onChange={(e) => setPickProdId(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.imageEmoji} {lang === 'es' ? p.nameEs : p.nameEn} (Cost {formatUsd(p.cost)} • Stock {p.stockFloor + p.stockBackroom})
                </option>
              ))}
            </select>
          </div>
          <div className="w-20">
            <label className="text-[10px] text-slate-400">Qty</label>
            <input
              type="number"
              min="1"
              value={pickQty}
              onChange={(e) => setPickQty(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-white"
            />
          </div>
          <button
            type="button"
            onClick={addLine}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> {t('Agregar', 'Add')}
          </button>
          <button
            type="button"
            onClick={loadLowStockItems}
            className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-500/40 text-amber-200 font-bold flex items-center gap-1 cursor-pointer"
          >
            <AlertTriangle className="w-3.5 h-3.5" /> {t('Cargar Faltantes', 'Auto-Load Low Stock')}
          </button>
        </div>

        {/* Lines */}
        <div className="divide-y divide-slate-800 border border-slate-800 rounded-xl bg-slate-950 max-h-56 overflow-y-auto">
          {lines.length === 0 ? (
            <div className="p-6 text-center text-slate-500">
              {t('Agrega productos arriba o usa "Cargar Faltantes".', 'Add products above or click "Auto-Load Low Stock".')}
            </div>
          ) : (
            lines.map((l, idx) => (
              <div key={l.product.id} className="p-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-white truncate">
                    {l.product.imageEmoji} {lang === 'es' ? l.product.nameEs : l.product.nameEn}
                  </div>
                  <div className="text-[10px] text-slate-400">Unit Cost: {formatUsd(l.unitCost)}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    type="number"
                    min="1"
                    value={l.orderedQty}
                    onChange={(e) => {
                      const copy = [...lines];
                      copy[idx] = { ...copy[idx], orderedQty: Math.max(1, Number(e.target.value)) };
                      setLines(copy);
                    }}
                    className="w-16 bg-slate-900 border border-slate-700 rounded px-2 py-1 text-white text-center"
                  />
                  <span className="font-bold text-emerald-400 w-20 text-right">
                    {formatUsd(l.orderedQty * l.unitCost)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setLines(lines.filter((_, i) => i !== idx))}
                    className="p-1 rounded bg-slate-800 hover:bg-rose-600/40 text-rose-300 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-800">
          <div className="text-sm font-black text-white">
            Total PO: <span className="text-emerald-400 text-lg">{formatUsd(totalCost)}</span>
          </div>
          <button
            disabled={busy || lines.length === 0}
            className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-black flex items-center gap-1.5 cursor-pointer"
          >
            <Send className="w-4 h-4" /> {t('Enviar Pedido Directo al Proveedor', 'Send Direct PO to Supplier')}
          </button>
        </div>
      </form>
    </div>
  );
}
