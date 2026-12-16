import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { API_BASE, apiGet } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';

declare global {
  interface Window {
    google?: any;
    AppleID?: any;
  }
}

interface OAuthPublicConfig {
  googleClientId: string | null;
  appleClientId: string | null;
  googleConfigured: boolean;
  appleConfigured: boolean;
  publicUrl: string;
}

const cachedScriptPromises: Record<string, Promise<void> | undefined> = {};
function loadExternalScript(src: string): Promise<void> {
  const existing = cachedScriptPromises[src];
  if (existing) return existing;
  const p = new Promise<void>((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(script);
  });
  cachedScriptPromises[src] = p;
  return p;
}

export function GoogleLogo({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.54-5.17 3.54-8.87z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.1A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.29a7.12 7.12 0 0 1 0-4.58V6.61H1.29a12 12 0 0 0 0 10.78l3.99-3.1z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.25 2.69 1.29 6.61l3.99 3.1c.95-2.85 3.6-4.96 6.72-4.96z"
      />
    </svg>
  );
}

export function AppleLogo({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09l.01-.01zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z" />
    </svg>
  );
}

export function buildOAuthStartUrl(provider: 'google' | 'apple', nextPath = '/account', linkToCurrent = false) {
  const qs = new URLSearchParams({ next: nextPath });
  if (linkToCurrent) {
    const token = localStorage.getItem('fm_token');
    if (token) qs.set('linkToken', token);
  }
  return `${API_BASE}/auth/oauth/${provider}?${qs.toString()}`;
}

