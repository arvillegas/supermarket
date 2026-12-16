export interface ScaleBarcodeResult {
  isScaleBarcode: boolean;
  plu?: string;
  priceUsd?: number;
  raw: string;
}

export function computeUpcCheckDigit(first11: string): string {
  const digits = first11.replace(/\D/g, '').slice(0, 11).padStart(11, '0');
  let oddSum = 0;
  let evenSum = 0;
  for (let i = 0; i < 11; i++) {
    const d = Number(digits[i]);
    if (i % 2 === 0) oddSum += d;
    else evenSum += d;
  }
  const total = oddSum * 3 + evenSum;
  return String((10 - (total % 10)) % 10);
}

/**
 * Generates a standard US GS1 Variable-Price UPC-A (12 digits):
 * 2 + PPPPP (5-digit PLU) + 0 + MMMM (price in cents, max $99.99) + CheckDigit
 */
export function generateUsScaleBarcode(plu: string, priceUsd: number): string {
  const cleanPlu = plu.replace(/\D/g, '').slice(0, 5).padStart(5, '0');
  const cents = Math.min(9999, Math.max(1, Math.round(priceUsd * 100)));
  const priceDigits = String(cents).padStart(4, '0');
  const first11 = `2${cleanPlu}0${priceDigits}`;
  return `${first11}${computeUpcCheckDigit(first11)}`;
}

/**
 * Parses a standard US GS1 Variable-Price UPC-A starting with '2'
 */
export function parseUsScaleBarcode(barcode: string): ScaleBarcodeResult {
  const clean = barcode.trim();
  if (/^2\d{11}$/.test(clean)) {
    const plu = clean.slice(1, 6);
    const cents = Number(clean.slice(7, 11));
    if (cents > 0) {
      return {
        isScaleBarcode: true,
        plu,
        priceUsd: Number((cents / 100).toFixed(2)),
        raw: clean,
      };
    }
  }
  return { isScaleBarcode: false, raw: clean };
}

export interface CartCalculationInput {
  quantity: number;
  unitPrice: number;
  taxable: boolean;
  taxRate: number;
  snapEligible: boolean;
  promoType?: string | null;
  promoValue?: number | null;
  manualDiscount?: number;
  isTaxExemptSale?: boolean;
}

export interface LineCalculationResult {
  gross: number;
  discount: number;
  net: number;
  tax: number;
  lineTotal: number;
  snapEligibleAmount: number;
}

