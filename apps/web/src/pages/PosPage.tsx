import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  ScanBarcode,
  Scale,
  CreditCard,
  Banknote,
  ShieldAlert,
  Printer,
  Trash2,
  Percent,
  CheckCircle2,
  XCircle,
  Lock,
  Wifi,
  Clock,
  Receipt,
  Sparkles,
} from 'lucide-react';
import { calculateLineTotals, formatUsd, round2 } from '@supermercado/shared';
import { apiGet, apiPost, getSocket } from '../lib/api';
import { useI18n } from '../lib/i18n';

interface CartLine {
  lineId: string;
  product: any;
  quantity: number;
  unitPrice: number;
  isScaleItem: boolean;
  manualDiscount: number;
}

export function PosPage() {
  const { lang, t } = useI18n();
  const [bootstrap, setBootstrap] = useState<any>(null);
  const [selectedTerminalId, setSelectedTerminalId] = useState<string>('');
  const [selectedCashierId, setSelectedCashierId] = useState<string>('');
  const [shifts, setShifts] = useState<any[]>([]);
  const [selectedDept, setSelectedDept] = useState<string>('ALL');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [taxExemptId, setTaxExemptId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [emailToResend, setEmailToResend] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Scale Simulator state
  const [scaleOpen, setScaleOpen] = useState(false);
  const [scaleProductId, setScaleProductId] = useState('');
  const [scaleWeight, setScaleWeight] = useState(1.35);
  const [generatedLabel, setGeneratedLabel] = useState<any>(null);

  // Payment modal state
  const [payOpen, setPayOpen] = useState(false);
  const [payments, setPayments] = useState<any[]>([]);
  const [cashTendered, setCashTendered] = useState('');
  const [pinPadBusy, setPinPadBusy] = useState(false);
  const [pinPadStatus, setPinPadStatus] = useState<string | null>(null);
  const [simulateDecline, setSimulateDecline] = useState(false);
  const [giftCardInput, setGiftCardInput] = useState('');
  const [installmentMonths, setInstallmentMonths] = useState<number>(1);
  const [cardCategory, setCardCategory] = useState<'CREDIT' | 'DEBIT'>('CREDIT');

  // Receipt modal state
  const [lastReceipt, setLastReceipt] = useState<any>(null);

  // Manager Approval pending modal
  const [pendingApproval, setPendingApproval] = useState<{
    approval: any;
    onApproved: () => void;
  } | null>(null);
  const [localManagerPin, setLocalManagerPin] = useState('');

  // Shift close modal
  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [countedCashInput, setCountedCashInput] = useState('');
  const [dropAmountInput, setDropAmountInput] = useState('100');

  const loadData = async () => {
    const [b, s] = await Promise.all([apiGet('/bootstrap'), apiGet('/pos/shifts')]);
    setBootstrap(b);
    setShifts(s);
    const posTerms = b.terminals.filter((x: any) => x.type === 'TRADITIONAL_POS');
    if (!selectedTerminalId && posTerms[0]) setSelectedTerminalId(posTerms[0].id);
    const cashiers = b.users.filter((u: any) => u.role === 'CASHIER');
    if (!selectedCashierId && cashiers[0]) setSelectedCashierId(cashiers[0].id);
    const weighted = b.products.filter((p: any) => p.scalePlu);
    if (!scaleProductId && weighted[0]) setScaleProductId(weighted[0].id);
  };

  useEffect(() => {
    loadData().catch(console.error);
  }, []);

  // Listen for Manager real-time approval resolution via Socket.IO!
  useEffect(() => {
    const socket = getSocket();
    const onResolved = (resolved: any) => {
      setPendingApproval((curr) => {
        if (!curr || curr.approval.id !== resolved.id) return curr;
        if (resolved.status === 'APPROVED') {
          curr.onApproved();
          setStatusMsg(`✅ Approved by ${resolved.approvedBy?.name || 'Manager'} (${resolved.method})`);
        } else {
          setStatusMsg(`❌ Denied by ${resolved.approvedBy?.name || 'Manager'}`);
        }
        return null;
      });
    };
    socket.on('approval:resolved', onResolved);
    return () => {
      socket.off('approval:resolved', onResolved);
    };
  }, []);

  const posTerminals = useMemo(
    () => bootstrap?.terminals.filter((x: any) => x.type === 'TRADITIONAL_POS') || [],
    [bootstrap],
  );
  const cashiers = useMemo(
    () => bootstrap?.users.filter((u: any) => u.role === 'CASHIER' || u.role === 'MANAGER') || [],
    [bootstrap],
  );
  const currentTerminal = posTerminals.find((x: any) => x.id === selectedTerminalId);
  const activeShift = shifts.find((s) => s.terminalId === selectedTerminalId && s.status === 'OPEN');

  const weightedProducts = useMemo(
    () => bootstrap?.products.filter((p: any) => p.scalePlu) || [],
    [bootstrap],
  );

  const visibleProducts = useMemo(() => {
    if (!bootstrap) return [];
    return selectedDept === 'ALL'
      ? bootstrap.products
      : bootstrap.products.filter((p: any) => p.departmentId === selectedDept);
  }, [bootstrap, selectedDept]);

  const cartSummary = useMemo(() => {
    let subtotal = 0;
    let discountTotal = 0;
    let taxTotal = 0;
    let snapEligibleTotal = 0;

    const lines = cart.map((line) => {
      const taxRate = line.product.taxRateOverride ?? line.product.department?.taxRate ?? 0;
      const calc = calculateLineTotals({
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        taxable: line.product.taxable,
        taxRate,
        snapEligible: line.product.snapEligible,
        promoType: line.product.promoType,
        promoValue: line.product.promoValue,
        manualDiscount: line.manualDiscount,
        isTaxExemptSale: Boolean(taxExemptId.trim()),
      });
      subtotal = round2(subtotal + calc.gross);
      discountTotal = round2(discountTotal + calc.discount);
      taxTotal = round2(taxTotal + calc.tax);
      snapEligibleTotal = round2(snapEligibleTotal + calc.snapEligibleAmount);
      return { ...line, calc };
    });

    const total = round2(subtotal - discountTotal + taxTotal);
    const paidTotal = round2(payments.reduce((a, p) => a + p.amount, 0));
    const remaining = Math.max(0, round2(total - paidTotal));
    return { lines, subtotal, discountTotal, taxTotal, snapEligibleTotal, total, paidTotal, remaining };
  }, [cart, payments, taxExemptId]);

  const addProductToCart = (product: any, qty = 1, isScaleItem = false) => {
    setStatusMsg(null);
    if (product.ageRestricted >= 21) {
      requestManagerApproval(
        'AGE_VERIFY',
        `Verify 21+ ID for ${product.nameEn}`,
        product.price,
        () => {
          setCart((prev) => [
            ...prev,
            {
              lineId: `${product.id}-${Date.now()}`,
              product,
              quantity: qty,
              unitPrice: product.price,
              isScaleItem,
              manualDiscount: 0,
            },
          ]);
        },
      );
      return;
    }

    setCart((prev) => {
      if (!isScaleItem) {
        const idx = prev.findIndex((l) => l.product.id === product.id && !l.isScaleItem);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = { ...copy[idx], quantity: round2(copy[idx].quantity + qty) };
          return copy;
        }
      }
      return [
        ...prev,
        {
          lineId: `${product.id}-${Date.now()}-${Math.random()}`,
          product,
          quantity: qty,
          unitPrice: product.price,
          isScaleItem,
          manualDiscount: 0,
        },
      ];
    });
  };

  const handleBarcodeScan = async (codeOverride?: string) => {
    const code = (codeOverride ?? barcodeInput).trim();
    if (!code) return;
    try {
      const res = await apiPost('/pos/scan', { barcode: code });
      addProductToCart(res.product, res.quantity, res.isScaleItem);
      setBarcodeInput('');
      setStatusMsg(
        res.expiredLotWarning
          ? res.expiredLotWarning
          : res.isScaleItem
            ? `⚖️ Scale Barcode Parsed: ${res.product.nameEn} (${res.quantity} lb)`
            : `✅ Scanned: ${res.product.nameEn}`,
      );
    } catch (err: any) {
      setStatusMsg(`⚠️ ${err.message}`);
    }
  };

  const requestManagerApproval = async (
    actionType: string,
    reason: string,
    amountImpact: number,
    onApproved: () => void,
  ) => {
    if (!selectedTerminalId || !selectedCashierId) return;
    const approval = await apiPost('/approvals/request', {
      terminalId: selectedTerminalId,
      requestedById: selectedCashierId,
      actionType,
      reason,
      amountImpact,
    });
    setLocalManagerPin('');
    setPendingApproval({ approval, onApproved });
  };

  const resolveLocally = async (mode: 'NFC' | 'PIN') => {
    if (!pendingApproval) return;
    try {
      await apiPost(`/approvals/${pendingApproval.approval.id}/resolve`, {
        status: 'APPROVED',
        method: mode === 'NFC' ? 'NFC_BADGE' : 'MANAGER_PIN',
        ...(mode === 'NFC' ? { nfcBadgeId: 'NFC-MGR-001' } : { managerPin: localManagerPin }),
      });
    } catch (err: any) {
      setStatusMsg(`❌ ${err.message}`);
    }
  };

  const handleVoidLine = (line: CartLine) => {
    requestManagerApproval(
      'VOID_ITEM',
      `Void "${line.product.nameEn}" (Qty ${line.quantity})`,
      round2(line.quantity * line.unitPrice),
      () => {
        setCart((prev) => prev.filter((l) => l.lineId !== line.lineId));
      },
    );
  };

  const handleManualDiscount = (line: CartLine) => {
    const disc = round2(line.unitPrice * line.quantity * 0.2);
    requestManagerApproval(
      'MANUAL_DISCOUNT',
      `20% courtesy markdown on "${line.product.nameEn}" (-${formatUsd(disc)})`,
      disc,
      () => {
        setCart((prev) =>
          prev.map((l) => (l.lineId === line.lineId ? { ...l, manualDiscount: round2(l.manualDiscount + disc) } : l)),
        );
      },
    );
  };

  const handleGenerateScaleLabel = async () => {
    if (!scaleProductId) return;
    const label = await apiPost('/pos/hardware/scale-label', {
      productId: scaleProductId,
      weightLb: scaleWeight,
    });
    setGeneratedLabel(label);
  };

  const handleCardOrEbtCharge = async (
    method: 'APPLE_PAY' | 'GOOGLE_PAY' | 'PAYPAL' | 'CARD_CONTACTLESS' | 'CARD_EMV' | 'EBT_SNAP',
  ) => {
    const maxAllowed =
      method === 'EBT_SNAP'
        ? Math.min(cartSummary.remaining, cartSummary.snapEligibleTotal)
        : cartSummary.remaining;

    if (maxAllowed <= 0) {
      setPinPadStatus(
        method === 'EBT_SNAP'
          ? t('No hay saldo elegible para SNAP/EBT.', 'No SNAP/EBT eligible balance remaining.')
          : t('Saldo cubierto.', 'Balance already covered.'),
      );
      return;
    }

    setPinPadBusy(true);
    setPinPadStatus(
      method === 'APPLE_PAY'
        ? 'Waiting for Apple Pay NFC Tap (Face ID / Touch ID)...'
        : method === 'GOOGLE_PAY'
          ? 'Waiting for Google Pay NFC Tap...'
          : method === 'PAYPAL'
            ? 'Waiting for PayPal / Venmo QR scan confirmation...'
            : method === 'EBT_SNAP'
              ? 'Waiting for EBT SNAP swipe & PIN on terminal...'
              : 'Waiting for Tap / EMV Chip on Stripe S700 PinPad...',
    );

    try {
      const result = await apiPost('/pos/hardware/terminal-charge', {
        terminalCode: currentTerminal?.code || 'REG-01',
        amount: maxAllowed,
        method,
        installmentMonths: method === 'EBT_SNAP' ? 1 : installmentMonths,
        cardCategory,
        simulateDecline,
      });
      if (!result.approved) {
        setPinPadStatus(`❌ ${result.message}`);
      } else {
        setPinPadStatus(
          `✅ ${result.cardBrand} ****${result.cardLast4} — ${result.authCode}${result.installmentMonths > 1 ? ` (${result.installmentMonths}× ${formatUsd(result.monthlyInstallment)}/mo 0% APR)` : ''}`,
        );
        setPayments((prev) => [
          ...prev,
          {
            method,
            amount: maxAllowed,
            cardLast4: result.cardLast4,
            cardBrand: result.cardBrand,
            authCode: result.authCode,
            terminalTxId: result.terminalTxId,
            installmentMonths: result.installmentMonths,
            monthlyInstallment: result.monthlyInstallment,
          },
        ]);
      }
    } finally {
      setPinPadBusy(false);
    }
  };

  const handleCashPayment = () => {
    const tendered = Number(cashTendered || cartSummary.remaining);
    if (tendered <= 0) return;
    const applied = Math.min(tendered, cartSummary.remaining);
    const changeGiven = Math.max(0, round2(tendered - cartSummary.remaining));
    setPayments((prev) => [
      ...prev,
      { method: 'CASH', amount: applied, tendered, changeGiven },
    ]);
    setCashTendered('');
  };

  const handleGiftCardPayment = async () => {
    if (!giftCardInput.trim() || cartSummary.remaining <= 0) return;
    try {
      const res = await apiPost('/gift-cards/redeem', {
        cardNumber: giftCardInput.trim(),
        amount: cartSummary.remaining,
        referenceId: currentTerminal?.code || 'POS',
      });
      setPayments((prev) => [
        ...prev,
        {
          method: 'GIFT_CARD',
          amount: res.applied,
          cardLast4: res.card.cardNumber.slice(-4),
          cardBrand: res.card.type,
        },
      ]);
      setPinPadStatus(`🎁 ${res.card.cardNumber}: applied ${formatUsd(res.applied)} (Remaining balance: ${formatUsd(res.remainingBalance)})`);
      setGiftCardInput('');
    } catch (err: any) {
      setPinPadStatus(`❌ ${err.message}`);
    }
  };

  const handleFinalizeSale = async () => {
    if (cartSummary.remaining > 0.01) return;
    const res = await apiPost('/pos/sales', {
      terminalId: selectedTerminalId,
      cashierId: selectedCashierId,
      shiftId: activeShift?.id,
      channel: 'POS',
      taxExemptId: taxExemptId.trim() || undefined,
      customerName: customerName.trim() || undefined,
      customerEmail: customerEmail.trim() || undefined,
      items: cart.map((c) => ({
        productId: c.product.id,
        quantity: c.quantity,
        unitPrice: c.unitPrice,
        isScaleItem: c.isScaleItem,
        manualDiscount: c.manualDiscount,
      })),
      payments,
    });
    setLastReceipt(res);
    setEmailToResend(customerEmail.trim() || 'rachel@example.com');
    setPayOpen(false);
    setCart([]);
    setPayments([]);
    setTaxExemptId('');
    setCustomerName('');
    setCustomerEmail('');
    setPinPadStatus(null);
    loadData();
  };

  const handleOpenShift = async () => {
    await apiPost('/pos/shifts/open', {
      terminalId: selectedTerminalId,
      cashierId: selectedCashierId,
      openingFloat: 250,
    });
    loadData();
  };

  const handleCashDrop = async () => {
    if (!activeShift) return;
    await apiPost(`/pos/shifts/${activeShift.id}/cash-drop`, { amount: Number(dropAmountInput) });
    loadData();
    setStatusMsg(`💵 Cash drop of ${formatUsd(Number(dropAmountInput))} recorded.`);
  };

  const handleCloseShift = async () => {
    if (!activeShift) return;
    const closed = await apiPost(`/pos/shifts/${activeShift.id}/close`, {
      countedCash: Number(countedCashInput || 0),
    });
    setShiftModalOpen(false);
    setCountedCashInput('');
    loadData();
    setStatusMsg(
      `🔒 Shift closed (Blind Count). Expected: ${formatUsd(closed.expectedCash)} | Counted: ${formatUsd(closed.countedCash)} | Variance: ${formatUsd(closed.variance)}`,
    );
  };

  if (!bootstrap) {
    return <div className="p-8 text-center text-slate-400">Loading POS Terminal...</div>;
  }

  return (
    <div className="space-y-4">
      {/* Top Terminal Status & Controls */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl bg-slate-950 p-1 border border-slate-800">
            {posTerminals.map((term: any) => (
              <button
                key={term.id}
                onClick={() => setSelectedTerminalId(term.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  selectedTerminalId === term.id
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {term.code}
              </button>
            ))}
          </div>

          <select
            value={selectedCashierId}
            onChange={(e) => setSelectedCashierId(e.target.value)}
            className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-200"
          >
            {cashiers.map((c: any) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.role})
              </option>
            ))}
          </select>

          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-semibold">
            <Wifi className="w-3.5 h-3.5" /> LAN Local • {currentTerminal?.printerModel} • {currentTerminal?.paymentTerminalId}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setScaleOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-xs font-bold cursor-pointer"
          >
            <Scale className="w-4 h-4" />
            {t('Simulador Báscula (lb)', 'Labeling Scale (lb)')}
          </button>

          {activeShift ? (
            <button
              onClick={() => setShiftModalOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
            >
              <Clock className="w-3.5 h-3.5 text-emerald-400" />
              {t('Turno / Corte Ciego', 'Shift / Blind Close')}
            </button>
          ) : (
            <button
              onClick={handleOpenShift}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white cursor-pointer"
            >
              {t('Abrir Turno ($250)', 'Open Shift ($250)')}
            </button>
          )}
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl bg-slate-900 border border-emerald-500/40 px-4 py-2 text-xs font-medium text-emerald-200 flex items-center justify-between">
          <span>{statusMsg}</span>
          <button onClick={() => setStatusMsg(null)} className="text-slate-400 hover:text-white cursor-pointer">✕</button>
        </div>
      )}

      {/* Main Split: Left Catalog & Scanner | Right Cart & Totals */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Scanner + Department Quick Keys */}
        <div className="lg:col-span-7 space-y-3">
          {/* Barcode Scanner Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleBarcodeScan();
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1">
              <ScanBarcode className="w-4 h-4 text-emerald-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                placeholder={t(
                  'Escanea código UPC-A, SKU o código de báscula (2-PPPPP-0-MMMM-C)...',
                  'Scan UPC-A, SKU, or GS1 US Scale barcode (2-PPPPP-0-MMMM-C)...',
                )}
                className="w-full bg-slate-900 border border-slate-700 focus:border-emerald-500 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white outline-none"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-sm font-bold text-white cursor-pointer"
            >
              {t('Escanear', 'Scan')}
            </button>
          </form>

          {/* Department Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => setSelectedDept('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                selectedDept === 'ALL' ? 'bg-white text-slate-950' : 'bg-slate-900 text-slate-300 border border-slate-800'
              }`}
            >
              {t('Todos', 'All')} ({bootstrap.products.length})
            </button>
            {bootstrap.departments.map((d: any) => (
              <button
                key={d.id}
                onClick={() => setSelectedDept(d.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer border ${
                  selectedDept === d.id
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                    : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                }`}
              >
                {lang === 'es' ? d.nameEs : d.nameEn}
              </button>
            ))}
          </div>

          {/* Product Touch Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[600px] overflow-y-auto pr-1">
            {visibleProducts.map((p: any) => (
              <button
                key={p.id}
                onClick={() => {
                  if (p.scalePlu) {
                    setScaleProductId(p.id);
                    setScaleOpen(true);
                  } else {
                    addProductToCart(p, 1, false);
                  }
                }}
                className="text-left rounded-xl bg-slate-900 hover:bg-slate-800/90 border border-slate-800 hover:border-emerald-500/40 p-3 transition-all cursor-pointer flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-1 mb-1">
                    <span className="text-2xl">{p.imageEmoji}</span>
                    <div className="flex flex-wrap gap-1 justify-end">
                      {p.snapEligible && (
                        <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 text-[9px] font-bold">SNAP</span>
                      )}
                      {p.taxable && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 text-[9px] font-bold">TAX</span>
                      )}
                      {p.ageRestricted >= 21 && (
                        <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[9px] font-bold">21+</span>
                      )}
                      {p.scalePlu && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[9px] font-bold">LB</span>
                      )}
                    </div>
                  </div>
                  <div className="text-xs font-bold text-white line-clamp-2">
                    {lang === 'es' ? p.nameEs : p.nameEn}
                  </div>
                  {p.promoType !== 'NONE' && (
                    <div className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                      <Sparkles className="w-2.5 h-2.5" />
                      {lang === 'es' ? p.promoLabelEs : p.promoLabelEn}
                    </div>
                  )}
                </div>
                <div className="mt-2 pt-2 border-t border-slate-800 flex items-center justify-between">
                  <span className="text-sm font-black text-emerald-400">
                    {formatUsd(p.price)}
                    {p.unitType === 'LB' ? '/lb' : ''}
                  </span>
                  <span className="text-[10px] text-slate-500 font-mono">{p.sku}</span>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Right: Active Ticket & Checkout */}
        <div className="lg:col-span-5 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col overflow-hidden">
          <div className="p-4 border-b border-slate-800 flex items-center justify-between">
            <div>
              <h2 className="font-bold text-white text-sm flex items-center gap-2">
                <Receipt className="w-4 h-4 text-emerald-400" />
                {t('Ticket Activo', 'Active Register Basket')} — {currentTerminal?.code}
              </h2>
              <p className="text-[11px] text-slate-400">
                {cart.length} {t('líneas', 'lines')} • {t('Cancelaciones requieren Cajero Manager', 'Voids require Cashier Manager')}
              </p>
            </div>
            {cart.length > 0 && (
              <button
                onClick={() =>
                  requestManagerApproval(
                    'VOID_SALE',
                    `Void entire transaction (${formatUsd(cartSummary.total)})`,
                    cartSummary.total,
                    () => setCart([]),
                  )
                }
                className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <ShieldAlert className="w-3.5 h-3.5" /> {t('Cancelar Venta', 'Void Sale')}
              </button>
            )}
          </div>

          {/* Cart Items */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-800/80 min-h-[260px] max-h-[380px]">
            {cartSummary.lines.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center p-8 text-center text-slate-500">
                <ScanBarcode className="w-10 h-10 mb-2 opacity-40" />
                <p className="text-xs">{t('Escanea o selecciona productos para iniciar el cobro.', 'Scan or tap products to start ringing up.')}</p>
              </div>
            ) : (
              cartSummary.lines.map((line) => (
                <div key={line.lineId} className="p-3 flex items-center justify-between gap-2 hover:bg-slate-800/30">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                      <span>{line.product.imageEmoji}</span>
                      <span>{lang === 'es' ? line.product.nameEs : line.product.nameEn}</span>
                    </div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-2 mt-0.5">
                      <span>
                        {line.quantity} {line.product.unitType} × {formatUsd(line.unitPrice)}
                      </span>
                      {line.calc.discount > 0 && (
                        <span className="text-emerald-400 font-semibold">-{formatUsd(line.calc.discount)}</span>
                      )}
                      {line.calc.tax > 0 && <span className="text-slate-500">+tax {formatUsd(line.calc.tax)}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-sm font-bold text-white mr-1">{formatUsd(line.calc.lineTotal)}</span>
                    <button
                      onClick={() => handleManualDiscount(line)}
                      title={t('Descuento 20% (Requiere Manager)', '20% Markdown (Requires Manager)')}
                      className="p-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/30 text-amber-300 cursor-pointer"
                    >
                      <Percent className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleVoidLine(line)}
                      title={t('Cancelar artículo (Requiere Manager)', 'Void Item (Requires Manager)')}
                      className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Optional Registered Customer Email (Rewards + Auto Email Receipt) & Tax-Exempt */}
          <div className="px-4 py-2 bg-slate-950/60 border-t border-slate-800 space-y-1.5">
            <div className="flex items-center gap-1.5">
              <input
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder={t('Email cliente (envía resumen + 2x pts)', 'Customer email (auto-receipt + 2x pts)')}
                className="flex-1 bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-200 outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  setCustomerName('Rachel Green');
                  setCustomerEmail('rachel@example.com');
                }}
                className="px-2 py-1.5 rounded-lg bg-pink-500/20 hover:bg-pink-500/35 text-pink-200 text-[10px] font-bold shrink-0 cursor-pointer"
                title="Attach Demo Rewards Member"
              >
                ⭐ Rachel
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                value={taxExemptId}
                onChange={(e) => setTaxExemptId(e.target.value)}
                placeholder={t('Tax-Exempt ID (Opcional B2B)', 'Tax-Exempt ID (Optional B2B)')}
                className="flex-1 bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-200 outline-none"
              />
              <input
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder={t('Cliente / Empresa', 'Customer / Company')}
                className="flex-1 bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-200 outline-none"
              />
            </div>
          </div>

          {/* Totals & Pay Button */}
          <div className="p-4 bg-slate-950 border-t border-slate-800 space-y-2">
            <div className="flex justify-between text-xs text-slate-400">
              <span>{t('Subtotal', 'Subtotal')}</span>
              <span>{formatUsd(cartSummary.subtotal)}</span>
            </div>
            {cartSummary.discountTotal > 0 && (
              <div className="flex justify-between text-xs text-emerald-400 font-semibold">
                <span>{t('Ahorros / Promos', 'Promo Savings')}</span>
                <span>-{formatUsd(cartSummary.discountTotal)}</span>
              </div>
            )}
            <div className="flex justify-between text-xs text-slate-400">
              <span>
                {t('Impuesto US (Sales Tax)', 'US Sales Tax')} {taxExemptId ? '(EXEMPT)' : ''}
              </span>
              <span>{formatUsd(cartSummary.taxTotal)}</span>
            </div>
            <div className="flex justify-between text-xs text-sky-400">
              <span>{t('Elegible EBT / SNAP', 'EBT / SNAP Eligible')}</span>
              <span>{formatUsd(cartSummary.snapEligibleTotal)}</span>
            </div>
            <div className="flex justify-between items-baseline pt-2 border-t border-slate-800">
              <span className="text-sm font-bold text-white">TOTAL USD</span>
              <span className="text-2xl font-black text-emerald-400">{formatUsd(cartSummary.total)}</span>
            </div>

            <button
              disabled={cart.length === 0}
              onClick={() => {
                setPayments([]);
                setPinPadStatus(null);
                setPayOpen(true);
              }}
              className="w-full mt-2 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-black text-sm transition-colors cursor-pointer"
            >
              {t('COBRAR', 'PAY NOW')} {formatUsd(cartSummary.total)}
            </button>
          </div>
        </div>
      </div>

      {/* SCALE SIMULATOR MODAL */}
      {scaleOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-amber-500/40 rounded-2xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-white flex items-center gap-2">
                <Scale className="w-5 h-5 text-amber-400" />
                {t('Simulador Báscula Etiquetadora (Hobart / Mettler)', 'Labeling Scale Simulator (Hobart / Mettler)')}
              </h3>
              <button onClick={() => setScaleOpen(false)} className="text-slate-400 hover:text-white cursor-pointer">✕</button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">{t('Producto a Granel (Salchichonería / Verduras)', 'Weighted Product (Deli / Produce)')}</label>
                <select
                  value={scaleProductId}
                  onChange={(e) => {
                    setScaleProductId(e.target.value);
                    setGeneratedLabel(null);
                  }}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                >
                  {weightedProducts.map((p: any) => (
                    <option key={p.id} value={p.id}>
                      {p.imageEmoji} {lang === 'es' ? p.nameEs : p.nameEn} — {formatUsd(p.price)}/lb (PLU {p.scalePlu})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-400">{t('Peso en Báscula', 'Scale Weight')}</span>
                  <span className="font-mono font-bold text-amber-300 text-base">{scaleWeight.toFixed(2)} lb</span>
                </div>
                <input
                  type="range"
                  min="0.25"
                  max="5.0"
                  step="0.05"
                  value={scaleWeight}
                  onChange={(e) => setScaleWeight(Number(e.target.value))}
                  className="w-full accent-amber-500"
                />
              </div>

              <button
                onClick={handleGenerateScaleLabel}
                className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer"
              >
                {t('Imprimir Etiqueta GS1 US (Prefijo 2)', 'Print GS1 US Label (Prefix 2)')}
              </button>

              {generatedLabel && (
                <div className="rounded-xl bg-amber-50 text-slate-900 p-4 font-mono text-xs border-2 border-dashed border-amber-400 space-y-1.5">
                  <div className="font-black text-sm uppercase">{generatedLabel.productName}</div>
                  <div className="flex justify-between">
                    <span>NET WT: {generatedLabel.netWeightLb} lb</span>
                    <span>UNIT: {formatUsd(generatedLabel.pricePerLb)}/lb</span>
                  </div>
                  <div className="text-xl font-black text-right">{formatUsd(generatedLabel.totalPrice)}</div>
                  <div className="bg-white border border-slate-300 rounded p-2 text-center tracking-widest font-bold">
                    |||| || ||| |||| ||| ||<br />
                    {generatedLabel.barcode}
                  </div>
                  <button
                    onClick={async () => {
                      await handleBarcodeScan(generatedLabel.barcode);
                      setScaleOpen(false);
                      setGeneratedLabel(null);
                    }}
                    className="w-full mt-2 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-sans font-bold text-xs cursor-pointer"
                  >
                    {t('Escanear esta etiqueta en Caja →', 'Scan this label into POS →')}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PAYMENT & BANK TERMINAL MODAL */}
      {payOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-white text-base">
                {t('Cobro y Terminal Bancaria', 'Checkout & Bank Terminal')} — {currentTerminal?.paymentTerminalId}
              </h3>
              <button onClick={() => setPayOpen(false)} className="text-slate-400 hover:text-white cursor-pointer">✕</button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="bg-slate-950 rounded-xl p-2.5 border border-slate-800">
                <div className="text-[10px] text-slate-400">TOTAL</div>
                <div className="text-lg font-black text-white">{formatUsd(cartSummary.total)}</div>
              </div>
              <div className="bg-slate-950 rounded-xl p-2.5 border border-slate-800">
                <div className="text-[10px] text-sky-400">SNAP ELIGIBLE</div>
                <div className="text-lg font-black text-sky-300">{formatUsd(cartSummary.snapEligibleTotal)}</div>
              </div>
              <div className="bg-slate-950 rounded-xl p-2.5 border border-emerald-500/40">
                <div className="text-[10px] text-emerald-400">{t('POR COBRAR', 'REMAINING')}</div>
                <div className="text-lg font-black text-emerald-400">{formatUsd(cartSummary.remaining)}</div>
              </div>
            </div>

            {/* Bank Terminal Buttons */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>{t('Terminal Bancaria (Stripe S700 / EMV / EBT)', 'Bank Terminal (Stripe S700 / EMV / EBT)')}</span>
                <label className="flex items-center gap-1.5 text-[11px] text-rose-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={simulateDecline}
                    onChange={(e) => setSimulateDecline(e.target.checked)}
                  />
                  {t('Simular rechazo', 'Simulate decline')}
                </label>
              </div>
              {/* Credit Card 0% APR MSI Installments Selector */}
              <div className="rounded-xl bg-slate-950 border border-indigo-500/30 p-2.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-indigo-300">
                    💳 {t('Meses Sin Intereses (0% APR MSI — Tarjeta de Crédito)', '0% APR Installments (Eligible Credit Card)')}
                  </span>
                  <div className="flex gap-1">
                    {(['CREDIT', 'DEBIT'] as const).map((cat) => (
                      <button
                        type="button"
                        key={cat}
                        onClick={() => setCardCategory(cat)}
                        className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                          cardCategory === cat ? 'bg-indigo-500 text-white' : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-1.5 text-[11px]">
                  {[
                    { m: 1, min: 0, label: t('Contado', '1x Full') },
                    { m: 3, min: 50, label: '3 MSI ($50+)' },
                    { m: 6, min: 100, label: '6 MSI ($100+)' },
                    { m: 12, min: 200, label: '12 MSI ($200+)' },
                  ].map((opt) => {
                    const eligible = cartSummary.remaining >= opt.min;
                    return (
                      <button
                        type="button"
                        key={opt.m}
                        disabled={!eligible}
                        onClick={() => setInstallmentMonths(opt.m)}
                        className={`py-1.5 px-1 rounded-lg font-bold border transition-colors cursor-pointer disabled:opacity-30 ${
                          installmentMonths === opt.m
                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                            : 'bg-slate-900 border-slate-800 text-slate-300'
                        }`}
                      >
                        <div>{opt.label}</div>
                        {opt.m > 1 && eligible && (
                          <div className="text-[9px] font-mono text-slate-400">
                            {formatUsd(cartSummary.remaining / opt.m)}/mo
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  disabled={pinPadBusy || cartSummary.remaining <= 0}
                  onClick={() => handleCardOrEbtCharge('APPLE_PAY')}
                  className="py-2.5 px-2 rounded-xl bg-black hover:bg-slate-800 border border-slate-600 disabled:opacity-40 text-xs font-black text-white flex flex-col items-center gap-0.5 cursor-pointer"
                >
                  <span>Apple Pay</span>
                  <span className="text-[9px] text-slate-400 font-normal">NFC Tap</span>
                </button>
                <button
                  disabled={pinPadBusy || cartSummary.remaining <= 0}
                  onClick={() => handleCardOrEbtCharge('GOOGLE_PAY')}
                  className="py-2.5 px-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-emerald-500/50 disabled:opacity-40 text-xs font-black text-white flex flex-col items-center gap-0.5 cursor-pointer"
                >
                  <span className="text-emerald-300">G Pay</span>
                  <span className="text-[9px] text-slate-400 font-normal">Google Pay</span>
                </button>
                <button
                  disabled={pinPadBusy || cartSummary.remaining <= 0}
                  onClick={() => handleCardOrEbtCharge('PAYPAL')}
                  className="py-2.5 px-2 rounded-xl bg-[#003087] hover:bg-[#0045c4] disabled:opacity-40 text-xs font-black text-white flex flex-col items-center gap-0.5 cursor-pointer"
                >
                  <span>PayPal</span>
                  <span className="text-[9px] text-sky-200 font-normal">QR / Wallet</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  disabled={pinPadBusy || cartSummary.remaining <= 0}
                  onClick={() => handleCardOrEbtCharge('CARD_EMV')}
                  className="py-2 px-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <CreditCard className="w-4 h-4" /> EMV Chip / Swipe
                </button>
                <button
                  disabled={pinPadBusy || cartSummary.remaining <= 0 || cartSummary.snapEligibleTotal <= 0}
                  onClick={() => handleCardOrEbtCharge('EBT_SNAP')}
                  className="py-2 px-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <CreditCard className="w-4 h-4" /> EBT / SNAP
                </button>
              </div>

              {pinPadStatus && (
                <div className="rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-xs font-mono text-amber-200">
                  {pinPadStatus}
                </div>
              )}
            </div>

            {/* Cash Input */}
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Banknote className="w-4 h-4 text-emerald-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="number"
                  step="0.01"
                  value={cashTendered}
                  onChange={(e) => setCashTendered(e.target.value)}
                  placeholder={`${t('Efectivo recibido', 'Cash tendered')} (${cartSummary.remaining.toFixed(2)})`}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-9 pr-3 py-2 text-sm text-white"
                />
              </div>
              <button
                disabled={cartSummary.remaining <= 0}
                onClick={handleCashPayment}
                className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 text-xs font-bold text-white cursor-pointer"
              >
                {t('Agregar Efectivo', 'Add Cash')}
              </button>
            </div>

            {/* Gift Card / Store Credit Input */}
            <div className="flex gap-2">
              <input
                value={giftCardInput}
                onChange={(e) => setGiftCardInput(e.target.value)}
                placeholder={t('Gift Card / Store Credit (ej. GC-FM-1001)', 'Gift Card / Store Credit (e.g. GC-FM-1001)')}
                className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono uppercase"
              />
              <button
                disabled={cartSummary.remaining <= 0 || !giftCardInput.trim()}
                onClick={handleGiftCardPayment}
                className="px-4 py-2 rounded-xl bg-pink-600 hover:bg-pink-500 disabled:opacity-40 text-xs font-bold text-white cursor-pointer"
              >
                🎁 Gift Card
              </button>
            </div>

            {/* Payments applied */}
            {payments.length > 0 && (
              <div className="bg-slate-950 rounded-xl p-3 border border-slate-800 space-y-1 text-xs">
                {payments.map((p, idx) => (
                  <div key={idx} className="flex justify-between text-slate-300">
                    <span>
                      {p.method} {p.cardLast4 ? `****${p.cardLast4}` : ''}
                    </span>
                    <span className="font-bold text-emerald-400">
                      {formatUsd(p.amount)} {p.changeGiven > 0 ? `(Change: ${formatUsd(p.changeGiven)})` : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <button
              disabled={cartSummary.remaining > 0.01}
              onClick={handleFinalizeSale}
              className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-30 text-slate-950 font-black text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              {t('Finalizar Venta e Imprimir Ticket Térmico', 'Complete Sale & Print Thermal Receipt')}
            </button>
          </div>
        </div>
      )}

      {/* THERMAL RECEIPT MODAL */}
      {lastReceipt && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-emerald-500/40 rounded-2xl max-w-md w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm">
                <CheckCircle2 className="w-5 h-5" />
                {t('Ticket Impreso (ESC/POS 80mm)', 'Thermal Receipt Printed (ESC/POS 80mm)')}
              </div>
              <button onClick={() => setLastReceipt(null)} className="text-slate-400 hover:text-white cursor-pointer">✕</button>
            </div>

            <div className="receipt-paper rounded-lg p-4 text-[11px] leading-snug whitespace-pre overflow-x-auto">
              {lastReceipt.receipt.text}
              <div className="mt-4 pt-3 border-t border-dashed border-slate-400 flex flex-col items-center gap-1.5">
                <QRCodeSVG
                  value={`${window.location.origin}/receipt/${lastReceipt.sale.receiptNumber}`}
                  size={110}
                />
                <span className="text-[10px] font-bold">{lastReceipt.sale.receiptNumber}</span>
              </div>
            </div>

            {lastReceipt.emailSentTo && (
              <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/40 px-3 py-2 text-xs text-emerald-200 font-semibold">
                📧 {t('Resumen enviado por email a', 'Receipt emailed to')} <strong>{lastReceipt.emailSentTo}</strong>
                {lastReceipt.pointsEarned > 0 ? ` (+${lastReceipt.pointsEarned} pts)` : ''}
              </div>
            )}

            <div className="flex gap-1.5">
              <input
                type="email"
                value={emailToResend}
                onChange={(e) => setEmailToResend(e.target.value)}
                placeholder="email@example.com"
                className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
              />
              <button
                onClick={async () => {
                  if (!emailToResend.trim()) return;
                  await apiPost(`/pos/sales/${lastReceipt.sale.receiptNumber}/email`, { email: emailToResend });
                  setStatusMsg(`📧 Digital receipt sent to ${emailToResend}`);
                }}
                className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white cursor-pointer"
              >
                📧 {t('Enviar Email', 'Send Email')}
              </button>
            </div>

            <div className="flex gap-2">
              <Link
                to={`/receipt/${lastReceipt.sale.receiptNumber}`}
                className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-center text-xs font-bold text-white"
              >
                {t('Abrir Portal Factura / Invoice QR', 'Open QR Digital Invoice Portal')}
              </Link>
              <button
                onClick={() => window.print()}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white cursor-pointer"
              >
                <Printer className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MANAGER APPROVAL LOCK MODAL (REALTIME WEBSOCKET + LOCAL NFC/PIN) */}
      {pendingApproval && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border-2 border-rose-500 rounded-2xl max-w-md w-full p-6 space-y-4 text-center">
            <div className="w-12 h-12 rounded-full bg-rose-500/20 text-rose-400 flex items-center justify-center mx-auto animate-pulse">
              <Lock className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-black text-white text-lg">{t('Autorización de Cajero Manager Requerida', 'Cashier Manager Approval Required')}</h3>
              <p className="text-xs text-amber-300 mt-1 font-semibold">
                {pendingApproval.approval.actionType}: {pendingApproval.approval.reason}
              </p>
              <p className="text-[11px] text-slate-400 mt-2">
                {t(
                  'Se envió una alerta en tiempo real a la Consola Manager (/manager). Puedes aprobar allá en otra pestaña o localmente aquí abajo:',
                  'A live Push alert was sent to the Manager Console (/manager). Approve remotely in another tab OR locally below:',
                )}
              </p>
            </div>

            <div className="space-y-2 pt-2">
              <button
                onClick={() => resolveLocally('NFC')}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white cursor-pointer"
              >
                💳 {t('Simular Tarjeta NFC del Manager (Elena Vance)', 'Tap Manager NFC Badge (Elena Vance)')}
              </button>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={localManagerPin}
                  onChange={(e) => setLocalManagerPin(e.target.value)}
                  placeholder="Manager PIN (1234)"
                  className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white text-center tracking-widest"
                />
                <button
                  onClick={() => resolveLocally('PIN')}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white cursor-pointer"
                >
                  PIN OK
                </button>
              </div>
              <button
                onClick={() => setPendingApproval(null)}
                className="text-xs text-slate-400 hover:text-white pt-1 inline-flex items-center gap-1 cursor-pointer"
              >
                <XCircle className="w-3.5 h-3.5" /> {t('Cancelar solicitud', 'Cancel request')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SHIFT / BLIND CLOSE MODAL */}
      {shiftModalOpen && activeShift && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-white">{t('Control de Turno y Arqueo Ciego', 'Shift Control & Blind Cash Count')}</h3>
              <button onClick={() => setShiftModalOpen(false)} className="text-slate-400 hover:text-white cursor-pointer">✕</button>
            </div>
            <div className="text-xs text-slate-300 space-y-1 bg-slate-950 p-3 rounded-xl border border-slate-800">
              <div>Terminal: <strong className="text-white">{currentTerminal?.code}</strong></div>
              <div>{t('Fondo Inicial', 'Opening Float')}: <strong>{formatUsd(activeShift.openingFloat)}</strong></div>
              <div>{t('Retiros Parciales (Sangrías)', 'Safe Cash Drops')}: <strong>{formatUsd(activeShift.cashDrops)}</strong></div>
            </div>

            <div className="flex gap-2">
              <input
                type="number"
                value={dropAmountInput}
                onChange={(e) => setDropAmountInput(e.target.value)}
                className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
              />
              <button
                onClick={handleCashDrop}
                className="px-3 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-xs font-bold text-white cursor-pointer"
              >
                {t('Retiro Parcial', 'Cash Drop')}
              </button>
            </div>

            <div className="pt-3 border-t border-slate-800 space-y-2">
              <label className="block text-xs text-slate-400">
                {t('Efectivo contado en cajón (Arqueo Ciego — no muestra el esperado)', 'Counted Cash in Drawer (Blind Count — expected hidden)')}
              </label>
              <input
                type="number"
                step="0.01"
                value={countedCashInput}
                onChange={(e) => setCountedCashInput(e.target.value)}
                placeholder="e.g. 282.45"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
              />
              <button
                onClick={handleCloseShift}
                className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white cursor-pointer"
              >
                {t('Cerrar Turno y Calcular Diferencia', 'Close Shift & Calculate Variance')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
