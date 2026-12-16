import { useState } from 'react';
import { apiPatch, apiPost } from '../../lib/api';
import { useI18n } from '../../lib/i18n';

export function ProductFormModal({
  product,
  departments,
  onClose,
  onSaved,
}: {
  product?: any;
  departments: any[];
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const { t } = useI18n();
  const [sku, setSku] = useState(product?.sku || `SKU-${Date.now().toString().slice(-4)}`);
  const [upc, setUpc] = useState(product?.upc || `099887${Date.now().toString().slice(-6)}`);
  const [scalePlu, setScalePlu] = useState(product?.scalePlu || '');
  const [nameEn, setNameEn] = useState(product?.nameEn || '');
  const [nameEs, setNameEs] = useState(product?.nameEs || '');
  const [departmentId, setDepartmentId] = useState(product?.departmentId || departments[0]?.id || '');
  const [price, setPrice] = useState(String(product?.price ?? '4.99'));
  const [cost, setCost] = useState(String(product?.cost ?? '2.80'));
  const [unitType, setUnitType] = useState(product?.unitType || 'EACH');
  const [taxable, setTaxable] = useState(Boolean(product?.taxable));
  const [snapEligible, setSnapEligible] = useState(product ? Boolean(product.snapEligible) : true);
  const [ageRestricted, setAgeRestricted] = useState(Number(product?.ageRestricted || 0));
  const [aisle, setAisle] = useState(product?.aisle || 'Aisle 1');
  const [stockFloor, setStockFloor] = useState(String(product?.stockFloor ?? '15'));
  const [stockBackroom, setStockBackroom] = useState(String(product?.stockBackroom ?? '25'));
  const [reorderPoint, setReorderPoint] = useState(String(product?.reorderPoint ?? '10'));
  const [imageEmoji, setImageEmoji] = useState(product?.imageEmoji || '🛒');
  const [promoType, setPromoType] = useState(product?.promoType || 'NONE');
  const [promoValue, setPromoValue] = useState(product?.promoValue ? String(product.promoValue) : '');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      sku,
      upc,
      scalePlu: scalePlu || null,
      nameEn,
      nameEs: nameEs || nameEn,
      departmentId,
      price: Number(price),
      cost: Number(cost),
      unitType,
      taxable,
      snapEligible,
      ageRestricted,
      aisle,
      stockFloor: Number(stockFloor),
      stockBackroom: Number(stockBackroom),
      reorderPoint: Number(reorderPoint),
      imageEmoji,
      promoType,
      promoValue: promoValue ? Number(promoValue) : null,
      promoLabelEn: promoType === 'PERCENT_OFF' ? `${promoValue}% OFF` : promoType === 'BOGO' ? 'Buy 1 Get 1' : null,
      promoLabelEs: promoType === 'PERCENT_OFF' ? `${promoValue}% DESC` : promoType === 'BOGO' ? '2x1 Promo' : null,
    };

    if (product) {
      await apiPatch(`/products/${product.id}`, payload);
      onSaved(`✅ Product "${nameEn}" updated.`);
    } else {
      await apiPost('/products', payload);
      onSaved(`✅ Product "${nameEn}" added to catalog.`);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg w-full p-5 space-y-3 text-xs max-h-[90vh] overflow-y-auto"
      >
        <div className="flex justify-between items-center">
          <h3 className="font-bold text-white text-sm">
            {product ? t('Editar Producto', 'Edit Product') : t('Nuevo Producto en Catálogo', 'Add New Product')}
          </h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">✕</button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <input required value={sku} onChange={(e) => setSku(e.target.value)} placeholder="SKU" className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono" />
          <input required value={upc} onChange={(e) => setUpc(e.target.value)} placeholder="UPC-A (12 digits)" className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono" />
          <input value={scalePlu} onChange={(e) => setScalePlu(e.target.value)} placeholder="Scale PLU (5d)" className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input required value={nameEn} onChange={(e) => setNameEn(e.target.value)} placeholder="Product Name (English)" className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
          <input value={nameEs} onChange={(e) => setNameEs(e.target.value)} placeholder="Nombre (Español)" className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} className="col-span-2 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white">
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.nameEs} / {d.nameEn}</option>
            ))}
          </select>
          <input value={aisle} onChange={(e) => setAisle(e.target.value)} placeholder="Aisle" className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
          <input value={imageEmoji} onChange={(e) => setImageEmoji(e.target.value)} placeholder="Emoji" className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-center text-base text-white" />
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="text-[10px] text-slate-400">Price USD</label>
            <input required type="number" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
          </div>
          <div>
            <label className="text-[10px] text-slate-400">Cost USD</label>
            <input required type="number" step="0.01" value={cost} onChange={(e) => setCost(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
          </div>
          <div>
            <label className="text-[10px] text-slate-400">Unit</label>
            <select value={unitType} onChange={(e) => setUnitType(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white">
              <option value="EACH">EACH</option>
              <option value="LB">LB (Weighted)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="text-[10px] text-slate-400">{t('Stock Piso', 'Floor Stock')}</label>
            <input type="number" step="0.1" value={stockFloor} onChange={(e) => setStockFloor(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
          </div>
          <div>
            <label className="text-[10px] text-slate-400">{t('Stock Bodega', 'Backroom')}</label>
            <input type="number" step="0.1" value={stockBackroom} onChange={(e) => setStockBackroom(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
          </div>
          <div>
            <label className="text-[10px] text-slate-400">{t('Alerta Mínimo', 'Reorder Alert')}</label>
            <input type="number" value={reorderPoint} onChange={(e) => setReorderPoint(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <select value={promoType} onChange={(e) => setPromoType(e.target.value)} className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white">
            <option value="NONE">No Promo</option>
            <option value="PERCENT_OFF">% Off</option>
            <option value="BOGO">BOGO (2x1)</option>
            <option value="CLEARANCE">Clearance</option>
          </select>
          <input type="number" value={promoValue} onChange={(e) => setPromoValue(e.target.value)} placeholder="Promo Value (e.g. 15)" className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
        </div>

        <div className="flex flex-wrap gap-4 pt-1 text-slate-200">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={taxable} onChange={(e) => setTaxable(e.target.checked)} />
            US Sales Tax (8.25%)
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={snapEligible} onChange={(e) => setSnapEligible(e.target.checked)} />
            EBT / SNAP Eligible
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={ageRestricted >= 21} onChange={(e) => setAgeRestricted(e.target.checked ? 21 : 0)} />
            21+ ID Required
          </label>
        </div>

        <button className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-bold text-white cursor-pointer">
          {t('Guardar Producto', 'Save Product')}
        </button>
      </form>
    </div>
  );
}
