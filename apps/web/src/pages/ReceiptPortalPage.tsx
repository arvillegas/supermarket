import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { FileText, Printer, CheckCircle2 } from 'lucide-react';
import { formatUsd } from '@supermercado/shared';
import { apiGet, apiPost } from '../lib/api';
import { useI18n } from '../lib/i18n';

export function ReceiptPortalPage() {
  const { receiptNumber } = useParams();
  const { t } = useI18n();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [companyName, setCompanyName] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [taxExemptId, setTaxExemptId] = useState('');
  const [billingAddress, setBillingAddress] = useState('Austin, TX 78704');
  const [email, setEmail] = useState('');
  const [invoice, setInvoice] = useState<any>(null);

  useEffect(() => {
    if (!receiptNumber) return;
    apiGet(`/pos/sales/receipt/${receiptNumber}`)
      .then((res) => {
        setData(res);
        setCustomerName(res.sale.customerName || '');
        setTaxExemptId(res.sale.taxExemptId || '');
        setEmail(res.sale.customerEmail || '');
        if (res.sale.invoices?.length > 0) setInvoice(res.sale.invoices[0]);
      })
      .catch((err) => setError(err.message));
  }, [receiptNumber]);

  const handleIssueInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    const inv = await apiPost('/invoices', {
      receiptNumber,
      customerName,
      companyName,
      taxExemptId,
      billingAddress,
      email,
    });
    setInvoice(inv);
  };

  if (error) return <div className="p-8 text-center text-rose-400">{error}</div>;
  if (!data) return <div className="p-8 text-center text-slate-400">Loading Receipt...</div>;

  return (
    <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6">
      <div className="space-y-3">
        <h1 className="text-lg font-black text-white flex items-center gap-2">
          <FileText className="w-5 h-5 text-emerald-400" />
          {t('Ticket Digital', 'Digital Receipt')} — {receiptNumber}
        </h1>
        <div className="receipt-paper rounded-xl p-5 text-xs whitespace-pre overflow-x-auto">
          {data.receipt.text}
        </div>
        <button
          onClick={() => window.print()}
          className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white flex items-center justify-center gap-2 cursor-pointer"
        >
          <Printer className="w-4 h-4" /> {t('Imprimir / Guardar PDF', 'Print / Save PDF')}
        </button>
      </div>

      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
        <h2 className="font-bold text-white text-base">
          {t('Generar Factura Comercial (US B2B / Tax-Exempt Invoice)', 'Generate Commercial / Tax-Exempt Invoice')}
        </h2>

        {invoice ? (
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/40 p-4 space-y-2 text-xs">
            <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
              <CheckCircle2 className="w-5 h-5" /> Invoice {invoice.invoiceNumber} Issued
            </div>
            <div className="text-slate-200 space-y-1">
              <div><strong>Bill To:</strong> {invoice.companyName || invoice.customerName}</div>
              {invoice.taxExemptId && <div><strong>Tax-Exempt / Resale ID:</strong> {invoice.taxExemptId}</div>}
              <div><strong>Address:</strong> {invoice.billingAddress}</div>
              <div><strong>Email:</strong> {invoice.email}</div>
              <div className="pt-2 border-t border-emerald-500/20 flex justify-between font-bold text-base text-white">
                <span>Total Paid:</span>
                <span>{formatUsd(invoice.total)}</span>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleIssueInvoice} className="space-y-3 text-xs">
            <input
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder={t('Nombre completo', 'Full Name')}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
            />
            <input
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder={t('Empresa / Restaurante (Opcional)', 'Company / LLC (Optional)')}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
            />
            <input
              value={taxExemptId}
              onChange={(e) => setTaxExemptId(e.target.value)}
              placeholder="Tax-Exempt / Resale Certificate ID (Optional)"
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
            />
            <input
              required
              value={billingAddress}
              onChange={(e) => setBillingAddress(e.target.value)}
              placeholder="Billing Address"
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
            />
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="billing@company.com"
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
            />
            <button className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-bold text-white cursor-pointer">
              {t('Emitir Invoice Oficial', 'Issue Commercial Invoice')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
