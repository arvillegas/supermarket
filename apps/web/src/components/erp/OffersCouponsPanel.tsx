import { useEffect, useState } from 'react';
import { Sparkles, Ticket, Plus, Power, Calendar } from 'lucide-react';
import { formatUsd } from '@supermercado/shared';
import { apiGet, apiPatch, apiPost } from '../../lib/api';
import { useI18n } from '../../lib/i18n';

export function OffersCouponsPanel({
  products,
  departments,
  readOnly = false,
  onNotify,
}: {
  products: any[];
  departments: any[];
  readOnly?: boolean;
  onNotify: (msg: string) => void;
}) {
  const { lang, t } = useI18n();
  const [data, setData] = useState<any>(null);

  // Offer Form
  const [titleEn, setTitleEn] = useState('');
  const [titleEs, setTitleEs] = useState('');
  const [scope, setScope] = useState<'PRODUCT' | 'DEPARTMENT'>('PRODUCT');
  const [productId, setProductId] = useState(products[0]?.id || '');
  const [departmentId, setDepartmentId] = useState(departments[0]?.id || '');
  const [promoType, setPromoType] = useState('PERCENT_OFF');
  const [promoValue, setPromoValue] = useState('20');
  const [membersOnly, setMembersOnly] = useState(false);

  // Coupon Form
  const [cpnCode, setCpnCode] = useState('');
  const [cpnTitle, setCpnTitle] = useState('');
  const [cpnType, setCpnType] = useState('FIXED_USD');
  const [cpnValue, setCpnValue] = useState('5');
  const [cpnMin, setCpnMin] = useState('30');

  const load = () => apiGet('/offers').then(setData).catch(console.error);
  useEffect(() => {
    load();
  }, []);

  const createOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiPost('/offers', {
      titleEn,
      titleEs: titleEs || titleEn,
      badgeText: membersOnly ? 'MEMBERS ONLY' : promoType === 'BOGO' ? 'BOGO' : `${promoValue}% OFF`,
      scope,
      productId,
      departmentId,
      promoType,
      promoValue: promoType === 'BOGO' ? null : Number(promoValue),
      membersOnly,
    });
    setTitleEn('');
    setTitleEs('');
    onNotify('🏷️ Weekly Ad offer created & yellow shelf tags queued automatically!');
    load();
  };

  const toggleOffer = async (id: string) => {
    await apiPatch(`/offers/${id}/toggle`);
    load();
  };

  const createCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiPost('/coupons', {
      code: cpnCode,
      titleEn: cpnTitle,
      titleEs: cpnTitle,
      discountType: cpnType,
      discountValue: Number(cpnValue),
      minPurchaseUsd: Number(cpnMin),
    });
    setCpnCode('');
    setCpnTitle('');
    onNotify(`🎟️ Digital Coupon ${cpnCode.toUpperCase()} published to Rewards Wallet!`);
    load();
  };

  if (!data) return <div className="p-8 text-center text-xs text-slate-400">Loading Offers & Coupons...</div>;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Campaigns List */}
        <div className={`${readOnly ? 'lg:col-span-12' : 'lg:col-span-8'} rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3`}>
          <h2 className="text-sm font-black text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400" />
            {t('Campañas de Ofertas y Folleto Semanal (Weekly Ad)', 'Offer Campaigns & Digital Weekly Ad')}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {data.campaigns.map((c: any) => (
              <div
                key={c.id}
                className={`rounded-xl p-3.5 border text-xs space-y-2 ${
                  c.active ? 'bg-slate-950 border-amber-500/40' : 'bg-slate-950/50 border-slate-800 opacity-60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2 py-0.5 rounded bg-amber-500 text-slate-950 font-black text-[10px]">
                    {c.badgeText}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {c.membersOnly && (
                      <span className="px-1.5 py-0.5 rounded bg-pink-500/20 text-pink-300 text-[9px] font-bold">MEMBERS</span>
                    )}
                    {!readOnly && (
                      <button
                        onClick={() => toggleOffer(c.id)}
                        className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                        title="Toggle Active"
                      >
                        <Power className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="font-bold text-white text-sm">{lang === 'es' ? c.titleEs : c.titleEn}</div>
                <div className="text-[11px] text-slate-400 flex items-center gap-1">
                  <Calendar className="w-3 h-3" /> {new Date(c.startsAt).toLocaleDateString()} → {new Date(c.endsAt).toLocaleDateString()}
                </div>
                <div className="text-[10px] text-emerald-400">
                  {c.product ? `${c.product.imageEmoji} ${c.product.nameEn}` : c.department ? `Depto: ${c.department.nameEs}` : 'Storewide'}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Create Offer Form */}
        {!readOnly && (
          <form onSubmit={createOffer} className="lg:col-span-4 rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3 text-xs">
            <h3 className="font-bold text-white text-sm flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-emerald-400" /> {t('Nueva Oferta Semanal', 'Create Weekly Ad Offer')}
            </h3>
            <input required value={titleEn} onChange={(e) => setTitleEn(e.target.value)} placeholder="Title (EN) e.g. Weekend Coffee 20% Off" className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
            <input value={titleEs} onChange={(e) => setTitleEs(e.target.value)} placeholder="Título (ES) ej. Café 20% Fin de Semana" className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
            <div className="grid grid-cols-2 gap-2">
              <select value={scope} onChange={(e) => setScope(e.target.value as any)} className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white">
                <option value="PRODUCT">{t('Por Producto', 'By Product')}</option>
                <option value="DEPARTMENT">{t('Por Depto', 'By Department')}</option>
              </select>
              <select value={promoType} onChange={(e) => setPromoType(e.target.value)} className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white">
                <option value="PERCENT_OFF">% OFF</option>
                <option value="BOGO">BOGO (2x1)</option>
                <option value="BUNDLE_2_FOR">2 for $X</option>
              </select>
            </div>
            {scope === 'PRODUCT' ? (
              <select value={productId} onChange={(e) => setProductId(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white">
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.imageEmoji} {p.nameEn}</option>
                ))}
              </select>
            ) : (
              <select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white">
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.nameEs} / {d.nameEn}</option>
                ))}
              </select>
            )}
            {promoType !== 'BOGO' && (
              <input type="number" step="0.5" value={promoValue} onChange={(e) => setPromoValue(e.target.value)} placeholder="Value (e.g. 20 or 3.00)" className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
            )}
            <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
              <input type="checkbox" checked={membersOnly} onChange={(e) => setMembersOnly(e.target.checked)} />
              {t('Exclusivo Clientes Registrados (Rewards)', 'Registered Members Only')}
            </label>
            <button className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black cursor-pointer">
              {t('Publicar Oferta y Encolar Etiqueta Amarilla', 'Publish Offer & Queue Yellow Shelf Tag')}
            </button>
          </form>
        )}
      </div>

      {/* Digital Coupons Section */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className={`${readOnly ? 'lg:col-span-12' : 'lg:col-span-8'} rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3`}>
          <h2 className="text-sm font-black text-white flex items-center gap-2">
            <Ticket className="w-4 h-4 text-pink-400" />
            {t('Cupones Digitales (Clip-to-Wallet)', 'Digital Coupons (Clip-to-Wallet)')}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {data.coupons.map((cp: any) => (
              <div key={cp.id} className="rounded-xl bg-slate-950 border border-dashed border-pink-500/50 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between items-center">
                  <span className="font-mono font-black text-pink-300 text-sm">{cp.code}</span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-pink-500/20 text-pink-200 font-bold">
                    {cp.discountType === 'PERCENT_OFF' ? `${cp.discountValue}% OFF` : `${formatUsd(cp.discountValue)} OFF`}
                  </span>
                </div>
                <div className="font-bold text-white">{lang === 'es' ? cp.titleEs : cp.titleEn}</div>
                <div className="text-[10px] text-slate-400">
                  Min: {formatUsd(cp.minPurchaseUsd)} • Exp: {new Date(cp.expiresAt).toLocaleDateString()}
                </div>
              </div>
            ))}
          </div>
        </div>

        {!readOnly && (
          <form onSubmit={createCoupon} className="lg:col-span-4 rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3 text-xs">
            <h3 className="font-bold text-white text-sm">{t('Nuevo Cupón Digital', 'Create Digital Coupon')}</h3>
            <input required value={cpnCode} onChange={(e) => setCpnCode(e.target.value)} placeholder="Code e.g. WEEKEND10" className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono uppercase" />
            <input required value={cpnTitle} onChange={(e) => setCpnTitle(e.target.value)} placeholder="Description e.g. $10 Off $60+" className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
            <div className="grid grid-cols-3 gap-2">
              <select value={cpnType} onChange={(e) => setCpnType(e.target.value)} className="bg-slate-950 border border-slate-700 rounded-xl px-2 py-2 text-white">
                <option value="FIXED_USD">$ USD</option>
                <option value="PERCENT_OFF">% OFF</option>
              </select>
              <input type="number" value={cpnValue} onChange={(e) => setCpnValue(e.target.value)} placeholder="Val" className="bg-slate-950 border border-slate-700 rounded-xl px-2 py-2 text-white" />
              <input type="number" value={cpnMin} onChange={(e) => setCpnMin(e.target.value)} placeholder="Min $" className="bg-slate-950 border border-slate-700 rounded-xl px-2 py-2 text-white" />
            </div>
            <button className="w-full py-2.5 rounded-xl bg-pink-600 hover:bg-pink-500 text-white font-bold cursor-pointer">
              {t('Crear Cupón Digital', 'Publish Coupon')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
