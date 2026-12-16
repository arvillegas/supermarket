import React, { createContext, useContext, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ShieldAlert, LogIn } from 'lucide-react';
import { apiDelete, apiGet, apiPost } from './api';
import { useI18n } from './i18n';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role:
    | 'ADMIN'
    | 'MANAGER'
    | 'CASHIER'
    | 'PICKER'
    | 'DRIVER'
    | 'WAREHOUSE'
    | 'RECEIVER'
    | 'AUDITOR'
    | 'CUSTOMER_SERVICE'
    | 'CUSTOMER'
    | 'CLERK';
  pinCode: string;
  nfcBadgeId?: string | null;
  phone?: string | null;
  loyaltyPoints?: number;
  loyaltyTier?: string;
  googleId?: string | null;
  googleEmail?: string | null;
  appleId?: string | null;
  appleEmail?: string | null;
  avatarUrl?: string | null;
}

interface AuthContextType {
  user: AuthUser | null;
  loading: boolean;
  loginWithPassword: (email: string, password: string) => Promise<AuthUser>;
  loginWithPin: (pinCode: string) => Promise<AuthUser>;
  registerCustomer: (data: { name: string; email: string; password: string; phone?: string }) => Promise<AuthUser>;
  loginWithSocial: (data: {
    provider: 'GOOGLE' | 'APPLE';
    email: string;
    name: string;
    hideMyEmail?: boolean;
    linkToCurrentUser?: boolean;
  }) => Promise<{ user: AuthUser; isNewAccount: boolean; linked?: boolean }>;
  loginWithGoogleIdToken: (
    credential: string,
    linkToCurrentUser?: boolean,
  ) => Promise<{ user: AuthUser; isNewAccount: boolean; linked?: boolean }>;
  loginWithAppleIdToken: (
    idToken: string,
    appleUser?: any,
    linkToCurrentUser?: boolean,
  ) => Promise<{ user: AuthUser; isNewAccount: boolean; linked?: boolean }>;
  completeOAuthCallback: (token: string) => Promise<AuthUser>;
  unlinkSocialProvider: (provider: 'GOOGLE' | 'APPLE') => Promise<AuthUser>;
  refreshUser: () => Promise<void>;
  logout: () => void;
  hasRole: (...roles: string[]) => boolean;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  loginWithPassword: async () => {
    throw new Error('AuthProvider missing');
  },
  loginWithPin: async () => {
    throw new Error('AuthProvider missing');
  },
  registerCustomer: async () => {
    throw new Error('AuthProvider missing');
  },
  loginWithSocial: async () => {
    throw new Error('AuthProvider missing');
  },
  loginWithGoogleIdToken: async () => {
    throw new Error('AuthProvider missing');
  },
  loginWithAppleIdToken: async () => {
    throw new Error('AuthProvider missing');
  },
  completeOAuthCallback: async () => {
    throw new Error('AuthProvider missing');
  },
  unlinkSocialProvider: async () => {
    throw new Error('AuthProvider missing');
  },
  refreshUser: async () => {},
  logout: () => {},
  hasRole: () => false,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => {
    try {
      const saved = localStorage.getItem('fm_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('fm_token');
    if (!token) {
      setLoading(false);
      return;
    }
    apiGet('/auth/me')
      .then((res) => {
        setUser(res.user);
        localStorage.setItem('fm_user', JSON.stringify(res.user));
      })
      .catch(() => {
        localStorage.removeItem('fm_token');
        localStorage.removeItem('fm_user');
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const persist = (token: string, u: AuthUser) => {
    localStorage.setItem('fm_token', token);
    localStorage.setItem('fm_user', JSON.stringify(u));
    setUser(u);
    return u;
  };

  const loginWithPassword = async (email: string, password: string) => {
    const res = await apiPost('/auth/login', { email, password });
    return persist(res.token, res.user);
  };

  const loginWithPin = async (pinCode: string) => {
    const res = await apiPost('/auth/login', { pinCode });
    return persist(res.token, res.user);
  };

  const registerCustomer = async (data: { name: string; email: string; password: string; phone?: string }) => {
    const res = await apiPost('/auth/register', data);
    return persist(res.token, res.user);
  };

  const loginWithSocial = async (data: {
    provider: 'GOOGLE' | 'APPLE';
    email: string;
    name: string;
    hideMyEmail?: boolean;
    linkToCurrentUser?: boolean;
  }) => {
    const res = await apiPost('/auth/social', data);
    const u = persist(res.token, res.user);
    return { user: u, isNewAccount: Boolean(res.isNewAccount), linked: Boolean(res.linked) };
  };

  const loginWithGoogleIdToken = async (credential: string, linkToCurrentUser = false) => {
    const res = await apiPost('/auth/oauth/google/id-token', { credential, linkToCurrentUser });
    const u = persist(res.token, res.user);
    return { user: u, isNewAccount: Boolean(res.isNewAccount), linked: Boolean(res.linked) };
  };

  const loginWithAppleIdToken = async (idToken: string, appleUser?: any, linkToCurrentUser = false) => {
    const res = await apiPost('/auth/oauth/apple/id-token', { idToken, user: appleUser, linkToCurrentUser });
    const u = persist(res.token, res.user);
    return { user: u, isNewAccount: Boolean(res.isNewAccount), linked: Boolean(res.linked) };
  };

  const completeOAuthCallback = async (token: string) => {
    localStorage.setItem('fm_token', token);
    const res = await apiGet('/auth/me');
    return persist(token, res.user);
  };

  const unlinkSocialProvider = async (provider: 'GOOGLE' | 'APPLE') => {
    const res = await apiDelete(`/auth/link-provider/${provider.toLowerCase()}`);
    setUser(res.user);
    localStorage.setItem('fm_user', JSON.stringify(res.user));
    return res.user;
  };

  const refreshUser = async () => {
    const token = localStorage.getItem('fm_token');
    if (!token) return;
    const res = await apiGet('/auth/me');
    setUser(res.user);
    localStorage.setItem('fm_user', JSON.stringify(res.user));
  };

  const logout = () => {
    localStorage.removeItem('fm_token');
    localStorage.removeItem('fm_user');
    setUser(null);
  };

  const hasRole = (...roles: string[]) => {
    if (!user) return false;
    return roles.includes(user.role);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        loginWithPassword,
        loginWithPin,
        registerCustomer,
        loginWithSocial,
        loginWithGoogleIdToken,
        loginWithAppleIdToken,
        completeOAuthCallback,
        unlinkSocialProvider,
        refreshUser,
        logout,
        hasRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}

export function RoleGuard({
  allowedRoles,
  children,
}: {
  allowedRoles: string[];
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();
  const { t } = useI18n();
  const location = useLocation();

  if (loading) {
    return <div className="p-8 text-center text-slate-400 text-xs">Checking session...</div>;
  }

  if (!user) {
    return (
      <div className="max-w-md mx-auto my-10 rounded-2xl bg-slate-900 border border-slate-800 p-6 text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-emerald-500/15 text-emerald-400 flex items-center justify-center mx-auto">
          <LogIn className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-black text-white">
          {t('Inicia Sesión para Acceder a esta Estación', 'Sign In to Access This Station')}
        </h2>
        <p className="text-xs text-slate-400">
          {t(
            'Esta vista operativa está protegida por roles (RBAC). Inicia sesión con tu correo/contraseña o PIN rápido.',
            'This staff station is role-protected (RBAC). Sign in with email/password or quick store PIN.',
          )}
        </p>
        <Link
          to={`/login?next=${encodeURIComponent(location.pathname)}`}
          className="inline-flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs"
        >
          <LogIn className="w-4 h-4" /> {t('Ir al Login', 'Go to Login')}
        </Link>
      </div>
    );
  }

  if (!allowedRoles.includes(user.role)) {
    return (
      <div className="max-w-md mx-auto my-10 rounded-2xl bg-rose-950/30 border border-rose-500/40 p-6 text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-rose-500/20 text-rose-400 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-black text-white">{t('Acceso Restringido por Rol', 'Role Access Restricted')}</h2>
        <p className="text-xs text-slate-300">
          {t('Tu sesión actual es', 'Your current role is')}{' '}
          <strong className="text-amber-300">{user.role}</strong> ({user.name}).{' '}
          {t('Esta estación requiere:', 'This station requires:')}{' '}
          <strong className="text-white">{allowedRoles.join(', ')}</strong>.
        </p>
        <Link
          to={`/login?next=${encodeURIComponent(location.pathname)}`}
          className="inline-flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs"
        >
          {t('Cambiar de Usuario / Rol', 'Switch User / Role')}
        </Link>
      </div>
    );
  }

  return <>{children}</>;
}
