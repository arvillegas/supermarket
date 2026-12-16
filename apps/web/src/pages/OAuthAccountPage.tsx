import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ShieldCheck, ArrowLeft, EyeOff, Link2, CheckCircle2, Settings } from 'lucide-react';
import { apiGet } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { GoogleLogo, AppleLogo, SocialCustomerAuth } from '../components/SocialCustomerAuth';

export function OAuthAccountPage() {
  const { provider: rawProvider } = useParams();
  const provider = rawProvider?.toLowerCase() === 'apple' ? 'APPLE' : 'GOOGLE';
  const [params] = useSearchParams();
  const nextPath = params.get('next') || '/account';
  const isLinking = params.get('link') === '1';

  const { t } = useI18n();
  const { user, loginWithSocial } = useAuth();
  const navigate = useNavigate();

  const [oauthConfig, setOauthConfig] = useState<any>(null);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [hideMyEmail, setHideMyEmail] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isGoogle = provider === 'GOOGLE';

  useEffect(() => {
    apiGet('/auth/oauth/config')
      .then(setOauthConfig)
      .catch(() => {});
  }, [provider]);

  useEffect(() => {
    if (isLinking && user) {
      setName(user.name);
      if (isGoogle && user.googleEmail) setEmail(user.googleEmail);
      if (!isGoogle && user.appleEmail) setEmail(user.appleEmail);
    }
  }, [isLinking, user, isGoogle]);

  const handleLocalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await loginWithSocial({
        provider,
        email: email.trim(),
        name: name.trim() || email.split('@')[0],
        hideMyEmail: !isGoogle ? hideMyEmail : false,
        linkToCurrentUser: isLinking && Boolean(user),
      });
      navigate(nextPath);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const isProviderConfigured = isGoogle ? Boolean(oauthConfig?.googleConfigured) : Boolean(oauthConfig?.appleConfigured);

  return (
    <div className="max-w-md mx-auto py-6 sm:py-10 space-y-4">
      <Link
        to={isLinking ? '/account' : '/register'}
        className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-white"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        {isLinking ? t('Volver a Mi Cuenta', 'Back to My Account') : t('Volver al registro', 'Back to sign up')}
      </Link>

      <div className="rounded-3xl bg-slate-900 border border-slate-800 shadow-xl overflow-hidden">
        <div className="px-6 pt-7 pb-5 text-center border-b border-slate-800 space-y-2.5">
          <div
            className={`w-12 h-12 rounded-2xl mx-auto flex items-center justify-center shadow-sm border ${
              isGoogle
                ? 'bg-white border-slate-200 text-slate-900'
                : 'fm-solid-brand bg-neutral-900 border-neutral-800 text-white'
            }`}
            style={isGoogle ? { backgroundColor: '#ffffff' } : undefined}
          >
            {isGoogle ? <GoogleLogo className="w-6 h-6" /> : <AppleLogo className="w-6 h-6" />}
          </div>

          <h1 className="text-xl font-black text-white">
            {isGoogle
              ? t('Iniciar sesión con Google', 'Sign in with Google')
              : t('Iniciar sesión con Apple ID', 'Sign in with Apple ID')}
          </h1>

          <p className="text-xs text-slate-400">
            {isLinking && user
              ? t(
                  `Vincula tu cuenta de ${isGoogle ? 'Google' : 'Apple'} a tu perfil de FreshMarket (${user.email}).`,
                  `Link your ${isGoogle ? 'Google' : 'Apple'} account to your FreshMarket profile (${user.email}).`,
                )
              : t(
                  `Autoriza tu cuenta de ${isGoogle ? 'Google' : 'Apple'} para continuar a FreshMarket USA.`,
                  `Authorize your ${isGoogle ? 'Google' : 'Apple'} account to continue to FreshMarket USA.`,
                )}
          </p>
        </div>

        <div className="p-6 space-y-4 text-xs">
          {isLinking && user && (
            <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/35 px-3.5 py-2.5 text-emerald-400 font-bold flex items-center gap-2">
              <Link2 className="w-4 h-4 shrink-0" />
              <span>
                {t('Cuenta destino:', 'Linking to:')} {user.name} ({user.email})
              </span>
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-3.5 py-2.5 text-rose-400 font-semibold">
              ⚠️ {error}
            </div>
          )}

          {/* If Admin already configured Google/Apple Client ID, show the real SDK button */}
          {isProviderConfigured ? (
            <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/35 p-4 space-y-3 text-center">
              <div className="font-black text-emerald-400 flex items-center justify-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                {isGoogle
                  ? t('Elige tu cuenta de Google para autorizar:', 'Choose your Google account to authorize:')
                  : t('Autoriza con tu Apple ID:', 'Authorize with your Apple ID:')}
              </div>
              <SocialCustomerAuth nextPath={nextPath} linkToCurrent={isLinking} enableOneTap />
            </div>
          ) : (
            <form onSubmit={handleLocalSubmit} className="space-y-3.5">
              <div>
                <label className="block text-slate-400 font-bold mb-1.5">
                  {isGoogle
                    ? t('Correo de tu cuenta de Google *', 'Your Google Account Email *')
                    : t('Tu Apple ID (correo de iCloud / Apple) *', 'Your Apple ID Email *')}
                </label>
                <input
                  autoFocus
                  required={!hideMyEmail}
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={isGoogle ? 'tu.nombre@gmail.com' : 'tu.nombre@icloud.com'}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-3 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-slate-400 font-bold mb-1.5">
                  {t('Tu nombre completo *', 'Your Full Name *')}
                </label>
                <input
                  required
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('Ej. Carlos Rivera', 'e.g. Carlos Rivera')}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-3 text-sm text-white"
                />
              </div>

              {!isGoogle && (
                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-950/75 border border-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hideMyEmail}
                    onChange={(e) => setHideMyEmail(e.target.checked)}
                    className="mt-0.5 accent-emerald-500"
                  />
                  <div>
                    <div className="font-bold text-white flex items-center gap-1.5">
                      <EyeOff className="w-3.5 h-3.5 text-indigo-400" />
                      {t('Ocultar mi correo electrónico (Hide My Email)', 'Hide My Email (Private Relay)')}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {t(
                        'Genera un correo privado @privaterelay.appleid.com ligado a tu cuenta.',
                        'Generates a private @privaterelay.appleid.com address linked to your account.',
                      )}
                    </div>
                  </div>
                </label>
              )}

              <button
                type="submit"
                disabled={busy}
                className={`w-full py-3 rounded-xl font-black text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-50 transition-colors ${
                  isGoogle
                    ? 'bg-blue-600 hover:bg-blue-500 text-white'
                    : 'fm-solid-brand bg-neutral-900 hover:bg-black text-white'
                }`}
              >
                {isGoogle ? <GoogleLogo className="w-4 h-4" /> : <AppleLogo className="w-4 h-4" />}
                {busy
                  ? t('Conectando...', 'Connecting...')
                  : isLinking
                    ? t(`Vincular ${isGoogle ? 'Google' : 'Apple'} a Mi Cuenta`, `Link ${isGoogle ? 'Google' : 'Apple'} to My Account`)
                    : t(`Continuar con ${isGoogle ? 'Google' : 'Apple'}`, `Continue with ${isGoogle ? 'Google' : 'Apple'}`)}
              </button>
            </form>
          )}

          <div className="pt-2 border-t border-slate-800 flex items-start gap-2 text-[11px] text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              {t(
                'Tu cuenta quedará ligada a tu perfil de FreshMarket Rewards (+100 pts de regalo para clientes nuevos).',
                'Your account is linked to your FreshMarket Rewards profile (+100 bonus pts for new members).',
              )}
            </span>
          </div>
        </div>
      </div>

      {/* Only visible if the logged-in user is ADMIN */}
      {user?.role === 'ADMIN' && (
        <div className="text-center">
          <Link
            to="/admin?tab=users"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-400 hover:underline"
          >
            <Settings className="w-3.5 h-3.5" />
            {t('Admin: Configurar Client IDs de Google/Apple en ERP →', 'Admin: Configure Google/Apple Client IDs in ERP →')}
          </Link>
        </div>
      )}
    </div>
  );
}
