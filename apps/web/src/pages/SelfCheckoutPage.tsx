import { useEffect, useMemo, useState } from 'react';
import {
  ScanBarcode,
  Scale,
  AlertTriangle,
  CreditCard,
  CheckCircle2,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { calculateLineTotals, formatUsd, round2 } from '@supermercado/shared';
import { apiGet, apiPost, getSocket } from '../lib/api';
import { useI18n } from '../lib/i18n';

export function SelfCheckoutPage() {
  const { lang, t } = useI18n();
  const [bootstrap, setBootstrap] = useState<any>(null);
  const [selectedScoId, setSelectedScoId] = useState('');
  const [cart, setCart] = useState<any[]>([]);
  const [barcode, setBarcode] = useState('');
  const [bagWeightMismatch, setBagWeightMismatch] = useState(false);
  const [pendingApproval, setPendingApproval] = useState<any>(null);
  const [customerEmail, setCustomerEmail] = useState('');
  const [paying, setPaying] = useState(false);
  const [receipt, setReceipt] = useState<any>(null);

  useEffect(() => {
    apiGet('/bootstrap').then((b) => {
      setBootstrap(b);
      const scos = b.terminals.filter((x: any) => x.type === 'SELF_CHECKOUT');
      if (scos[0]) setSelectedScoId(scos[0].id);
    });
  }, []);

  useEffect(() => {
    const socket = getSocket();
    const onResolved = (resolved: any) => {
      setPendingApproval((curr: any) => {
        if (!curr || curr.id !== resolved.id) return curr;
        if (resolved.status === 'APPROVED') {
          setBagWeightMismatch(false);
          if (curr._pendingProduct) {
            setCart((prev) => [...prev, { product: curr._pendingProduct, quantity: 1 }]);
          }
        }
        return null;
      });
    };
    socket.on('approval:resolved', onResolved);
    return () => {
      socket.off('approval:resolved', onResolved);
    };
  }, []);

  const scos = useMemo(
    () => bootstrap?.terminals.filter((x: any) => x.type === 'SELF_CHECKOUT') || [],
    [bootstrap],
  );
  const currentSco = scos.find((s: any) => s.id === selectedScoId);

  const expectedWeightLb = useMemo(
    () => round2(cart.reduce((acc, c) => acc + (c.product.expectedWeightLb || 1) * c.quantity, 0)),
    [cart],
  );

  const summary = useMemo(() => {
    let subtotal = 0;
    let discountTotal = 0;
    let taxTotal = 0;
    let snapTotal = 0;
    for (const c of cart) {
      const calc = calculateLineTotals({
        quantity: c.quantity,
        unitPrice: c.product.price,
        taxable: c.product.taxable,
        taxRate: c.product.taxRateOverride ?? c.product.department?.taxRate ?? 0,
        snapEligible: c.product.snapEligible,
        promoType: c.product.promoType,
        promoValue: c.product.promoValue,
      });
      subtotal = round2(subtotal + calc.gross);
      discountTotal = round2(discountTotal + calc.discount);
      taxTotal = round2(taxTotal + calc.tax);
      snapTotal = round2(snapTotal + calc.snapEligibleAmount);
    }
    return { subtotal, discountTotal, taxTotal, snapTotal, total: round2(subtotal - discountTotal + taxTotal) };
  }, [cart]);

  const triggerManagerHold = async (actionType: string, reason: string, amountImpact: number, pendingProduct?: any) => {
    const cashier = bootstrap.users.find((u: any) => u.role === 'CASHIER');
    const approval = await apiPost('/approvals/request', {
      terminalId: selectedScoId,
      requestedById: cashier.id,
      actionType,
      reason,
      amountImpact,
    });
    setPendingApproval({ ...approval, _pendingProduct: pendingProduct });
  };

  const handleAddProduct = async (product: any) => {
    if (pendingApproval) return;
    if (product.ageRestricted >= 21) {
      await triggerManagerHold('AGE_VERIFY', `Self-Checkout 21+ ID check for ${product.nameEn}`, product.price, product);
      return;
    }
    setCart((prev) => [...prev, { product, quantity: 1 }]);
  };

  const handleScan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!barcode.trim()) return;
    try {
      const res = await apiPost('/pos/scan', { barcode });
      await handleAddProduct(res.product);
      setBarcode('');
    } catch {
      // ignore invalid demo code
    }
  };

  const handleSimulateWeightMismatch = async () => {
    setBagWeightMismatch(true);
    await triggerManagerHold(
      'SCO_WEIGHT_OVERRIDE',
      `Unexpected item in bagging area on ${currentSco?.code} (+1.45 lb discrepancy)`,
      0,
    );
  };

  const handlePay = async (method: 'APPLE_PAY' | 'GOOGLE_PAY' | 'PAYPAL' | 'EBT_SNAP') => {
    if (cart.length === 0 || pendingApproval) return;
    setPaying(true);
    try {
      const charge = await apiPost('/pos/hardware/terminal-charge', {
        terminalCode: currentSco?.code || 'SCO-01',
        amount: summary.total,
        method,
      });
      const cashier = bootstrap.users.find((u: any) => u.role === 'CASHIER');
      const res = await apiPost('/pos/sales', {
        terminalId: selectedScoId,
        cashierId: cashier.id,
        channel: 'SELF_CHECKOUT',
        customerEmail: customerEmail.trim() || undefined,
        items: cart.map((c) => ({ productId: c.product.id, quantity: c.quantity, unitPrice: c.product.price })),
        payments: [
          {
            method,
            amount: summary.total,
            cardLast4: charge.cardLast4,
            cardBrand: charge.cardBrand,
            authCode: charge.authCode,
            terminalTxId: charge.terminalTxId,
          },
        ],
      });
      setReceipt(res);
      setCart([]);
      setCustomerEmail('');
    } finally {
      setPaying(false);
    }
  };

  if (!bootstrap) return <div className="p-8 text-center text-slate-400">Loading Self-Checkout...</div>;

  const isAmberAlert = Boolean(pendingApproval || bagWeightMismatch);

  return (
    <div className="space-y-4">
      {/* Lane Light Tower Bar */}
      <div
        className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-4 transition-colors ${
          isAmberAlert
            ? 'bg-amber-950/50 border-amber-500 animate-pulse'
            : 'bg-slate-900 border-emerald-500/40'
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`w-5 h-5 rounded-full shadow-lg ${
              isAmberAlert ? 'bg-amber-400 shadow-amber-400/50' : 'bg-emerald-400 shadow-emerald-400/50'
            }`}
          />
          <div>
            <div className="text-base font-black text-white">
              {currentSco?.name} — {isAmberAlert ? t('ESPERANDO AL MANAGER', 'ATTENDANT ON THE WAY') : t('LISTO PARA ESCANEAR', 'READY TO SCAN')}
            </div>
            <div className="text-xs text-slate-300">
              {t('Báscula de bolsa activa', 'Bagging scale active')}: <strong>{expectedWeightLb.toFixed(2)} lb</strong> • {currentSco?.paymentTerminalId}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {scos.map((s: any) => (
            <button
              key={s.id}
              onClick={() => setSelectedScoId(s.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                selectedScoId === s.id ? 'bg-cyan-500 text-slate-950' : 'bg-slate-950 text-slate-300 border border-slate-700'
              }`}
            >
              {s.code}
            </button>
          ))}
          <button
            onClick={handleSimulateWeightMismatch}
            disabled={isAmberAlert}
            className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/50 text-amber-200 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Scale className="w-4 h-4 shrink-0" />
            {t('Simular Falla de Peso en Bolsa', 'Simulate Bagging Weight Alert')}
          </button>
        </div>
      </div>

      {pendingApproval && (
        <div className="rounded-2xl bg-amber-500/15 border-2 border-amber-500 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-7 h-7 text-amber-400 shrink-0" />
            <div>
              <div className="font-bold text-amber-200 text-sm">
                {t('Asistencia de Cajero Manager solicitada en tiempo real', 'Cashier Manager assistance requested in real time')}
              </div>
              <div className="text-xs text-amber-100/80">{pendingApproval.reason}</div>
            </div>
          </div>
          <button
            onClick={() =>
              apiPost(`/approvals/${pendingApproval.id}/resolve`, {
                status: 'APPROVED',
                method: 'NFC_BADGE',
                nfcBadgeId: 'NFC-MGR-001',
              })
            }
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white cursor-pointer"
          >
            💳 {t('Liberar con NFC Manager', 'Clear with Manager NFC')}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Customer Quick-Touch & Scan */}
        <div className="lg:col-span-7 space-y-3">
          <form onSubmit={handleScan} className="flex gap-2">
            <div className="relative flex-1">
              <ScanBarcode className="w-5 h-5 text-cyan-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder={t('Escanea tu producto aquí...', 'Scan your item barcode here...')}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-11 pr-4 py-3 text-sm text-white"
              />
            </div>
            <button className="px-5 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-sm cursor-pointer">
              {t('Escanear', 'Scan')}
            </button>
          </form>

          <div className="text-xs text-slate-400 font-semibold uppercase tracking-wider">
            {t('Toca productos populares (prueba Cerveza 21+ para ver bloqueo de edad)', 'Tap popular items (try Craft IPA 21+ to see Age Lock)')}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {bootstrap.products.slice(0, 12).map((p: any) => (
              <button
                key={p.id}
                onClick={() => handleAddProduct(p)}
                className="rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-cyan-500/40 p-3 text-left transition-all cursor-pointer"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-2xl">{p.imageEmoji}</span>
                  {p.ageRestricted >= 21 && (
                    <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px] font-bold">21+ ID</span>
                  )}
                </div>
                <div className="text-xs font-bold text-white line-clamp-2">{lang === 'es' ? p.nameEs : p.nameEn}</div>
                <div className="text-sm font-black text-cyan-400 mt-1">{formatUsd(p.price)}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Right: Customer Bag & Instant Contactless Checkout */}
        <div className="lg:col-span-5 rounded-2xl bg-slate-900 border border-slate-800 p-4 flex flex-col justify-between">
          <div>
            <h3 className="font-bold text-white text-base mb-3 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-cyan-400" /> {t('Tu Bolsa de Autocobro', 'Your Self-Checkout Bag')}
            </h3>
            <div className="divide-y divide-slate-800 max-h-[320px] overflow-y-auto">
              {cart.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  {t('Escanea un producto y colócalo en la zona de embolsado.', 'Scan an item and place it in the bagging area.')}
                </div>
              ) : (
                cart.map((c, idx) => (
                  <div key={idx} className="py-2.5 flex justify-between text-xs">
                    <div>
                      <div className="font-bold text-white">{c.product.imageEmoji} {lang === 'es' ? c.product.nameEs : c.product.nameEn}</div>
                      <div className="text-[11px] text-slate-400">Weight verified: {c.product.expectedWeightLb} lb</div>
                    </div>
                    <div className="font-bold text-white">{formatUsd(c.product.price)}</div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="pt-4 mt-4 border-t border-slate-800 space-y-2">
            <div className="flex justify-between text-xs text-slate-400">
              <span>Subtotal</span>
              <span>{formatUsd(summary.subtotal)}</span>
            </div>
            <div className="flex justify-between text-xs text-slate-400">
              <span>US Sales Tax</span>
              <span>{formatUsd(summary.taxTotal)}</span>
            </div>
            <div className="flex justify-between text-xl font-black text-white pt-1">
              <span>TOTAL</span>
              <span className="text-cyan-400">{formatUsd(summary.total)}</span>
            </div>

            <input
              type="email"
              value={customerEmail}
              onChange={(e) => setCustomerEmail(e.target.value)}
              placeholder={t('Email para ticket digital y puntos (opcional)', 'Email for digital receipt & points (optional)')}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            />

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                disabled={cart.length === 0 || isAmberAlert || paying}
                onClick={() => handlePay('APPLE_PAY')}
                className="py-2.5 rounded-xl bg-black hover:bg-slate-800 border border-slate-600 disabled:opacity-40 text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                Apple Pay
              </button>
              <button
                disabled={cart.length === 0 || isAmberAlert || paying}
                onClick={() => handlePay('GOOGLE_PAY')}
                className="py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-emerald-500/50 disabled:opacity-40 text-emerald-300 font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                G Pay (Google)
              </button>
              <button
                disabled={cart.length === 0 || isAmberAlert || paying}
                onClick={() => handlePay('PAYPAL')}
                className="py-2.5 rounded-xl bg-[#003087] hover:bg-[#0045c4] disabled:opacity-40 text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CreditCard className="w-3.5 h-3.5" /> PayPal QR
              </button>
              <button
                disabled={cart.length === 0 || isAmberAlert || paying}
                onClick={() => handlePay('EBT_SNAP')}
                className="py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ShieldAlert className="w-3.5 h-3.5" /> EBT / SNAP
              </button>
            </div>
          </div>
        </div>
      </div>

      {receipt && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-cyan-500/40 rounded-2xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between text-cyan-400 font-bold">
              <span className="flex items-center gap-2"><CheckCircle2 className="w-5 h-5" /> {t('¡Gracias por tu compra!', 'Thank you for shopping!')}</span>
              <button onClick={() => setReceipt(null)} className="text-slate-400 hover:text-white cursor-pointer">✕</button>
            </div>
            <div className="receipt-paper rounded-lg p-3 text-[11px] whitespace-pre overflow-x-auto max-h-[60vh]">
              {receipt.receipt.text}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
