import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';

export function AuthCallbackPage() {
  const [params] = useSearchParams();
  const { completeOAuthCallback } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = params.get('token');
    const next = params.get('next') || '/account';
    if (!token) {
      setError(t('No se recibió el token de autenticación.', 'Missing authentication token.'));
      return;
    }
    completeOAuthCallback(token)
      .then(() => navigate(next, { replace: true }))
      .catch((err: any) => setError(err.message || 'OAuth callback failed'));
  }, []);

  if (error) {
    return (
      <div className="max-w-md mx-auto my-12 rounded-2xl bg-slate-900 border border-rose-500/40 p-6 text-center space-y-3">
        <div className="text-sm font-black text-rose-400">⚠️ {error}</div>
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
        >
          {t('Volver al Login', 'Back to Login')}
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto my-16 text-center text-sm font-bold text-slate-400">
      {t('Vinculando tu cuenta y abriendo sesión...', 'Linking your account and signing you in...')}
    </div>
  );
}
