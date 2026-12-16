import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  LayoutGrid,
  Monitor,
  ScanBarcode,
  Tag,
  ShieldCheck,
  Building2,
  ShoppingBag,
  Truck,
  Languages,
  Bell,
  Menu,
  X,
  LogIn,
  LogOut,
  UserCircle2,
  UserPlus,
  Wallet,
  Headset,
  Sun,
  Moon,
  ChevronDown,
  Store,
  BarChart3,
} from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { useAuth } from '../lib/auth';
import { useTheme } from '../lib/theme';
import { apiGet, getSocket } from '../lib/api';

interface NavEntry {
  to: string;
  icon: any;
  label: string;
  desc: string;
  badge?: number;
  /** undefined = public (no login required); array = requires login with one of these roles */
  allowedRoles?: string[];
}

interface NavGroup {
  id: string;
  label: string;
  icon: any;
  items: NavEntry[];
}

export function Layout({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const { lang, setLang, t } = useI18n();
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [pendingApprovals, setPendingApprovals] = useState(0);
  const [stockAlertCount, setStockAlertCount] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const navRef = useRef<HTMLDivElement>(null);

  const isStaffWithAlerts = Boolean(
    user && ['ADMIN', 'MANAGER', 'WAREHOUSE', 'RECEIVER', 'AUDITOR'].includes(user.role),
  );
  const isManagerOrAdmin = Boolean(user && ['ADMIN', 'MANAGER'].includes(user.role));

  useEffect(() => {
    setMobileMenuOpen(false);
    setOpenDropdown(null);
  }, [location.pathname]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenDropdown(null);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    if (!isStaffWithAlerts) {
      setPendingApprovals(0);
      setStockAlertCount(0);
      return;
    }

    const loadCounts = async () => {
      try {
        const [dash, stockAlerts] = await Promise.all([apiGet('/dashboard'), apiGet('/alerts/stock')]);
        setPendingApprovals(isManagerOrAdmin ? dash.kpis.pendingApprovals || 0 : 0);
        setStockAlertCount(stockAlerts.counts?.total || 0);
      } catch {
        // ignore
      }
    };
    loadCounts();

    const socket = getSocket();
    const showToast = (msg: string) => {
      setToast(msg);
      setTimeout(() => setToast(null), 5000);
    };

    if (isManagerOrAdmin) {
      socket.on('approval:requested', (a: any) => {
        setPendingApprovals((n) => n + 1);
        showToast(`🔔 ${a.terminal?.code || 'POS'}: ${a.actionType} — ${a.reason}`);
      });
      socket.on('approval:resolved', () => {
        loadCounts();
      });
      socket.on('asset:temp_alert', (a: any) => {
        showToast(`🌡️ TEMP ALERT: ${a.name} (${a.tempF}°F > ${a.maxTempF}°F)`);
      });
      socket.on('curbside:arrived', (c: any) => {
        showToast(`🚗 CURBSIDE ARRIVAL: ${c.customerName} at ${c.parkingSpot} (${c.orderNumber})`);
      });
    }
    socket.on('stock:low_alert', (s: any) => {
      loadCounts();
      showToast(`📦 LOW STOCK: ${s.name} (Floor: ${s.stockFloor} / Backroom: ${s.stockBackroom})`);
    });

    return () => {
      socket.off('approval:requested');
      socket.off('approval:resolved');
      socket.off('asset:temp_alert');
      socket.off('stock:low_alert');
      socket.off('curbside:arrived');
    };
  }, [user?.role]);

  const canSee = (entry: NavEntry) => {
    if (!entry.allowedRoles) return true; // Public route — no login required
    if (!user) return false;
    return entry.allowedRoles.includes(user.role);
  };

  const rawGroups: NavGroup[] = [
    {
      id: 'sales',
      label: user && ['ADMIN', 'MANAGER', 'CASHIER', 'CUSTOMER_SERVICE'].includes(user.role)
        ? t('Ventas y Cajas', 'Sales & POS')
        : t('Autoservicio', 'Self-Service'),
      icon: Store,
      items: [
        {
          to: '/pos',
          icon: Monitor,
          label: t('Cajas Tradicionales (3)', 'Traditional POS (3)'),
          desc: t('Báscula US, EMV, EBT/SNAP y ticket térmico', 'US scale, EMV, EBT/SNAP & thermal ticket'),
          allowedRoles: ['ADMIN', 'MANAGER', 'CASHIER'],
        },
        {
          to: '/self-checkout',
          icon: ScanBarcode,
          label: t('Autocobro / SCO (2)', 'Self-Checkout (2)'),
          desc: t('Carriles guiados con verificación de peso', 'Guided lanes with bagging weight sensor'),
        },
        {
          to: '/price-checker',
          icon: Tag,
          label: t('Consultor de Precios (3)', 'Price Checker (3)'),
          desc: t('Kioscos de pasillo, promos y asistencia', 'Aisle kiosks, promos & associate call'),
        },
        {
          to: '/customer-service',
          icon: Headset,
          label: t('Atención a Clientes', 'Guest Services'),
          desc: t('Devoluciones, garantías y RMAs proveedores', 'Returns, exchanges & vendor RMAs'),
          allowedRoles: ['CUSTOMER_SERVICE', 'ADMIN', 'MANAGER'],
        },
      ],
    },
    {
      id: 'online',
      label: t('Tienda Online', 'Online & Delivery'),
      icon: ShoppingBag,
      items: [
        {
          to: '/shop',
          icon: ShoppingBag,
          label: t('Tienda Online', 'Online Shop'),
          desc: t('Recetas al carrito, Pickup y Delivery', 'Recipe-to-cart, Curbside & Delivery'),
        },
        {
          to: '/account',
          icon: Wallet,
          label: t('Mi Cuenta y Puntos', 'Rewards & Wallet'),
          desc: t('Monedero, cupones digitales y compras', 'Loyalty points, coupons & order history'),
          allowedRoles: [
            'CUSTOMER',
            'ADMIN',
            'MANAGER',
            'CASHIER',
            'PICKER',
            'DRIVER',
            'WAREHOUSE',
            'RECEIVER',
            'AUDITOR',
            'CUSTOMER_SERVICE',
          ],
        },
        {
          to: '/ops',
          icon: Truck,
          label: t('Pickers y Repartidores', 'Pickers & Drivers'),
          desc: t('Surtido por pasillo, Curbside y GPS', 'Aisle picking, Curbside & live GPS'),
          allowedRoles: ['ADMIN', 'MANAGER', 'PICKER', 'DRIVER'],
        },
      ],
    },
    {
      id: 'management',
      label: t('Gestión y ERP', 'Management & ERP'),
      icon: BarChart3,
      items: [
        {
          to: '/admin',
          icon: Building2,
          label: t('ERP Backoffice y BI', 'Backoffice ERP & BI'),
          desc: t('Inventarios, 7 Reportes BI, Finanzas y Nómina', 'Inventory, 7 BI Reports, Finance & Payroll'),
          badge: stockAlertCount,
          allowedRoles: ['ADMIN', 'MANAGER', 'WAREHOUSE', 'RECEIVER', 'AUDITOR'],
        },
        {
          to: '/manager',
          icon: ShieldCheck,
          label: t('Consola Manager', 'Manager Console'),
          desc: t('Aprobaciones NFC/PIN y auditoría en vivo', 'NFC/PIN overrides & live fraud audit'),
          badge: pendingApprovals,
          allowedRoles: ['ADMIN', 'MANAGER'],
        },
      ],
    },
  ];

  // Keep only visible entries and non-empty groups
  const navGroups: NavGroup[] = rawGroups
    .map((g) => ({ ...g, items: g.items.filter(canSee) }))
    .filter((g) => g.items.length > 0);

  const allEntries = [
    { to: '/', icon: LayoutGrid, label: t('Inicio', 'Dashboard'), desc: '' },
    ...navGroups.flatMap((g) => g.items),
  ];
  const currentStation = allEntries.find((item) => item.to === location.pathname);
  const totalAlerts = navGroups.reduce(
    (sum, g) => sum + g.items.reduce((acc, i) => acc + (i.badge || 0), 0),
    0,
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Costco-Style Wholesale Club Top Announcement Ribbon */}
      <div className="club-navy-deep text-[11px] font-bold px-3 py-1.5 border-b border-white/10 overflow-hidden">
        <div className="max-w-[1600px] mx-auto flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
            <span className="club-red-bg px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider shrink-0">
              {t('AHORROS HOY', 'INSTANT SAVINGS')}
            </span>
            <span className="truncate min-w-0">
              {t(
                'FreshMarket USA Warehouse Club • Curbside Pickup GRATIS y Entrega el Mismo Día en Austin, TX',
                'FreshMarket USA Warehouse Club • FREE Curbside Pickup & Same-Day Delivery in Austin, TX',
              )}
            </span>
          </div>
          <Link to="/shop" className="hidden sm:inline-flex items-center gap-1 underline hover:opacity-90 shrink-0">
            {t('Ver Folleto Semanal →', 'Shop Weekly Ad →')}
          </Link>
        </div>
      </div>

      <header className="sticky top-0 z-40 bg-slate-900/95 backdrop-blur-md border-b-2 border-[#c81010]/80">
        <div className="max-w-[1600px] mx-auto px-3 sm:px-5 h-16 flex items-center justify-between gap-3">
          {/* Brand + Current Mobile Indicator */}
          <div className="flex items-center gap-2 min-w-0">
            <Link to="/" className="flex items-center gap-2.5 shrink-0 group">
              <div className="club-red-bg w-9 h-9 rounded-xl flex items-center justify-center font-black text-white text-sm shadow-sm group-hover:scale-105 transition-transform tracking-tighter">
                FM
              </div>
              <div className="leading-none">
                <div className="font-black text-sm sm:text-lg tracking-tight flex items-baseline gap-1">
                  <span style={{ color: '#c81010' }}>FRESHMARKET</span>
                  <span className="hidden sm:inline text-xs font-extrabold" style={{ color: theme === 'light' ? '#005daa' : '#60a5fa' }}>
                    WHOLESALE
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-1">
                  <span className="h-[3px] w-10 rounded-full bg-[#c81010] inline-block" />
                  <span className="h-[3px] w-6 rounded-full bg-[#005daa] inline-block" />
                  <span className="text-[10px] text-slate-400 font-bold hidden sm:inline ml-1">Austin, TX</span>
                </div>
              </div>
            </Link>
            {currentStation && location.pathname !== '/' && (
              <span className="hidden md:inline-block lg:hidden px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-bold truncate max-w-[160px]">
                {currentStation.label}
              </span>
            )}
          </div>

          {/* Desktop Role-Aware Navigation (Public-only when guest; RBAC-scoped when signed in) */}
          <nav ref={navRef} className="hidden lg:flex items-center gap-1.5">
            <Link
              to="/"
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-colors ${
                location.pathname === '/'
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white border border-transparent'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
              <span>{t('Inicio', 'Dashboard')}</span>
            </Link>

            {navGroups.map((group) => {
              // If a group has only 1 accessible link (e.g. "Tienda Online" for guests or "ERP" for Warehouse/Auditor),
              // render it directly as a clean top-level link instead of a 1-item dropdown!
              if (group.items.length === 1) {
                const single = group.items[0];
                const SingleIcon = single.icon;
                const active = location.pathname === single.to;
                return (
                  <Link
                    key={single.to}
                    to={single.to}
                    className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-colors border ${
                      active
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white border-transparent'
                    }`}
                  >
                    <SingleIcon className="w-4 h-4" />
                    <span>{single.label}</span>
                    {single.badge ? (
                      <span className="px-1.5 py-0.2 bg-rose-500 text-white rounded-full text-[10px] font-black">
                        {single.badge}
                      </span>
                    ) : null}
                  </Link>
                );
              }

              const GroupIcon = group.icon;
              const isGroupActive = group.items.some((i) => i.to === location.pathname);
              const groupBadge = group.items.reduce((acc, i) => acc + (i.badge || 0), 0);
              const isOpen = openDropdown === group.id;

              return (
                <div key={group.id} className="relative">
                  <button
                    type="button"
                    onClick={() => setOpenDropdown(isOpen ? null : group.id)}
                    className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer border ${
                      isGroupActive || isOpen
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white border-transparent'
                    }`}
                  >
                    <GroupIcon className="w-4 h-4" />
                    <span>{group.label}</span>
                    {groupBadge > 0 && (
                      <span className="px-1.5 py-0.2 bg-rose-500 text-white rounded-full text-[10px] font-black">
                        {groupBadge}
                      </span>
                    )}
                    <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                  </button>

                  {isOpen && (
                    <div className="absolute left-0 mt-2 w-72 rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl p-2 space-y-1 z-50">
                      {group.items.map((item) => {
                        const ItemIcon = item.icon;
                        const active = location.pathname === item.to;
                        return (
                          <Link
                            key={item.to}
                            to={item.to}
                            onClick={() => setOpenDropdown(null)}
                            className={`flex items-start gap-3 p-2.5 rounded-xl transition-colors ${
                              active
                                ? 'bg-emerald-500/15 border border-emerald-500/35'
                                : 'hover:bg-slate-800 border border-transparent'
                            }`}
                          >
                            <div
                              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                                active ? 'bg-emerald-500 text-white' : 'bg-slate-800 text-emerald-400'
                              }`}
                            >
                              <ItemIcon className="w-4 h-4" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-white truncate">{item.label}</span>
                                {item.badge ? (
                                  <span className="px-1.5 py-0.5 bg-rose-500 text-white rounded-full text-[10px] font-black shrink-0">
                                    {item.badge}
                                  </span>
                                ) : null}
                              </div>
                              <div className="text-[11px] text-slate-400 leading-snug mt-0.5">{item.desc}</div>
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          {/* Right Controls: Theme Toggle, Language, User, Mobile Menu */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 transition-colors cursor-pointer"
              title={
                theme === 'light'
                  ? t('Cambiar a tema oscuro', 'Switch to dark mode')
                  : t('Cambiar a tema claro', 'Switch to light mode')
              }
              aria-label={
                theme === 'light'
                  ? t('Cambiar a tema oscuro', 'Switch to dark mode')
                  : t('Cambiar a tema claro', 'Switch to light mode')
              }
            >
              {theme === 'light' ? (
                <>
                  <Moon className="w-3.5 h-3.5 text-indigo-400" />
                  <span className="hidden sm:inline">{t('Oscuro', 'Dark')}</span>
                </>
              ) : (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                  <span className="hidden sm:inline">{t('Claro', 'Light')}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setLang(lang === 'es' ? 'en' : 'es')}
              className="flex items-center gap-1 px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 transition-colors cursor-pointer"
              title="Switch Language / Cambiar Idioma"
            >
              <Languages className="w-3.5 h-3.5 text-emerald-400" />
              <span>{lang.toUpperCase()}</span>
            </button>

            {user ? (
              <div className="flex items-center gap-1.5">
                <Link
                  to="/login"
                  className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200"
                  title={t('Cambiar de usuario / rol', 'Switch user / role')}
                >
                  <UserCircle2 className="w-4 h-4 text-emerald-400" />
                  <span className="font-bold max-w-[90px] truncate">{user.name.split(' ')[0]}</span>
                  <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-[9px] font-black">
                    {user.role}
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  title={t('Cerrar sesión', 'Sign out')}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-rose-600/20 border border-slate-700 text-slate-300 hover:text-rose-300 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <Link
                  to="/register"
                  className="hidden md:flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 transition-colors"
                >
                  <UserPlus className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{t('Crear Cuenta', 'Sign Up')}</span>
                </Link>
                <Link
                  to="/login"
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white shadow-sm"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t('Entrar', 'Login')}</span>
                </Link>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={t('Abrir menú de navegación', 'Toggle navigation menu')}
              className="lg:hidden relative flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-100 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
              <span className="hidden sm:inline">{t('Menú', 'Menu')}</span>
              {totalAlerts > 0 && (
                <span className="px-1.5 py-0.2 bg-rose-500 text-white rounded-full text-[10px] font-black">
                  {totalAlerts}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Mobile & Tablet Role-Filtered Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-slate-800 bg-slate-900 px-3 py-4 shadow-2xl max-h-[80vh] overflow-y-auto">
            <div className="max-w-[1600px] mx-auto space-y-4">
              <Link
                to="/"
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-bold border ${
                  location.pathname === '/'
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                    : 'bg-slate-950/70 text-slate-200 border-slate-800'
                }`}
              >
                <LayoutGrid className="w-4 h-4" />
                {t('Inicio — Dashboard', 'Dashboard Home')}
              </Link>

              {!user && (
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    to="/register"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                  >
                    <UserPlus className="w-4 h-4" />
                    {t('Crear Cuenta', 'Sign Up')}
                  </Link>
                  <Link
                    to="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold"
                  >
                    <LogIn className="w-4 h-4" />
                    {t('Iniciar Sesión', 'Login')}
                  </Link>
                </div>
              )}

              {navGroups.map((group) => (
                <div key={group.id} className="space-y-2">
                  <div className="text-[11px] font-black uppercase tracking-wider text-slate-400 px-1">
                    {group.label}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = location.pathname === item.to;
                      return (
                        <Link
                          key={item.to}
                          to={item.to}
                          onClick={() => setMobileMenuOpen(false)}
                          className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-bold border transition-colors ${
                            active
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                              : 'bg-slate-950/70 text-slate-200 border-slate-800 hover:bg-slate-800'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <Icon className="w-4 h-4 shrink-0 text-emerald-400" />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {item.badge ? (
                            <span className="px-1.5 py-0.5 bg-rose-500 text-white rounded-full text-[10px] font-black shrink-0">
                              {item.badge}
                            </span>
                          ) : null}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </header>

      {toast && (
        <div className="fixed bottom-4 right-4 z-50 max-w-md bg-slate-900 border border-amber-500/60 text-amber-100 px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-3">
          <Bell className="w-5 h-5 text-amber-400 shrink-0" />
          <div className="text-xs font-semibold">{toast}</div>
        </div>
      )}

      <main className="flex-1 max-w-[1600px] w-full mx-auto px-3 sm:px-6 py-4 sm:py-6">{children}</main>
    </div>
  );
}
