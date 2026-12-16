import {
  formatEscPosReceiptText,
  generateUsScaleBarcode,
  type ReceiptFormatData,
} from '@supermercado/shared';

export interface TerminalChargeRequest {
  terminalCode: string;
  amount: number;
  method: 'APPLE_PAY' | 'GOOGLE_PAY' | 'PAYPAL' | 'CARD_EMV' | 'CARD_CONTACTLESS' | 'EBT_SNAP';
  installmentMonths?: number; // 1, 3, 6, 12 (0% APR MSI)
  cardCategory?: 'CREDIT' | 'DEBIT';
  simulateDecline?: boolean;
}

export interface TerminalChargeResult {
  approved: boolean;
  cardBrand: string;
  cardLast4: string;
  authCode: string;
  terminalTxId: string;
  message: string;
  entryMode: string;
  installmentMonths: number;
  monthlyInstallment: number | null;
}

/**
 * Hardware Abstraction Layer — Demo Simulator & Production Driver Hooks.
 * Swap these implementations for real USB/Serial ESC/POS, Hobart/Mettler scale bridge,
 * or Stripe Terminal Server-Driven SDK in store production deployment.
 */
export const hardwareAdapters = {
  /**
   * Simulates a Deli/Produce labeling scale printing a GS1 US variable-price UPC-A barcode
   */
  generateScaleLabel(params: {
    plu: string;
    productName: string;
    pricePerLb: number;
    weightLb: number;
    tareLb?: number;
  }) {
    const netWeightLb = Math.max(0.05, Number((params.weightLb - (params.tareLb ?? 0)).toFixed(2)));
    const totalPrice = Number((netWeightLb * params.pricePerLb).toFixed(2));
    const barcode = generateUsScaleBarcode(params.plu, totalPrice);
    return {
      barcode,
      plu: params.plu,
      productName: params.productName,
      netWeightLb,
      pricePerLb: params.pricePerLb,
      totalPrice,
      packedAt: new Date().toISOString(),
      sellBy: new Date(Date.now() + 4 * 86400000).toISOString(),
    };
  },

  /**
   * Simulates a physical US Bank Payment Terminal (Stripe S700 / WisePOS E) EMV, Contactless, or EBT SNAP charge
   */
  async chargeBankTerminal(req: TerminalChargeRequest): Promise<TerminalChargeResult> {
    // Brief realistic authorization delay
    await new Promise((r) => setTimeout(r, 450));

    const months = Number(req.installmentMonths || 1);
    const isDebitOrEbt = req.cardCategory === 'DEBIT' || req.method === 'EBT_SNAP';

    if (months > 1 && isDebitOrEbt) {
      return {
        approved: false,
        cardBrand: req.method === 'EBT_SNAP' ? 'TX LONE STAR EBT' : 'DEBIT CARD',
        cardLast4: '0000',
        authCode: '',
        terminalTxId: `tx_msi_ineligible_${Date.now()}`,
        message: 'MSI (0% APR Installments) only available on eligible Credit Cards — Debit/EBT not supported.',
        entryMode: req.method,
        installmentMonths: 1,
        monthlyInstallment: null,
      };
    }

    if (req.simulateDecline) {
      return {
        approved: false,
        cardBrand: req.method === 'EBT_SNAP' ? 'TX LONE STAR EBT' : 'VISA',
        cardLast4: '0002',
        authCode: '',
        terminalTxId: `tx_declined_${Date.now()}`,
        message: 'DECLINED — Insufficient funds (Demo simulation)',
        entryMode: req.method,
        installmentMonths: 1,
        monthlyInstallment: null,
      };
    }

    let cardBrand = 'VISA CHIP';
    let last4 = String(1000 + Math.floor(Math.random() * 8999));
    let authPrefix = 'AUTH';

    if (req.method === 'APPLE_PAY') {
      cardBrand = 'APPLE PAY • VISA';
      last4 = '4242';
      authPrefix = 'AP';
    } else if (req.method === 'GOOGLE_PAY') {
      cardBrand = 'GOOGLE PAY • MC';
      last4 = '8812';
      authPrefix = 'GP';
    } else if (req.method === 'PAYPAL') {
      cardBrand = 'PAYPAL WALLET QR';
      last4 = 'PPAL';
      authPrefix = 'PP';
    } else if (req.method === 'EBT_SNAP') {
      cardBrand = 'TX LONE STAR EBT';
      last4 = '8841';
      authPrefix = 'EBT';
    } else if (req.method === 'CARD_CONTACTLESS') {
      cardBrand = 'TAP CONTACTLESS VISA';
    }

    const authCode = `${authPrefix}${Math.floor(100000 + Math.random() * 899999)}`;
    const monthlyInstallment = months > 1 ? Number((req.amount / months).toFixed(2)) : null;

    return {
      approved: true,
      cardBrand: months > 1 ? `${cardBrand} (${months} MSI 0%)` : cardBrand,
      cardLast4: last4,
      authCode,
      terminalTxId: `tx_${req.method.toLowerCase()}_${Date.now()}`,
      message: months > 1 ? `APPROVED — ${months}× $${monthlyInstallment?.toFixed(2)}/mo (0% APR MSI)` : 'APPROVED',
      entryMode: req.method,
      installmentMonths: months,
      monthlyInstallment,
    };
  },

  /**
   * Generates formatted 80mm thermal receipt text + ESC/POS payload
   */
  buildThermalReceipt(data: ReceiptFormatData) {
    const text = formatEscPosReceiptText(data);
    // Standard ESC/POS init (0x1B 0x40), text, feed 4 lines, partial cut (0x1D 0x56 0x42 0x00)
    const escPosBase64 = Buffer.concat([
      Buffer.from([0x1b, 0x40]),
      Buffer.from(text + '\n\n\n\n', 'utf8'),
      Buffer.from([0x1d, 0x56, 0x42, 0x00]),
    ]).toString('base64');

    return { text, escPosBase64, paperWidthMm: 80 };
  },
};
