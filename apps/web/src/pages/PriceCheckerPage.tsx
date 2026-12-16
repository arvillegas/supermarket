import { useEffect, useMemo, useState } from 'react';
import { ScanBarcode, MapPin, Sparkles, BellRing, CheckCircle2, Tag } from 'lucide-react';
import { formatUsd } from '@supermercado/shared';
import { apiGet, apiPost } from '../lib/api';
import { useI18n } from '../lib/i18n';

export function PriceCheckerPage() {
  const { lang, t } = useI18n();
  const [bootstrap, setBootstrap] = useState<any>(null);
  const [selectedKioskId, setSelectedKioskId] = useState('');
  const [barcode, setBarcode] = useState('');
  const [scanned, setScanned] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [assistSent, setAssistSent] = useState(false);

  useEffect(() => {
    apiGet('/bootstrap').then((b) => {
      setBootstrap(b);
      const kiosks = b.terminals.filter((x: any) => x.type === 'PRICE_CHECKER');
      if (kiosks[0]) setSelectedKioskId(kiosks[0].id);
      // Preload a featured promo item for instant visual appeal
      const featured = b.products.find((p: any) => p.promoType !== 'NONE') || b.products[0];
      if (featured) setScanned({ product: featured, isScaleItem: false, quantity: 1 });
    });
  }, []);

  const kiosks = useMemo(
    () => bootstrap?.terminals.filter((x: any) => x.type === 'PRICE_CHECKER') || [],
    [bootstrap],
  );
  const currentKiosk = kiosks.find((k: any) => k.id === selectedKioskId);

  const lookup = async (code: string) => {
    setError(null);
    setAssistSent(false);
    try {
      const res = await apiPost('/pos/scan', { barcode: code });
      setScanned(res);
      setBarcode('');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleCallAssociate = async () => {
    if (!selectedKioskId) return;
    await apiPost('/kiosk/assist', {
      terminalId: selectedKioskId,
      aisle: currentKiosk?.aisleLocation || 'Aisle',
      productName: scanned?.product?.nameEn,
    });
    setAssistSent(true);
  };

  if (!bootstrap) return <div className="p-8 text-center text-slate-400">Loading Price Checker...</div>;

  const p = scanned?.product;

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Kiosk selector bar */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Tag className="w-5 h-5 text-violet-400" />
          <span className="font-bold text-white text-sm">
            {t('Consultores de Precios en Pasillo (3 Kioscos)', 'Aisle Price Checker Kiosks (3 Units)')}
          </span>
        </div>
        <div className="flex gap-1.5">
          {kiosks.map((k: any) => (
            <button
              key={k.id}
              onClick={() => setSelectedKioskId(k.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                selectedKioskId === k.id
                  ? 'bg-violet-500 text-white'
                  : 'bg-slate-950 text-slate-300 border border-slate-700'
              }`}
            >
              {k.code}
            </button>
          ))}
        </div>
      </div>

      {/* Main Kiosk Screen */}
      <div className="rounded-3xl bg-gradient-to-b from-slate-900 to-slate-950 border-2 border-violet-500/40 p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span>📍 {currentKiosk?.name} — {currentKiosk?.aisleLocation}</span>
          <span className="text-emerald-400 font-semibold">● {t('Precio en tiempo real', 'Live Store Price')}</span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (barcode.trim()) lookup(barcode.trim());
          }}
          className="flex gap-2"
        >
          <div className="relative flex-1">
            <ScanBarcode className="w-5 h-5 text-violet-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              placeholder={t('Escanea o escribe el código UPC del artículo...', 'Scan or enter product UPC barcode...')}
              className="w-full bg-slate-950 border border-slate-700 focus:border-violet-500 rounded-2xl pl-11 pr-4 py-3.5 text-base text-white outline-none"
            />
          </div>
          <button className="px-6 py-3.5 rounded-2xl bg-violet-600 hover:bg-violet-500 font-bold text-sm text-white cursor-pointer">
            {t('Consultar', 'Check')}
          </button>
        </form>

        {error && (
          <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-4 py-3 text-sm text-rose-200">{error}</div>
        )}

        {p && (
          <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-6 flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="space-y-2 text-center md:text-left">
              <div className="text-5xl">{p.imageEmoji}</div>
              <div className="text-xs uppercase tracking-wider text-violet-300 font-bold">
                {lang === 'es' ? p.department?.nameEs : p.department?.nameEn} • UPC {p.upc}
              </div>
              <h2 className="text-2xl sm:text-3xl font-black text-white">
                {lang === 'es' ? p.nameEs : p.nameEn}
              </h2>
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 pt-1">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 text-xs text-slate-200">
                  <MapPin className="w-3.5 h-3.5 text-violet-400" /> {p.aisle} ({p.standCode || 'Main'})
                </span>
                {p.snapEligible && (
                  <span className="px-2.5 py-1 rounded-lg bg-sky-500/20 text-sky-300 text-xs font-bold">
                    ✓ EBT / SNAP Eligible
                  </span>
                )}
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 text-xs font-semibold">
                  {t('En piso', 'On floor')}: {p.stockFloor} | {t('Bodega', 'Backroom')}: {p.stockBackroom}
                </span>
              </div>
            </div>

            <div className="text-center md:text-right shrink-0 space-y-2">
              <div className="text-5xl sm:text-6xl font-black text-emerald-400 tracking-tight">
                {formatUsd(p.price)}
                {p.unitType === 'LB' && <span className="text-xl text-slate-400">/lb</span>}
              </div>
              {p.promoType !== 'NONE' && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-500/50 text-amber-300 text-sm font-black">
                  <Sparkles className="w-4 h-4" />
                  {lang === 'es' ? p.promoLabelEs : p.promoLabelEn}
                </div>
              )}
              <div className="text-xs text-slate-400">
                {p.taxable ? t('+ Impuesto estatal aplicable', '+ Applicable US Sales Tax') : t('Exento de impuesto (Grocery)', 'Tax-Exempt Grocery')}
              </div>
            </div>
          </div>
        )}

        {/* Call Associate CTA */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-slate-800">
          <div className="text-xs text-slate-400">
            {t('¿No encuentras tu talla, sabor o necesitas ayuda en este pasillo?', "Can't find a size, flavor, or need help in this aisle?")}
          </div>
          {assistSent ? (
            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold">
              <CheckCircle2 className="w-4 h-4" />
              {t('¡Asociado notificado! Va en camino al pasillo.', 'Associate notified! On the way to your aisle.')}
            </div>
          ) : (
            <button
              onClick={handleCallAssociate}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs cursor-pointer"
            >
              <BellRing className="w-4 h-4" />
              {t('Llamar a un Asociado', 'Call an Associate')}
            </button>
          )}
        </div>
      </div>

      {/* Quick Demo Barcodes */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
        <div className="text-xs font-bold text-slate-400 uppercase mb-2.5">
          {t('Prueba rápida — toca para simular escaneo en Kiosco:', 'Quick Test — tap any item to simulate kiosk scan:')}
        </div>
        <div className="flex flex-wrap gap-2">
          {bootstrap.products.slice(0, 10).map((item: any) => (
            <button
              key={item.id}
              onClick={() => lookup(item.upc)}
              className="px-3 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs text-slate-200 cursor-pointer"
            >
              {item.imageEmoji} {lang === 'es' ? item.nameEs : item.nameEn}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