export function SocialCustomerAuth({
  nextPath,
  linkToCurrent = false,
  compact = false,
  enableOneTap = true,
  onSuccess,
}: {
  nextPath?: string;
  linkToCurrent?: boolean;
  compact?: boolean;
  enableOneTap?: boolean;
  onSuccess?: (result: any) => void;
}) {
  const { lang, t } = useI18n();
  const { user, loginWithGoogleIdToken, loginWithAppleIdToken } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const targetNext = nextPath || (location.pathname === '/shop' ? '/shop' : '/account');

  const [oauthConfig, setOauthConfig] = useState<OAuthPublicConfig | null>(null);
  const [gisReady, setGisReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [btnWidth, setBtnWidth] = useState<number>(compact ? 220 : 280);
  const containerRef = useRef<HTMLDivElement>(null);
  const googleBtnRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    apiGet('/auth/oauth/config')
      .then(setOauthConfig)
      .catch(() => {});
  }, []);

  // Measure available container width dynamically so Google GIS iframe NEVER overflows or overlaps
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateWidth = () => {
      const avail = Math.floor(el.getBoundingClientRect().width);
      if (avail <= 0) return;
      if (compact) {
        setBtnWidth(Math.max(200, Math.min(230, avail)));
      } else {
        setBtnWidth(Math.max(200, Math.min(360, avail)));
      }
    };
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, [compact]);

  // Load official Google Identity Services SDK (Chrome One Tap + Personalized Google Account Button)
  useEffect(() => {
    if (!oauthConfig?.googleClientId) return;
    let cancelled = false;

    loadExternalScript('https://accounts.google.com/gsi/client')
      .then(() => {
        if (cancelled || !window.google?.accounts?.id) return;

        window.google.accounts.id.initialize({
          client_id: oauthConfig.googleClientId,
          ux_mode: 'popup',
          auto_select: false,
          callback: async (response: { credential?: string }) => {
            if (!response.credential) return;
            setError(null);
            try {
              const res = await loginWithGoogleIdToken(response.credential, linkToCurrent);
              if (onSuccess) onSuccess(res);
              else navigate(targetNext);
            } catch (err: any) {
              setError(err.message || 'Google sign-in failed');
            }
          },
        });

        if (googleBtnRef.current) {
          googleBtnRef.current.innerHTML = '';
          window.google.accounts.id.renderButton(googleBtnRef.current, {
            type: 'standard',
            theme: 'outline',
            size: 'large',
            text: linkToCurrent ? 'continue_with' : 'continue_with',
            shape: 'rectangular',
            locale: lang === 'es' ? 'es' : 'en',
            width: btnWidth,
          });
          setGisReady(true);
        }

        // Real Chrome Google One Tap: auto-detects active Chrome Google session & asks to authorize!
        if (enableOneTap && !user && !linkToCurrent) {
          try {
            window.google.accounts.id.prompt();
          } catch {
            // ignore One Tap suppression
          }
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [oauthConfig?.googleClientId, lang, linkToCurrent, compact, btnWidth]);

  // Real Sign in with Apple JS SDK Popup
  const handleAppleClick = async () => {
    setError(null);
    if (oauthConfig?.appleClientId) {
      try {
        await loadExternalScript(
          'https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js',
        );
        if (window.AppleID?.auth) {
          window.AppleID.auth.init({
            clientId: oauthConfig.appleClientId,
            scope: 'name email',
            redirectURI: `${(oauthConfig as any).apiPublicUrl || oauthConfig.publicUrl}/api/auth/oauth/apple/callback`,
            usePopup: true,
          });
          const appleResp = await window.AppleID.auth.signIn();
          const idToken = appleResp?.authorization?.id_token;
          if (idToken) {
            const res = await loginWithAppleIdToken(idToken, appleResp?.user, linkToCurrent);
            if (onSuccess) onSuccess(res);
            else navigate(targetNext);
            return;
          }
        }
      } catch (err: any) {
        if (err?.error !== 'popup_closed_by_user') {
          setError(err?.message || 'Apple sign-in failed');
        }
        return;
      }
    }

    // Fallback: route to /api/auth/oauth/apple -> /oauth/apple (where user can enter Apple Client ID or test locally)
    window.location.href = buildOAuthStartUrl('apple', targetNext, linkToCurrent);
  };

  const handleGoogleFallbackClick = () => {
    window.location.href = buildOAuthStartUrl('google', targetNext, linkToCurrent);
  };

  return (
    <div ref={containerRef} className="w-full space-y-2">
      <div
        className={
          compact
            ? 'flex flex-wrap items-center gap-2.5'
            : 'flex flex-col items-center gap-2.5 w-full'
        }
      >
        {/* Official Personalized Chrome Google Button when GOOGLE_CLIENT_ID is active */}
        {oauthConfig?.googleClientId ? (
          <div
            className="flex items-center justify-center min-h-[40px] max-w-full overflow-hidden"
            style={{ width: compact ? undefined : `${btnWidth}px` }}
          >
            <div ref={googleBtnRef} className="max-w-full" />
            {!gisReady && (
              <button
                type="button"
                onClick={handleGoogleFallbackClick}
                className="w-full h-[40px] px-3 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs font-bold flex items-center justify-center gap-2"
                style={{ backgroundColor: '#ffffff', color: '#0f172a', width: `${btnWidth}px` }}
              >
                <GoogleLogo className="w-4 h-4 shrink-0" />
                <span>{t('Cargando Google...', 'Loading Google...')}</span>
              </button>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={handleGoogleFallbackClick}
            className="h-[40px] px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-xs font-bold flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer max-w-full"
            style={{ backgroundColor: '#ffffff', color: '#0f172a', width: `${btnWidth}px` }}
          >
            <GoogleLogo className="w-4 h-4 shrink-0" />
            <span>
              {linkToCurrent
                ? t('Vincular con Google', 'Link Google Account')
                : t('Continuar con Google', 'Continue with Google')}
            </span>
          </button>
        )}

        {oauthConfig?.appleClientId && (
          <button
            type="button"
            onClick={handleAppleClick}
            className="fm-solid-brand h-[40px] px-3.5 rounded-lg border border-neutral-900 bg-neutral-900 hover:bg-black text-white text-xs font-bold flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer max-w-full"
            style={{ width: `${btnWidth}px` }}
          >
            <AppleLogo className="w-4 h-4 shrink-0" />
            <span>
              {linkToCurrent
                ? t('Vincular con Apple', 'Link Apple Account')
                : t('Continuar con Apple', 'Continue with Apple')}
            </span>
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-3 py-2 text-[11px] text-rose-400 font-semibold">
          ⚠️ {error}
        </div>
      )}
    </div>
  );
}
