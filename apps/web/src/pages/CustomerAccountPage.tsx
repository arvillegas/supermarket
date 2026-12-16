import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Wallet,
  Award,
  ShoppingBag,
  Sparkles,
  Clock,
  CheckCircle2,
  ArrowRight,
  Mail,
  Link2,
  Unlink,
} from 'lucide-react';
import { formatUsd } from '@supermercado/shared';
import { apiGet, apiPost } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { useAuth } from '../lib/auth';
import { GoogleLogo, AppleLogo, buildOAuthStartUrl } from '../components/SocialCustomerAuth';

export function CustomerAccountPage() {
  const { t } = useI18n();
  const { unlinkSocialProvider } = useAuth();
  const [data, setData] = useState<any>(null);
  const [offers, setOffers] = useState<any>(null);
  const [spot, setSpot] = useState('Spot #3');
  const [msg, setMsg] = useState<string | null>(null);
  const [viewingEmail, setViewingEmail] = useState<any>(null);
  const [appleConfigured, setAppleConfigured] = useState(false);

  const load = () => {
    apiGet('/customer/me').then(setData).catch(console.error);
    apiGet('/offers').then(setOffers).catch(console.error);
  };

  useEffect(() => {
    load();
    apiGet('/auth/oauth/config')
      .then((cfg) => setAppleConfigured(Boolean(cfg?.appleConfigured)))
      .catch(() => {});
  }, []);

  const handleClipCoupon = async (couponId: string, code: string) => {
    await apiPost(`/coupons/${couponId}/clip`, {});
    setMsg(`🎟️ Coupon ${code} clipped to your wallet! Apply it in Online Shop (/shop).`);
    load();
  };

  const handleArrive = async (orderId: string) => {
    await apiPost(`/orders/${orderId}/curbside-arrive`, { parkingSpot: spot });
    setMsg(`🚗 Check-in sent for ${spot}! An associate is bringing your order out.`);
    load();
  };

  const handleUnlink = async (provider: 'GOOGLE' | 'APPLE') => {
    await unlinkSocialProvider(provider);
    setMsg(
      provider === 'GOOGLE'
        ? t('Cuenta de Google desvinculada de tu perfil.', 'Google Account unlinked from your profile.')
        : t('Cuenta de Apple desvinculada de tu perfil.', 'Apple Account unlinked from your profile.'),
    );
    load();
  };

  if (!data) return <div className="p-8 text-center text-xs text-slate-400">Loading Rewards Wallet & Order History...</div>;

  const { user, wallet, transactions, orders } = data;
  const tierProgress =
    wallet.tier === 'GOLD'
      ? 100
      : wallet.tier === 'SILVER'
        ? Math.min(100, Math.round(((wallet.points - 300) / 700) * 100))
        : Math.min(100, Math.round((wallet.points / 300) * 100));

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Loyalty Wallet Hero */}
      <div className="rounded-3xl bg-gradient-to-br from-emerald-950/80 via-slate-900 to-indigo-950/60 border border-emerald-500/40 p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-black">
            <Award className="w-3.5 h-3.5" /> FreshMarket Rewards • {wallet.tier} MEMBER
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-white">{user.name}</h1>
          <p className="text-xs text-slate-300">{user.email} • {wallet.earnRate}</p>
          <div className="pt-2 max-w-sm space-y-1">
            <div className="flex justify-between text-[11px] text-slate-300">
              <span>{wallet.tier}</span>
              <span>
                {wallet.nextTier === 'MAX'
                  ? t('¡Nivel Máximo!', 'Max Tier Reached!')
                  : `${wallet.pointsToNextTier} pts → ${wallet.nextTier}`}
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-950 overflow-hidden">
              <div className="h-full bg-gradient-to-r from-emerald-400 to-amber-400" style={{ width: `${tierProgress}%` }} />
            </div>
          </div>
        </div>

        <div className="w-full md:w-auto rounded-2xl bg-slate-950/80 border border-emerald-500/30 p-5 text-center space-y-2 min-w-[230px]">
          <div className="text-xs text-slate-400 flex items-center justify-center gap-1.5">
            <Wallet className="w-4 h-4 text-emerald-400" /> {t('Monedero de Puntos', 'Points Wallet Balance')}
          </div>
          <div className="text-4xl font-black text-emerald-400">{formatUsd(wallet.usdBalance)}</div>
          <div className="text-xs font-mono font-bold text-amber-300">{wallet.points} pts</div>
          <Link
            to="/shop"
            className="mt-2 inline-flex items-center justify-center gap-1.5 w-full py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs"
          >
            {t('Usar en Tienda Online', 'Redeem in Online Shop')} <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {msg && (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/40 px-4 py-2.5 text-xs font-semibold text-emerald-200">
          {msg}
        </div>
      )}

      {/* LINKED ACCOUNTS (GOOGLE ACCOUNT & APPLE ACCOUNT) */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-black text-white text-sm flex items-center gap-2">
              <Link2 className="w-4 h-4 text-emerald-400" />
              {appleConfigured
                ? t('Cuentas Vinculadas (Google y Apple)', 'Linked Accounts (Google & Apple)')
                : t('Cuenta Vinculada (Google Account)', 'Linked Account (Google Account)')}
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {appleConfigured
                ? t(
                    'Liga tu cuenta de Google o Apple directamente a tu perfil para iniciar sesión en 1 clic.',
                    'Link your Google or Apple account directly to your FreshMarket profile for 1-click sign-in.',
                  )
                : t(
                    'Liga tu cuenta de Google directamente a tu perfil para iniciar sesión en 1 clic.',
                    'Link your Google account directly to your FreshMarket profile for 1-click sign-in.',
                  )}
            </p>
          </div>
        </div>

        <div className={`grid grid-cols-1 ${appleConfigured || user.appleId ? 'md:grid-cols-2' : ''} gap-3 text-xs`}>
          {/* Google Link Card */}
          <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-9 h-9 rounded-xl border border-slate-200 flex items-center justify-center shrink-0"
                style={{ backgroundColor: '#ffffff' }}
              >
                <GoogleLogo className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="font-black text-white flex items-center gap-1.5">
                  Google Account
                  {user.googleId && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 text-[9px] font-black">
                      ✓ {t('Vinculada', 'Linked')}
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  {user.googleEmail || t('No vinculada todavía', 'Not linked yet')}
                </div>
              </div>
            </div>

            {user.googleId ? (
              <button
                type="button"
                onClick={() => handleUnlink('GOOGLE')}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-300 hover:text-rose-400 font-bold text-[11px] flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <Unlink className="w-3 h-3" /> {t('Desvincular', 'Unlink')}
              </button>
            ) : (
              <a
                href={buildOAuthStartUrl('google', '/account', true)}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] shrink-0"
              >
                {t('Vincular Google', 'Link Google')}
              </a>
            )}
          </div>

          {/* Apple Link Card (hidden until Apple Services ID is configured) */}
          {(appleConfigured || user.appleId) && (
            <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="fm-solid-brand w-9 h-9 rounded-xl bg-neutral-900 text-white flex items-center justify-center shrink-0">
                  <AppleLogo className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="font-black text-white flex items-center gap-1.5">
                    Apple Account
                    {user.appleId && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 text-[9px] font-black">
                        ✓ {t('Vinculada', 'Linked')}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {user.appleEmail || t('No vinculada todavía', 'Not linked yet')}
                  </div>
                </div>
              </div>

              {user.appleId ? (
                <button
                  type="button"
                  onClick={() => handleUnlink('APPLE')}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-300 hover:text-rose-400 font-bold text-[11px] flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Unlink className="w-3 h-3" /> {t('Desvincular', 'Unlink')}
                </button>
              ) : (
                <a
                  href={buildOAuthStartUrl('apple', '/account', true)}
                  className="fm-solid-brand px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-black text-white font-bold text-[11px] shrink-0"
                >
                  {t('Vincular Apple', 'Link Apple')}
                </a>
              )}
            </div>
          )}
        </div>
      </div>

      {/* BUY IT AGAIN + CLIP DIGITAL COUPONS */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {data.frequentProducts?.length > 0 && (
          <div className="lg:col-span-7 rounded-2xl bg-slate-900 border border-emerald-500/30 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-white text-sm">
                🔄 {t('Tus Productos Más Comprados (Siguiente Compra)', 'Your Most-Bought Products (Buy It Again)')}
              </h2>
              <Link to="/shop" className="text-xs font-bold text-emerald-400 hover:underline whitespace-nowrap shrink-0">
                {t('Ir a Comprar →', 'Shop Now →')}
              </Link>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {data.frequentProducts.slice(0, 6).map((fp: any) => (
                <div key={fp.product.id} className="rounded-xl bg-slate-950 border border-slate-800 p-3 text-xs space-y-1">
                  <div className="flex justify-between items-center">
                    <span className="text-2xl">{fp.product.imageEmoji}</span>
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-black">
                      {fp.timesBought}×
                    </span>
                  </div>
                  <div className="font-bold text-white line-clamp-2">{fp.product.nameEn}</div>
                  <div className="font-black text-emerald-400">{formatUsd(fp.product.price)}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {offers?.coupons?.length > 0 && (
          <div className={`${data.frequentProducts?.length > 0 ? 'lg:col-span-5' : 'lg:col-span-12'} rounded-2xl bg-slate-900 border border-pink-500/30 p-5 space-y-3`}>
            <h2 className="font-bold text-white text-sm">🎟️ {t('Cupones Digitales (Activar en Monedero)', 'Digital Coupons (Clip-to-Wallet)')}</h2>
            <div className="space-y-2">
              {offers.coupons.map((cp: any) => (
                <div key={cp.id} className="rounded-xl bg-slate-950 border border-dashed border-pink-500/40 p-3 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-mono font-black text-pink-300">{cp.code}</div>
                    <div className="text-white font-semibold">{cp.titleEn}</div>
                    <div className="text-[10px] text-slate-400">Min: {formatUsd(cp.minPurchaseUsd)}</div>
                  </div>
                  {cp.isClipped ? (
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 text-[10px] font-bold shrink-0">
                      ✓ {t('Activado', 'Clipped')}
                    </span>
                  ) : (
                    <button
                      onClick={() => handleClipCoupon(cp.id, cp.code)}
                      className="px-3 py-1.5 rounded-lg bg-pink-600 hover:bg-pink-500 text-white font-bold text-[11px] shrink-0 cursor-pointer"
                    >
                      {t('+ Activar', '+ Clip')}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Order History */}
        <div className="lg:col-span-7 rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
          <h2 className="font-bold text-white text-sm flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-pink-400" />
            {t('Mi Historial de Pedidos', 'My Order History')} ({orders.length})
          </h2>

          {orders.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              {t('Aún no tienes pedidos. ¡Haz tu primera compra en la Tienda Online!', 'No orders yet. Place your first order in the Online Shop!')}
            </div>
          ) : (
            <div className="space-y-3">
              {orders.map((o: any) => (
                <div key={o.id} className="rounded-xl bg-slate-950 border border-slate-800 p-4 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-black text-white text-sm">{o.orderNumber}</span>
                      <span className="px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 text-[10px] font-bold">
                        {o.status}
                      </span>
                    </div>
                    <span className="font-black text-emerald-400 text-sm">{formatUsd(o.total)}</span>
                  </div>

                  <div className="text-[11px] text-slate-400 flex flex-wrap gap-3">
                    <span><Clock className="w-3 h-3 inline mr-1" />{new Date(o.createdAt).toLocaleDateString()}</span>
                    <span>{o.fulfillmentType}</span>
                    <span>PIN: <strong className="font-mono text-amber-300">{o.deliveryPin}</strong></span>
                  </div>

                  <div className="text-[11px] text-slate-300 bg-slate-900 rounded-lg p-2">
                    {o.items.map((it: any) => `${it.requestedQty}× ${it.productName}`).join(' • ')}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex gap-2 text-[10px]">
                      {o.pointsEarned > 0 && (
                        <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-bold">
                          +{o.pointsEarned} pts
                        </span>
                      )}
                      {o.loyaltyDiscount > 0 && (
                        <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 font-bold">
                          -{formatUsd(o.loyaltyDiscount)} wallet
                        </span>
                      )}
                    </div>

                    {o.fulfillmentType === 'CURBSIDE_PICKUP' && o.status === 'READY_FOR_PICKUP' && (
                      <div className="flex gap-1.5">
                        <input
                          value={spot}
                          onChange={(e) => setSpot(e.target.value)}
                          className="w-20 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-white"
                        />
                        <button
                          onClick={() => handleArrive(o.id)}
                          className="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[11px] cursor-pointer"
                        >
                          🚗 {t('¡Ya llegué!', "I'm Here!")}
                        </button>
                      </div>
                    )}
                    {o.status === 'DELIVERED' && (
                      <span className="text-[11px] text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> {t('Entregado', 'Delivered')}
                      </span>
                    )}
                    <button
                      onClick={async () => {
                        await apiPost(`/orders/${o.id}/resend-email`, {});
                        setMsg(`📧 Summary email resent for ${o.orderNumber}!`);
                        load();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-[10px] flex items-center gap-1 cursor-pointer"
                    >
                      <Mail className="w-3 h-3 text-emerald-400" /> {t('Reenviar Email', 'Email Summary')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Points Ledger */}
        <div className="lg:col-span-5 space-y-5">
          {/* Email Summaries Inbox */}
          <div className="rounded-2xl bg-slate-900 border border-emerald-500/30 p-5 space-y-3">
            <h2 className="font-bold text-white text-sm flex items-center gap-2">
              <Mail className="w-4 h-4 text-emerald-400" />
              {t('Resúmenes Enviados a tu Email', 'Emailed Receipts & Order Summaries')} ({data.emails?.length || 0})
            </h2>
            {!data.emails?.length ? (
              <div className="text-xs text-slate-500 py-3">{t('Sin correos enviados aún.', 'No emailed summaries yet.')}</div>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {data.emails.map((em: any) => (
                  <button
                    key={em.id}
                    onClick={() => setViewingEmail(em)}
                    className="w-full text-left rounded-xl bg-slate-950 hover:bg-slate-800/80 border border-slate-800 p-3 text-xs space-y-1 cursor-pointer transition-colors"
                  >
                    <div className="flex justify-between items-center gap-2">
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[9px] font-bold">
                        {em.type}
                      </span>
                      <span className="text-[10px] text-slate-500">{new Date(em.sentAt).toLocaleString()}</span>
                    </div>
                    <div className="font-bold text-white truncate">{em.subject}</div>
                    <div className="text-[10px] text-sky-400">{t('Clic para ver correo HTML →', 'Click to preview HTML email →')}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
            <h2 className="font-bold text-white text-sm flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              {t('Movimientos de Puntos', 'Points Wallet Ledger')}
            </h2>
            <div className="divide-y divide-slate-800">
              {transactions.map((tx: any) => (
                <div key={tx.id} className="py-3 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-white">{tx.description}</div>
                    <div className="text-[10px] text-slate-500">
                      {tx.type} • {new Date(tx.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                  <div className={`font-mono font-black shrink-0 ${tx.points >= 0 ? 'text-emerald-400' : 'text-amber-300'}`}>
                    {tx.points >= 0 ? '+' : ''}
                    {tx.points} pts
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* EMAIL HTML PREVIEW MODAL */}
      {viewingEmail && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-emerald-500/40 rounded-2xl max-w-xl w-full p-5 space-y-3 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs text-emerald-400 font-bold">📧 To: {viewingEmail.toEmail}</div>
                <div className="font-bold text-white text-sm">{viewingEmail.subject}</div>
              </div>
              <button onClick={() => setViewingEmail(null)} className="text-slate-400 hover:text-white cursor-pointer">✕</button>
            </div>
            <div
              className="rounded-xl overflow-hidden bg-white"
              dangerouslySetInnerHTML={{ __html: viewingEmail.htmlBody }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
