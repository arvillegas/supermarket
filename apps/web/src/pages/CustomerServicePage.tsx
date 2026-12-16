import { useEffect, useState } from 'react';
import {
  Headset,
  RotateCcw,
  Truck,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  PackageCheck,
  CreditCard,
  Plus,
} from 'lucide-react';
import { formatUsd } from '@supermercado/shared';
import { apiGet, apiPost } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { useAuth } from '../lib/auth';

export function CustomerServicePage() {
  const { lang, t } = useI18n();
  const { user } = useAuth();
  const [tab, setTab] = useState<'customer' | 'supplier'>('customer');
  const [bootstrap, setBootstrap] = useState<any>(null);
  const [sales, setSales] = useState<any[]>([]);
  const [returns, setReturns] = useState<any[]>([]);
  const [rmaData, setRmaData] = useState<any>(null);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [banner, setBanner] = useState<string | null>(null);

  // Customer Return / Replacement Form
  const [receiptQuery, setReceiptQuery] = useState('');
  const [selectedSale, setSelectedSale] = useState<any>(null);
  const [defectCategory, setDefectCategory] = useState('DEFECTIVE');
  const [resolutionType, setResolutionType] = useState<'REPLACEMENT' | 'STORE_CREDIT' | 'REFUND'>('REPLACEMENT');
  const [returnReason, setReturnReason] = useState('Defective product — factory seal damaged');
  const [autoRma, setAutoRma] = useState(true);
  const [authPin, setAuthPin] = useState(user?.pinCode || '6001');

  // New Vendor RMA Form
  const [rmaSupplierId, setRmaSupplierId] = useState('');
  const [rmaProductId, setRmaProductId] = useState('');
  const [rmaQty, setRmaQty] = useState('3');
  const [rmaLot, setRmaLot] = useState('');
  const [rmaReason, setRmaReason] = useState('DEFECTIVE');
  const [rmaResolution, setRmaResolution] = useState('PRODUCT_REPLACEMENT');
  const [rmaNotes, setRmaNotes] = useState('');

  const loadAll = async () => {
    const [b, s, ret, rmas, sup] = await Promise.all([
      apiGet('/bootstrap'),
      apiGet('/pos/sales'),
      apiGet('/cs/returns'),
      apiGet('/cs/supplier-returns'),
      apiGet('/suppliers'),
    ]);
    setBootstrap(b);
    setSales(s);
    setReturns(ret);
    setRmaData(rmas);
    setSuppliers(sup);
    if (!rmaSupplierId && sup[0]) setRmaSupplierId(sup[0].id);
    if (!rmaProductId && b.products[0]) setRmaProductId(b.products[0].id);
  };

  useEffect(() => {
    loadAll().catch(console.error);
  }, []);

  const flash = (msg: string) => {
    setBanner(msg);
    setTimeout(() => setBanner(null), 6000);
  };

  const lookupReceipt = async (code: string) => {
    try {
      const res = await apiGet(`/pos/sales/receipt/${code.trim()}`);
      setSelectedSale(res.sale);
    } catch (err: any) {
      flash(`⚠️ ${err.message}`);
    }
  };

  const handleCustomerReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSale) return;
    const returnable = selectedSale.items
      .filter((i: any) => i.quantity - i.returnedQty > 0)
      .slice(0, 1)
      .map((i: any) => ({ saleItemId: i.id, quantity: 1 }));
    if (returnable.length === 0) {
      flash('⚠️ No remaining returnable items on this receipt.');
      return;
    }
    try {
      const res = await apiPost('/cs/returns', {
        saleId: selectedSale.id,
        resolutionType,
        defectCategory,
        refundMethod: resolutionType === 'STORE_CREDIT' ? 'STORE_CREDIT' : 'ORIGINAL_CARD',
        reason: returnReason,
        restockable: defectCategory === 'CUSTOMER_CHANGE_MIND',
        autoCreateSupplierRma: autoRma,
        authPin,
        items: returnable,
      });
      const creditNote = res.storeCreditCard ? ` | Store Credit Issued: ${res.storeCreditCard.cardNumber}` : '';
      const rmaNote = res.createdRmas?.length ? ` | Auto-created Vendor RMA: ${res.createdRmas[0].rmaNumber}` : '';
      flash(`✅ Authorized (${resolutionType}) on ${selectedSale.receiptNumber}${creditNote}${rmaNote}`);
      setSelectedSale(null);
      setReceiptQuery('');
      loadAll();
    } catch (err: any) {
      flash(`❌ ${err.message}`);
    }
  };

  const handleCreateRma = async (e: React.FormEvent) => {
    e.preventDefault();
    const created = await apiPost('/cs/supplier-returns', {
      supplierId: rmaSupplierId,
      productId: rmaProductId,
      lotNumber: rmaLot || undefined,
      quantity: Number(rmaQty),
      reason: rmaReason,
      resolutionType: rmaResolution,
      notes: rmaNotes,
    });
    setRmaNotes('');
    setRmaLot('');
    flash(`📝 Vendor RMA ${created.rmaNumber} created — awaiting Customer Service authorization!`);
    loadAll();
  };

  const handleAuthorizeRma = async (rmaId: string, decision: 'APPROVED' | 'REJECTED') => {
    const res = await apiPost(`/cs/supplier-returns/${rmaId}/authorize`, { decision, authPin });
    flash(`🛡️ ${res.rmaNumber} ${res.status} by ${res.authorizedBy}`);
    loadAll();
  };

  const handleCompleteRma = async (rma: any) => {
    const res = await apiPost(`/cs/supplier-returns/${rma.id}/complete`, {});
    flash(
      res.rma.status === 'REPLACED'
        ? `📦 ${res.rma.rmaNumber}: +${res.rma.quantity} fresh replacement units received into Backroom!`
        : `💳 ${res.rma.rmaNumber}: Credit Memo (${formatUsd(res.rma.totalValue)}) applied${res.creditAppliedToBill ? ` to AP Bill ${res.creditAppliedToBill}` : ''}!`,
    );
    loadAll();
  };

  if (!bootstrap || !rmaData) {
    return <div className="p-8 text-center text-xs text-slate-400">Loading Customer Service Desk...</div>;
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-2xl bg-gradient-to-r from-cyan-950/60 via-slate-900 to-slate-900 border border-cyan-500/40 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-300">
            <Headset className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-black text-white">
              {t('Departamento de Atención a Clientes (Devoluciones y RMAs)', 'Customer Service Desk (Returns, Replacements & Vendor RMAs)')}
            </h1>
            <p className="text-xs text-slate-300">
              {t(
                'Todas las devoluciones de clientes y devoluciones/reemplazos a proveedores por defecto o caducidad son autorizadas y controladas aquí.',
                'All customer defective returns/replacements and supplier RMAs (defective or expired goods) are authorized and tracked here.',
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setTab('customer')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              tab === 'customer' ? 'bg-cyan-500 text-slate-950' : 'bg-slate-950 text-slate-300 border border-slate-700'
            }`}
          >
            <RotateCcw className="w-4 h-4" />
            {t('Devoluciones de Clientes', 'Customer Returns')} ({returns.length})
          </button>
          <button
            onClick={() => setTab('supplier')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              tab === 'supplier' ? 'bg-amber-500 text-slate-950' : 'bg-slate-950 text-slate-300 border border-slate-700'
            }`}
          >
            <Truck className="w-4 h-4" />
            {t('Devoluciones a Proveedores (RMA)', 'Supplier RMAs')} ({rmaData.summary.total})
            {rmaData.summary.pendingAuth > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px] font-black">
                {rmaData.summary.pendingAuth}
              </span>
            )}
          </button>
        </div>
      </div>

      {banner && (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/40 px-4 py-2.5 text-xs font-semibold text-emerald-200">
          {banner}
        </div>
      )}

      {/* TAB 1: CUSTOMER RETURNS & DEFECTIVE REPLACEMENTS */}
      {tab === 'customer' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4 text-xs">
            <h2 className="font-bold text-white text-sm flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-cyan-400" />
              {t('Procesar Devolución o Reemplazo por Defecto', 'Process Authorized Return / Defective Exchange')}
            </h2>

            <div className="flex gap-2">
              <input
                value={receiptQuery}
                onChange={(e) => setReceiptQuery(e.target.value)}
                placeholder="RCP-2026-0001"
                className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
              />
              <button
                type="button"
                onClick={() => lookupReceipt(receiptQuery)}
                className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 font-bold text-white cursor-pointer"
              >
                {t('Buscar', 'Find')}
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {sales.slice(0, 5).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setReceiptQuery(s.receiptNumber);
                    lookupReceipt(s.receiptNumber);
                  }}
                  className="px-2 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 font-mono text-[10px] text-slate-300 cursor-pointer"
                >
                  {s.receiptNumber} ({formatUsd(s.total)})
                </button>
              ))}
            </div>

            {selectedSale && (
              <form onSubmit={handleCustomerReturn} className="space-y-3 pt-2 border-t border-slate-800">
                <div className="rounded-xl bg-slate-950 p-3 border border-cyan-500/30 space-y-1">
                  <div className="flex justify-between font-bold text-white">
                    <span>{selectedSale.receiptNumber}</span>
                    <span className="text-emerald-400">{formatUsd(selectedSale.total)}</span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {selectedSale.items.map((i: any) => `${i.quantity}× ${i.productName}`).join(' • ')}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] text-slate-400">{t('Motivo / Defecto', 'Defect / Reason')}</label>
                    <select value={defectCategory} onChange={(e) => setDefectCategory(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white">
                      <option value="DEFECTIVE">{t('Defecto de Fábrica', 'Factory Defective')}</option>
                      <option value="EXPIRED">{t('Producto Caducado', 'Expired Product')}</option>
                      <option value="DAMAGED">{t('Empaque Dañado', 'Damaged Package')}</option>
                      <option value="CUSTOMER_CHANGE_MIND">{t('Cambio de Opinión', 'Change of Mind')}</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400">{t('Resolución', 'Resolution')}</label>
                    <select value={resolutionType} onChange={(e) => setResolutionType(e.target.value as any)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white">
                      <option value="REPLACEMENT">{t('Reemplazo Directo (Unidad Nueva)', 'Direct Replacement (New Unit)')}</option>
                      <option value="STORE_CREDIT">{t('Emitir Store Credit (SC-FM-...)', 'Issue Store Credit Card')}</option>
                      <option value="REFUND">{t('Reembolso a Tarjeta / Efectivo', 'Refund to Card / Cash')}</option>
                    </select>
                  </div>
                </div>

                <input
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                  placeholder="Detailed CS notes..."
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                />

                {defectCategory !== 'CUSTOMER_CHANGE_MIND' && (
                  <label className="flex items-center gap-2 text-amber-200 cursor-pointer">
                    <input type="checkbox" checked={autoRma} onChange={(e) => setAutoRma(e.target.checked)} />
                    {t('Crear automáticamente RMA a Proveedor para recuperar costo', 'Auto-escalate to Supplier Vendor RMA to recover cost')}
                  </label>
                )}

                <div>
                  <label className="text-[10px] text-slate-400">{t('PIN Autorización Atención Clientes / Manager (6001 o 1234)', 'CS / Manager Auth PIN (6001 or 1234)')}</label>
                  <input
                    required
                    type="password"
                    value={authPin}
                    onChange={(e) => setAuthPin(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono text-center tracking-widest"
                  />
                </div>

                <button className="w-full py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black cursor-pointer">
                  {t('Autorizar y Procesar en Atención a Clientes', 'Authorize & Complete CS Resolution')}
                </button>
              </form>
            )}
          </div>

          <div className="lg:col-span-7 rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
            <h2 className="font-bold text-white text-sm">{t('Historial de Devoluciones y Reemplazos Autorizados', 'Authorized Customer Returns & Exchanges Ledger')}</h2>
            {returns.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                {t('Sin devoluciones procesadas aún. Busca un ticket a la izquierda para probar.', 'No processed returns yet. Lookup any receipt on the left to test.')}
              </div>
            ) : (
              <div className="space-y-2.5">
                {returns.map((r) => (
                  <div key={r.id} className="rounded-xl bg-slate-950 border border-slate-800 p-3.5 text-xs space-y-1.5">
                    <div className="flex flex-wrap justify-between items-center gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-white">{r.sale?.receiptNumber}</span>
                        <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 text-[10px] font-black">{r.resolutionType}</span>
                        <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px] font-bold">{r.defectCategory}</span>
                      </div>
                      <span className="font-black text-amber-300">{formatUsd(r.refundTotal)}</span>
                    </div>
                    <div className="text-slate-300">{r.reason}</div>
                    <div className="text-[10px] text-slate-500 flex flex-wrap justify-between">
                      <span>Authorized by: {r.processedBy}</span>
                      {r.storeCreditRef && <span className="text-emerald-400 font-mono font-bold">Store Credit: {r.storeCreditRef}</span>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: SUPPLIER RMAs (DEFECTIVE / EXPIRED RETURNS & REPLACEMENTS TO VENDORS) */}
      {tab === 'supplier' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl bg-rose-950/40 border border-rose-500/40 p-4">
              <div className="text-[11px] text-rose-300 font-bold uppercase">{t('Pendientes Autorización CS', 'Pending CS Auth')}</div>
              <div className="text-2xl font-black text-rose-400 mt-1">{rmaData.summary.pendingAuth}</div>
            </div>
            <div className="rounded-2xl bg-amber-950/35 border border-amber-500/40 p-4">
              <div className="text-[11px] text-amber-300 font-bold uppercase">{t('En Proceso con Proveedor', 'Active Vendor RMAs')}</div>
              <div className="text-2xl font-black text-amber-300 mt-1">{rmaData.summary.approvedInTransit}</div>
            </div>
            <div className="rounded-2xl bg-emerald-950/35 border border-emerald-500/40 p-4">
              <div className="text-[11px] text-emerald-300 font-bold uppercase">{t('Valor Recuperado (Crédito / Reemplazo)', 'Total Cost Recovered')}</div>
              <div className="text-2xl font-black text-emerald-400 mt-1">{formatUsd(rmaData.summary.totalRecovered)}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Create Vendor RMA Form */}
            <form onSubmit={handleCreateRma} className="lg:col-span-4 rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3 text-xs h-fit">
              <h2 className="font-bold text-white text-sm flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-amber-400" /> {t('Nueva Devolución / Reemplazo a Proveedor', 'Create Supplier Vendor RMA')}
              </h2>
              <select value={rmaSupplierId} onChange={(e) => setRmaSupplierId(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white">
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
              <select value={rmaProductId} onChange={(e) => setRmaProductId(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white">
                {bootstrap.products.map((p: any) => (
                  <option key={p.id} value={p.id}>{p.imageEmoji} {lang === 'es' ? p.nameEs : p.nameEn} (Cost {formatUsd(p.cost)})</option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input required type="number" step="0.5" min="1" value={rmaQty} onChange={(e) => setRmaQty(e.target.value)} placeholder="Qty" className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
                <input value={rmaLot} onChange={(e) => setRmaLot(e.target.value)} placeholder="Lot # (optional)" className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select value={rmaReason} onChange={(e) => setRmaReason(e.target.value)} className="bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white">
                  <option value="DEFECTIVE">{t('Defecto de Fábrica', 'Defective')}</option>
                  <option value="EXPIRED">{t('Caducado / Garantía Frescura', 'Expired / Freshness')}</option>
                  <option value="DAMAGED_IN_TRANSIT">{t('Dañado en Transporte', 'Damaged in Transit')}</option>
                  <option value="SHORT_SHELF_LIFE">{t('Vida Útil Corta', 'Short Shelf Life')}</option>
                </select>
                <select value={rmaResolution} onChange={(e) => setRmaResolution(e.target.value)} className="bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-white">
                  <option value="PRODUCT_REPLACEMENT">{t('Reemplazo de Producto', 'Product Replacement')}</option>
                  <option value="CREDIT_MEMO">{t('Nota de Crédito a Factura', 'Credit Memo to AP Bill')}</option>
                </select>
              </div>
              <input value={rmaNotes} onChange={(e) => setRmaNotes(e.target.value)} placeholder="Notes..." className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
              <button className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black cursor-pointer">
                {t('Crear RMA (Pendiente Autorización CS)', 'Submit Vendor RMA for CS Auth')}
              </button>
            </form>

            {/* RMA List */}
            <div className="lg:col-span-8 space-y-3">
              {rmaData.rmas.map((rma: any) => {
                const isPending = rma.status === 'PENDING_CS_AUTH';
                const isApproved = rma.status === 'APPROVED';
                const isDone = rma.status === 'REPLACED' || rma.status === 'CREDITED';
                return (
                  <div
                    key={rma.id}
                    className={`rounded-2xl p-4 border space-y-3 text-xs ${
                      isPending
                        ? 'bg-rose-950/35 border-rose-500/60'
                        : isApproved
                          ? 'bg-amber-950/25 border-amber-500/40'
                          : 'bg-slate-900 border-slate-800'
                    }`}
                  >
                    <div className="flex flex-wrap justify-between items-start gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-black text-white text-sm">{rma.rmaNumber}</span>
                          <span className="px-2 py-0.5 rounded-full bg-slate-950 text-amber-300 text-[10px] font-bold">{rma.status}</span>
                          <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-200 text-[10px] font-bold">{rma.reason}</span>
                          <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-200 text-[10px] font-bold">{rma.resolutionType}</span>
                        </div>
                        <div className="font-bold text-white mt-1.5">
                          {rma.product.imageEmoji} {lang === 'es' ? rma.product.nameEs : rma.product.nameEn} × {rma.quantity}
                          {rma.lotNumber && <span className="ml-2 font-mono text-[10px] text-slate-400">({rma.lotNumber})</span>}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {rma.supplier.name} {rma.authorizedBy ? `• Auth: ${rma.authorizedBy}` : ''}
                        </div>
                        {rma.notes && <div className="text-[11px] text-slate-300 mt-0.5">{rma.notes}</div>}
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-lg font-black text-emerald-400">{formatUsd(rma.totalValue)}</div>
                        <div className="text-[10px] text-slate-500">{formatUsd(rma.unitCost)}/u</div>
                      </div>
                    </div>

                    {isPending && (
                      <div className="flex gap-2 pt-2 border-t border-white/10">
                        <button
                          onClick={() => handleAuthorizeRma(rma.id, 'APPROVED')}
                          className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4" /> {t('Autorizar RMA (Atención a Clientes)', 'Authorize RMA (CS Dept)')}
                        </button>
                        <button
                          onClick={() => handleAuthorizeRma(rma.id, 'REJECTED')}
                          className="px-4 py-2 rounded-xl bg-rose-600/80 hover:bg-rose-600 text-white font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <XCircle className="w-4 h-4" /> {t('Rechazar', 'Reject')}
                        </button>
                      </div>
                    )}

                    {isApproved && (
                      <div className="pt-2 border-t border-white/10">
                        <button
                          onClick={() => handleCompleteRma(rma)}
                          className="w-full py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          {rma.resolutionType === 'PRODUCT_REPLACEMENT' ? (
                            <>
                              <PackageCheck className="w-4 h-4" /> {t('Recibir Reemplazo del Proveedor (+Stock Bodega)', 'Receive Vendor Replacement (+Backroom Stock)')}
                            </>
                          ) : (
                            <>
                              <CreditCard className="w-4 h-4" /> {t('Aplicar Nota de Crédito a Factura del Proveedor', 'Apply Credit Memo to Supplier AP Bill')}
                            </>
                          )}
                        </button>
                      </div>
                    )}

                    {isDone && (
                      <div className="text-emerald-400 font-bold flex items-center gap-1 text-[11px]">
                        <CheckCircle2 className="w-3.5 h-3.5" /> {t('Resuelto y conciliado con inventario/AP', 'Resolved & reconciled with inventory/AP')}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
