import { useEffect, useState } from 'react';
import { UserPlus, Shield, Power, Edit2, KeyRound, Copy, ExternalLink, CheckCircle2, Search, RotateCcw } from 'lucide-react';
import { apiGet, apiPatch, apiPost } from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';
import { GoogleLogo, AppleLogo } from '../SocialCustomerAuth';

const ROLES = ['ADMIN', 'MANAGER', 'CUSTOMER_SERVICE', 'CASHIER', 'PICKER', 'DRIVER', 'WAREHOUSE', 'RECEIVER', 'AUDITOR', 'CUSTOMER', 'CLERK'];

export function UsersCatalogPanel({ onNotify }: { onNotify: (msg: string) => void }) {
  const { t } = useI18n();
  const { user: currentUser } = useAuth();
  const isAdmin = currentUser?.role === 'ADMIN';
  const [users, setUsers] = useState<any[]>([]);
  const [editing, setEditing] = useState<any>(null);
  const [formOpen, setFormOpen] = useState(false);

  // Filters by user type, role, status & search
  const [userCategory, setUserCategory] = useState<'ALL' | 'STAFF' | 'CUSTOMERS'>('ALL');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Admin-only OAuth configuration (Google One Tap & Apple JS)
  const [oauthCfg, setOauthCfg] = useState<any>(null);
  const [googleClientId, setGoogleClientId] = useState('');
  const [appleClientId, setAppleClientId] = useState('');
  const [savingOauth, setSavingOauth] = useState(false);
  const [oauthErr, setOauthErr] = useState<string | null>(null);
  const [copiedOrigin, setCopiedOrigin] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('CASHIER');
  const [pinCode, setPinCode] = useState('');
  const [nfcBadgeId, setNfcBadgeId] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');

  const load = () => apiGet('/users').then(setUsers).catch(console.error);

  useEffect(() => {
    load();
    if (isAdmin) {
      apiGet('/auth/oauth/config')
        .then((cfg) => {
          setOauthCfg(cfg);
          setGoogleClientId(cfg.googleClientId || '');
          setAppleClientId(cfg.appleClientId || '');
        })
        .catch(() => {});
    }
  }, [isAdmin]);

  const handleSaveOauth = async (e: React.FormEvent) => {
    e.preventDefault();
    setOauthErr(null);
    setSavingOauth(true);
    try {
      const updated = await apiPost('/auth/oauth/config', {
        googleClientId: googleClientId.trim(),
        appleClientId: appleClientId.trim(),
      });
      setOauthCfg(updated);
      onNotify(
        t(
          '✅ Configuración OAuth (Google / Apple) guardada y activa en vivo.',
          '✅ Google / Apple OAuth configuration saved and active live.',
        ),
      );
    } catch (err: any) {
      setOauthErr(err.message);
    } finally {
      setSavingOauth(false);
    }
  };

  const openCreate = () => {
    setEditing(null);
    setName('');
    setEmail('');
    setRole('CASHIER');
    setPinCode(String(Math.floor(1000 + Math.random() * 8999)));
    setNfcBadgeId('');
    setPhone('(512) 555-0199');
    setPassword('demo123');
    setFormOpen(true);
  };

  const openEdit = (u: any) => {
    setEditing(u);
    setName(u.name);
    setEmail(u.email);
    setRole(u.role);
    setPinCode(u.pinCode);
    setNfcBadgeId(u.nfcBadgeId || '');
    setPhone(u.phone || '');
    setPassword('');
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editing) {
      await apiPatch(`/users/${editing.id}`, {
        name,
        email,
        role,
        pinCode,
        nfcBadgeId: nfcBadgeId || null,
        phone,
        ...(password ? { password } : {}),
      });
      onNotify(`✅ User "${name}" updated (${role}).`);
    } else {
      await apiPost('/users', {
        name,
        email,
        role,
        pinCode,
        nfcBadgeId: nfcBadgeId || null,
        phone,
        password: password || 'demo123',
      });
      onNotify(`✅ User "${name}" created (${role}, PIN ${pinCode}).`);
    }
    setFormOpen(false);
    load();
  };

  const toggleActive = async (u: any) => {
    await apiPatch(`/users/${u.id}`, { active: !u.active });
    onNotify(`${u.active ? '🔒 Deactivated' : '🔓 Activated'} ${u.name}`);
    load();
  };

  const roleCounts = users.reduce<Record<string, number>>((acc, u) => {
    acc[u.role] = (acc[u.role] || 0) + 1;
    return acc;
  }, {});
  const staffCount = users.filter((u) => u.role !== 'CUSTOMER').length;
  const customerCount = users.filter((u) => u.role === 'CUSTOMER').length;

  const filteredUsers = users.filter((u) => {
    if (userCategory === 'STAFF' && u.role === 'CUSTOMER') return false;
    if (userCategory === 'CUSTOMERS' && u.role !== 'CUSTOMER') return false;
    if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
    if (statusFilter === 'ACTIVE' && !u.active) return false;
    if (statusFilter === 'INACTIVE' && u.active) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const hay = `${u.name} ${u.email} ${u.role} ${u.pinCode || ''} ${u.nfcBadgeId || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const hasFilters = userCategory !== 'ALL' || roleFilter !== 'ALL' || statusFilter !== 'ALL' || Boolean(searchQuery.trim());
  const resetUserFilters = () => {
    setUserCategory('ALL');
    setRoleFilter('ALL');
    setStatusFilter('ALL');
    setSearchQuery('');
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-black text-white flex items-center gap-2">
            <Shield className="w-5 h-5 text-emerald-400" />
            {t('Catálogo de Usuarios, Cajeros, Managers y Seguridad', 'Staff Catalog, Roles, PINs & Security')}
          </h2>
          <p className="text-xs text-slate-400">
            {t('Administra permisos por rol (RBAC), tarjetas NFC de autorización, PINs de caja y accesos.', 'Manage RBAC roles, Manager NFC badges, register PINs, and active status.')}
          </p>
        </div>
        <button
          onClick={openCreate}
          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
        >
          <UserPlus className="w-4 h-4" /> {t('Nuevo Usuario', 'Add Staff User')}
        </button>
      </div>

      {/* ADMIN-ONLY: GOOGLE & APPLE OAUTH CONFIGURATION */}
      {isAdmin && (
        <div className="rounded-2xl bg-slate-900 border border-indigo-500/35 p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-black text-white flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-indigo-400" />
                {t(
                  'Configuración OAuth Real — Google Chrome One Tap y Apple ID (Solo ADMIN)',
                  'Real OAuth Configuration — Google Chrome One Tap & Apple ID (ADMIN Only)',
                )}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                {t(
                  'Configura los Client IDs públicos para que Chrome detecte automáticamente la cuenta Google del cliente y Apple abra su autorización oficial.',
                  'Set public Client IDs so Chrome auto-detects the customer Google account and Apple opens its official consent popup.',
                )}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-[11px] font-black">
              <span
                className={`px-2.5 py-1 rounded-full flex items-center gap-1 ${
                  oauthCfg?.googleConfigured
                    ? 'bg-emerald-500/20 text-emerald-400'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                <GoogleLogo className="w-3.5 h-3.5" />
                Google: {oauthCfg?.googleConfigured ? t('ACTIVO', 'ACTIVE') : t('Demo', 'Demo')}
              </span>
              <span
                className={`px-2.5 py-1 rounded-full flex items-center gap-1 ${
                  oauthCfg?.appleConfigured
                    ? 'bg-emerald-500/20 text-emerald-400'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                <AppleLogo className="w-3.5 h-3.5" />
                Apple: {oauthCfg?.appleConfigured ? t('ACTIVO', 'ACTIVE') : t('Demo', 'Demo')}
              </span>
            </div>
          </div>

          <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-2 text-slate-300">
              <span className="font-bold">{t('Origen JavaScript Autorizado:', 'Authorized JavaScript Origin:')}</span>
              <code className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 font-mono text-emerald-400">
                {oauthCfg?.publicUrl || 'http://localhost:5180'}
              </code>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(oauthCfg?.publicUrl || 'http://localhost:5180');
                  setCopiedOrigin(true);
                  setTimeout(() => setCopiedOrigin(false), 2000);
                }}
                className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3 h-3" /> {copiedOrigin ? t('Copiado', 'Copied') : t('Copiar', 'Copy')}
              </button>
            </div>
            <div className="flex items-center gap-3">
              <a
                href="https://console.cloud.google.com/apis/credentials"
                target="_blank"
                rel="noreferrer"
                className="text-indigo-400 font-bold hover:underline flex items-center gap-1"
              >
                Google Cloud Console <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href="https://developer.apple.com/account/resources/identifiers/list/serviceId"
                target="_blank"
                rel="noreferrer"
                className="text-indigo-400 font-bold hover:underline flex items-center gap-1"
              >
                Apple Developer <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>

          {oauthErr && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-3 py-2 text-xs text-rose-400 font-semibold">
              ⚠️ {oauthErr}
            </div>
          )}

          <form onSubmit={handleSaveOauth} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end text-xs">
            <div className="md:col-span-5">
              <label className="block text-slate-400 font-bold mb-1">
                Google OAuth Client ID (Chrome One Tap / GIS)
              </label>
              <input
                type="text"
                value={googleClientId}
                onChange={(e) => setGoogleClientId(e.target.value)}
                placeholder="1234567890-xxxx.apps.googleusercontent.com"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 font-mono text-xs text-white"
              />
            </div>
            <div className="md:col-span-4">
              <label className="block text-slate-400 font-bold mb-1">
                Apple Services ID (Sign in with Apple)
              </label>
              <input
                type="text"
                value={appleClientId}
                onChange={(e) => setAppleClientId(e.target.value)}
                placeholder="com.freshmarketusa.web"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 font-mono text-xs text-white"
              />
            </div>
            <div className="md:col-span-3">
              <button
                type="submit"
                disabled={savingOauth}
                className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                {savingOauth ? t('Guardando...', 'Saving...') : t('Guardar OAuth', 'Save OAuth')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* FILTERS BY USER TYPE & ROLE */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setUserCategory('ALL');
                setRoleFilter('ALL');
              }}
              className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer ${
                userCategory === 'ALL' && roleFilter === 'ALL'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {t('Todos', 'All')} ({users.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setUserCategory('STAFF');
                if (roleFilter === 'CUSTOMER') setRoleFilter('ALL');
              }}
              className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer ${
                userCategory === 'STAFF'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {t('Personal de Tienda', 'Store Staff')} ({staffCount})
            </button>
            <button
              type="button"
              onClick={() => {
                setUserCategory('CUSTOMERS');
                setRoleFilter('CUSTOMER');
              }}
              className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer ${
                userCategory === 'CUSTOMERS'
                  ? 'bg-pink-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {t('Solo Clientes', 'Customers Only')} ({customerCount})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('Buscar nombre, email, PIN, NFC...', 'Search name, email, PIN, NFC...')}
                className="rounded-xl bg-slate-950 border border-slate-700 pl-8 pr-3 py-1.5 text-xs text-white min-w-[210px]"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="rounded-xl bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs text-white font-semibold"
            >
              <option value="ALL">{t('Estado: Todos', 'Status: All')}</option>
              <option value="ACTIVE">{t('Solo Activos', 'Active Only')}</option>
              <option value="INACTIVE">{t('Solo Suspendidos', 'Suspended Only')}</option>
            </select>

            {hasFilters && (
              <button
                type="button"
                onClick={resetUserFilters}
                className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> {t('Limpiar', 'Reset')}
              </button>
            )}
          </div>
        </div>

        {/* Specific Role Chips */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-800">
          <span className="text-[11px] font-bold text-slate-400 mr-1">
            {t('Filtrar por Rol:', 'Filter by Role:')}
          </span>
          <button
            type="button"
            onClick={() => setRoleFilter('ALL')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
              roleFilter === 'ALL'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-950 border border-slate-800 text-slate-300 hover:bg-slate-800'
            }`}
          >
            {t('Todos los Roles', 'All Roles')}
          </button>
          {ROLES.filter((r) => (roleCounts[r] || 0) > 0).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => {
                setRoleFilter(r);
                setUserCategory(r === 'CUSTOMER' ? 'CUSTOMERS' : 'STAFF');
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                roleFilter === r
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-950 border border-slate-800 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {r} ({roleCounts[r] || 0})
            </button>
          ))}
          <span className="ml-auto text-[11px] text-slate-400 font-semibold">
            {t('Mostrando', 'Showing')} <strong className="text-white">{filteredUsers.length}</strong> / {users.length}
          </span>
        </div>
      </div>

      {filteredUsers.length === 0 ? (
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-8 text-center text-xs text-slate-400">
          {t('No se encontraron usuarios con esos filtros.', 'No users match the selected filters.')}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredUsers.map((u) => (
            <div
              key={u.id}
              className={`rounded-2xl p-4 border space-y-2.5 ${
                u.active ? 'bg-slate-900 border-slate-800' : 'bg-slate-950/60 border-rose-500/30 opacity-65'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-white text-sm truncate">{u.name}</div>
                  <div className="text-[11px] text-slate-400 truncate">{u.email}</div>
                </div>
                <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-black shrink-0">
                  {u.role}
                </span>
              </div>

              <div className="flex flex-wrap gap-2 text-[11px] text-slate-300 font-mono">
                <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 flex items-center gap-1">
                  <KeyRound className="w-3 h-3 text-amber-400" /> PIN: {u.pinCode}
                </span>
                {u.nfcBadgeId && (
                  <span className="px-2 py-0.5 rounded bg-indigo-500/15 border border-indigo-500/30 text-indigo-300">
                    NFC: {u.nfcBadgeId}
                  </span>
                )}
                {u.googleId && (
                  <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-700 font-sans flex items-center gap-1">
                    <GoogleLogo className="w-3 h-3" /> Google
                  </span>
                )}
                {u.appleId && (
                  <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-700 font-sans flex items-center gap-1">
                    <AppleLogo className="w-3 h-3" /> Apple
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-xs">
                <span className={u.active ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold'}>
                  {u.active ? t('● Activo', '● Active') : t('● Suspendido', '● Suspended')}
                </span>
                <div className="flex gap-1.5">
                  <button
                    onClick={() => openEdit(u)}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                  >
                    <Edit2 className="w-3 h-3" /> {t('Editar', 'Edit')}
                  </button>
                  <button
                    onClick={() => toggleActive(u)}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-rose-600/30 text-slate-200 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                  >
                    <Power className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {formOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form onSubmit={handleSave} className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-5 space-y-3 text-xs">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-white text-sm">
                {editing ? t('Editar Usuario', 'Edit Staff User') : t('Nuevo Usuario de Tienda', 'Create Staff User')}
              </h3>
              <button type="button" onClick={() => setFormOpen(false)} className="text-slate-400 cursor-pointer">✕</button>
            </div>
            <input required value={name} onChange={(e) => setName(e.target.value)} placeholder={t('Nombre completo', 'Full Name')} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
            <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@freshmarketusa.com" className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
            <div className="grid grid-cols-2 gap-2">
              <select value={role} onChange={(e) => setRole(e.target.value)} className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white">
                {ROLES.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
              <input required value={pinCode} onChange={(e) => setPinCode(e.target.value)} placeholder="PIN (e.g. 4321)" className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input value={nfcBadgeId} onChange={(e) => setNfcBadgeId(e.target.value)} placeholder="NFC Badge (Manager)" className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono" />
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone" className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
            </div>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={editing ? t('Nueva contraseña (dejar vacío para mantener)', 'New password (blank to keep)') : 'Password (default demo123)'}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
            />
            <button className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-bold text-white cursor-pointer">
              {t('Guardar Usuario', 'Save User')}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