export function calculateLineTotals(item: CartCalculationInput): LineCalculationResult {
  const gross = round2(item.quantity * item.unitPrice);
  let promoDiscount = 0;

  if (item.promoType === 'PERCENT_OFF' || item.promoType === 'CLEARANCE') {
    const pct = item.promoValue ?? 0;
    promoDiscount = round2(gross * (pct / 100));
  } else if (item.promoType === 'BOGO') {
    const freeUnits = Math.floor(item.quantity / 2);
    promoDiscount = round2(freeUnits * item.unitPrice);
  } else if (item.promoType === 'BUNDLE_2_FOR' && item.promoValue) {
    const pairs = Math.floor(item.quantity / 2);
    const pairNormal = round2(pairs * 2 * item.unitPrice);
    const pairPromo = round2(pairs * item.promoValue);
    promoDiscount = Math.max(0, round2(pairNormal - pairPromo));
  }

  const manual = item.manualDiscount ?? 0;
  const discount = Math.min(gross, round2(promoDiscount + manual));
  const net = round2(gross - discount);
  const effectiveTaxRate = item.isTaxExemptSale || !item.taxable ? 0 : item.taxRate;
  const tax = round2(net * effectiveTaxRate);
  const lineTotal = round2(net + tax);
  const snapEligibleAmount = item.snapEligible ? net : 0;

  return { gross, discount, net, tax, lineTotal, snapEligibleAmount };
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function formatUsd(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(amount);
}

export interface ReceiptFormatData {
  storeName: string;
  storeAddress: string;
  storePhone: string;
  receiptNumber: string;
  terminalCode: string;
  cashierName: string;
  dateIso: string;
  items: Array<{
    name: string;
    qty: number;
    unitType: string;
    unitPrice: number;
    lineTotal: number;
    taxable: boolean;
    snapEligible: boolean;
    discount: number;
  }>;
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  total: number;
  payments: Array<{
    method: string;
    amount: number;
    cardLast4?: string | null;
    authCode?: string | null;
    changeGiven?: number;
    installmentMonths?: number;
    monthlyInstallment?: number | null;
  }>;
  taxExemptId?: string | null;
}

/**
 * Generates an authentic 42-column US 80mm thermal receipt (ready for ESC/POS or preview)
 */
export function formatEscPosReceiptText(data: ReceiptFormatData): string {
  const W = 42;
  const hr = '-'.repeat(W);
  const dhr = '='.repeat(W);
  const center = (s: string) => {
    const pad = Math.max(0, Math.floor((W - s.length) / 2));
    return ' '.repeat(pad) + s;
  };
  const lr = (left: string, right: string) => {
    const maxLeft = W - right.length - 1;
    const l = left.length > maxLeft ? left.slice(0, maxLeft) : left;
    const spaces = Math.max(1, W - l.length - right.length);
    return `${l}${' '.repeat(spaces)}${right}`;
  };

  const lines: string[] = [
    center(data.storeName.toUpperCase()),
    center(data.storeAddress),
    center(data.storePhone),
    dhr,
    lr(`RCPT: ${data.receiptNumber}`, `TERM: ${data.terminalCode}`),
    lr(`CASHIER: ${data.cashierName}`, new Date(data.dateIso).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })),
    `DATE: ${new Date(data.dateIso).toLocaleDateString('en-US')}`,
    hr,
  ];

  for (const item of data.items) {
    const flags = `${item.taxable ? 'T' : 'N'}${item.snapEligible ? 'F' : ' '}`;
    lines.push(lr(item.name.slice(0, 29), `${formatUsd(item.lineTotal)} ${flags}`));
    if (item.unitType === 'LB' || item.qty !== 1) {
      lines.push(`   ${item.qty.toFixed(item.unitType === 'LB' ? 2 : 0)} ${item.unitType} @ ${formatUsd(item.unitPrice)}`);
    }
    if (item.discount > 0) {
      lines.push(lr('   PROMO SAVINGS', `-${formatUsd(item.discount)}`));
    }
  }

  lines.push(hr);
  lines.push(lr('SUBTOTAL', formatUsd(data.subtotal)));
  if (data.discountTotal > 0) {
    lines.push(lr('TOTAL SAVINGS', `-${formatUsd(data.discountTotal)}`));
  }
  if (data.taxExemptId) {
    lines.push(lr(`TAX EXEMPT (${data.taxExemptId})`, '$0.00'));
  } else {
    lines.push(lr('SALES TAX', formatUsd(data.taxTotal)));
  }
  lines.push(dhr);
  lines.push(lr('TOTAL USD', formatUsd(data.total)));
  lines.push(hr);

  for (const p of data.payments) {
    const label = p.cardLast4 ? `${p.method} ****${p.cardLast4}` : p.method;
    lines.push(lr(label, formatUsd(p.amount)));
    if (p.installmentMonths && p.installmentMonths > 1 && p.monthlyInstallment) {
      lines.push(`   0% APR MSI: ${p.installmentMonths} x ${formatUsd(p.monthlyInstallment)}/mo`);
    }
    if (p.authCode) lines.push(`   AUTH: ${p.authCode}`);
    if (p.changeGiven && p.changeGiven > 0) {
      lines.push(lr('CHANGE DUE', formatUsd(p.changeGiven)));
    }
  }

  lines.push(hr);
  lines.push('T=Taxable  N=Non-Tax  F=SNAP/EBT Eligible');
  lines.push(center('THANK YOU FOR SHOPPING WITH US!'));
  lines.push(center('Scan QR for Digital Receipt / B2B Invoice'));
  return lines.join('\n');
}
