import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Gift, PlusCircle, RefreshCw } from 'lucide-react';
import { formatUsd } from '@supermercado/shared';
import { apiGet, apiPost } from '../../lib/api';
import { useI18n } from '../../lib/i18n';

export function GiftCardsPanel({
  readOnly = false,
  onNotify,
}: {
  readOnly?: boolean;
  onNotify: (msg: string) => void;
}) {
  const { t } = useI18n();
  const [cards, setCards] = useState<any[]>([]);
  const [type, setType] = useState<'GIFT_CARD' | 'STORE_CREDIT'>('GIFT_CARD');
  const [amount, setAmount] = useState('50');
  const [issuedToName, setIssuedToName] = useState('');

  const load = () => apiGet('/gift-cards').then(setCards).catch(console.error);
  useEffect(() => {
    load();
  }, []);

  const handleIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    const card = await apiPost('/gift-cards', { type, amount: Number(amount), issuedToName });
    setIssuedToName('');
    onNotify(`🎁 Issued ${card.cardNumber} with balance ${formatUsd(card.balance)}!`);
    load();
  };

  const handleReload = async (card: any) => {
    const updated = await apiPost(`/gift-cards/${card.id}/reload`, { amount: 25 });
    onNotify(`💳 Reloaded +$25.00 to ${updated.cardNumber} (New balance: ${formatUsd(updated.balance)})`);
    load();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {!readOnly && (
        <form onSubmit={handleIssue} className="lg:col-span-4 rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3 text-xs h-fit">
          <h2 className="font-bold text-white text-sm flex items-center gap-2">
            <Gift className="w-4 h-4 text-pink-400" />
            {t('Emitir Gift Card o Store Credit', 'Issue Gift Card / Store Credit')}
          </h2>
          <select value={type} onChange={(e) => setType(e.target.value as any)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white">
            <option value="GIFT_CARD">Gift Card (GC-FM-...)</option>
            <option value="STORE_CREDIT">Store Credit (SC-FM-...)</option>
          </select>
          <input required value={issuedToName} onChange={(e) => setIssuedToName(e.target.value)} placeholder={t('Nombre del cliente / destinatario', 'Recipient / Customer Name')} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
          <div className="grid grid-cols-4 gap-1.5">
            {['25', '50', '100', '150'].map((v) => (
              <button type="button" key={v} onClick={() => setAmount(v)} className={`py-1.5 rounded-lg font-bold cursor-pointer ${amount === v ? 'bg-pink-500 text-white' : 'bg-slate-950 text-slate-300 border border-slate-800'}`}>
                ${v}
              </button>
            ))}
          </div>
          <input required type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount USD" className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
          <button className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer">
            <PlusCircle className="w-4 h-4" /> {t('Emitir Tarjeta con QR', 'Issue Card with QR')}
          </button>
        </form>
      )}

      <div className={`${readOnly ? 'lg:col-span-12' : 'lg:col-span-8'} grid grid-cols-1 md:grid-cols-2 gap-4`}>
        {cards.map((c) => (
          <div
            key={c.id}
            className={`rounded-2xl p-4 border flex flex-col justify-between gap-3 ${
              c.type === 'STORE_CREDIT'
                ? 'bg-gradient-to-br from-sky-950/60 to-slate-900 border-sky-500/40'
                : 'bg-gradient-to-br from-pink-950/50 to-slate-900 border-pink-500/40'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-slate-950 text-amber-300">
                  {c.type.replace('_', ' ')} • {c.status}
                </span>
                <div className="font-mono font-black text-white text-base">{c.cardNumber}</div>
                <div className="text-xs text-slate-300">{c.issuedToName}</div>
                <div className="text-2xl font-black text-emerald-400 pt-1">{formatUsd(c.balance)}</div>
                <div className="text-[10px] text-slate-400">Initial: {formatUsd(c.initialBalance)}</div>
              </div>
              <div className="bg-white p-1.5 rounded-lg shrink-0">
                <QRCodeSVG value={c.cardNumber} size={68} />
              </div>
            </div>

            {!readOnly && (
              <div className="flex items-center justify-between pt-2 border-t border-white/10 text-xs">
                <span className="text-[10px] text-slate-400">{t('Usable en /pos y /shop', 'Redeemable in /pos & /shop')}</span>
                <button
                  onClick={() => handleReload(c)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-emerald-600 text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" /> +$25 Reload
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
