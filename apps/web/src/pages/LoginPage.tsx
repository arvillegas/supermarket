import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Lock,
  KeyRound,
  Mail,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Clock,
  Info,
  Sparkles,
  BookOpen,
  ChevronDown,
  Languages,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { SocialCustomerAuth } from '../components/SocialCustomerAuth';

const DEMO_ROLES = [
  { role: 'ADMIN', name: 'Robert Hayes', email: 'admin@freshmarketusa.com', pin: '9999', next: '/admin', descEs: 'Control total ERP, reportes, temporada 1-3m, usuarios y cajas', descEn: 'Full ERP, reports, 1-3m seasonal buying, users & POS', color: 'border-amber-500/40 bg-amber-500/10 text-amber-300' },
  { role: 'MANAGER', name: 'Elena Vance', email: 'manager@freshmarketusa.com', pin: '1234', next: '/manager', descEs: 'Aprobaciones NFC/Push, devoluciones, temporada 1-3m y ERP', descEn: 'NFC/Push approvals, returns, 1-3m seasonal & ERP', color: 'border-rose-500/40 bg-rose-500/10 text-rose-300' },
  { role: 'CUSTOMER_SERVICE', name: 'Valeria Soto', email: 'cs@freshmarketusa.com', pin: '6001', next: '/customer-service', descEs: 'Atención a Clientes: autoriza devoluciones, reemplazos y RMAs a proveedores', descEn: 'Customer Service: authorizes defective returns, replacements & vendor RMAs', color: 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300' },
  { role: 'CASHIER', name: 'Carlos Mendez', email: 'carlos@freshmarketusa.com', pin: '1111', next: '/pos', descEs: 'Solo Cajas POS, Autocobro y Consultor', descEn: 'POS Lanes, Self-Checkout & Kiosk only', color: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300' },
  { role: 'WAREHOUSE', name: 'Jorge Ramirez', email: 'almacen@freshmarketusa.com', pin: '7001', next: '/admin', descEs: 'Almacenista: inventarios, alertas stock, mermas, stands y mobiliario', descEn: 'Warehouse: inventory, stock alerts, shrinkage, stands & assets', color: 'border-teal-500/40 bg-teal-500/10 text-teal-300' },
  { role: 'RECEIVER', name: 'Patricia Gomez', email: 'anden@freshmarketusa.com', pin: '7002', next: '/admin', descEs: 'Recepcionista Andén: proveedores y recepción ciega de compras', descEn: 'Dock Receiver: suppliers & blind PO dock receiving', color: 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300' },
  { role: 'AUDITOR', name: 'Daniel Sterling (CPA)', email: 'auditor@freshmarketusa.com', pin: '8000', next: '/admin', descEs: 'Auditor Solo Lectura: reportes, proyecciones, mermas e invoices', descEn: 'Read-Only Auditor: reports, forecasts, shrinkage & invoices', color: 'border-violet-500/40 bg-violet-500/10 text-violet-300' },
  { role: 'PICKER', name: 'Diego Morales', email: 'diego@freshmarketusa.com', pin: '4444', next: '/ops', descEs: 'Surtido de pedidos online por pasillo', descEn: 'Aisle-sorted online order picking', color: 'border-sky-500/40 bg-sky-500/10 text-sky-300' },
  { role: 'DRIVER', name: 'Liam Brooks', email: 'liam@freshmarketusa.com', pin: '5555', next: '/ops', descEs: 'Repartidor: rutas GPS en vivo y entrega con PIN', descEn: 'Driver: live GPS routes & PIN delivery', color: 'border-indigo-500/40 bg-indigo-500/10 text-indigo-300' },
  { role: 'CUSTOMER', name: 'Rachel Green (480 pts)', email: 'rachel@example.com', pin: '7777', next: '/account', descEs: 'Cliente Registrado: monedero $4.80 (SILVER) e historial de pedidos', descEn: 'Registered Customer: $4.80 wallet (SILVER) & order history', color: 'border-sky-500/40 bg-sky-500/10 text-sky-300' },
];

export function LoginPage() {
  const { lang, setLang, t } = useI18n();
  const { loginWithPassword, loginWithPin, registerCustomer } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const nextPath = params.get('next');

  const [mode, setMode] = useState<'password' | 'pin' | 'register'>('password');
  const [email, setEmail] = useState('admin@freshmarketusa.com');
  const [password, setPassword] = useState('demo123');
  const [pin, setPin] = useState('');
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('demo123');
  const [regPhone, setRegPhone] = useState('(512) 555-0199');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showSteps, setShowSteps] = useState(true);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'password') {
        const u = await loginWithPassword(email, password);
        navigate(nextPath || (u.role === 'CUSTOMER' ? '/account' : '/'));
      } else if (mode === 'pin') {
        const u = await loginWithPin(pin);
        navigate(nextPath || (u.role === 'CUSTOMER' ? '/account' : '/'));
      } else {
        await registerCustomer({ name: regName, email: regEmail, password: regPassword, phone: regPhone });
        navigate('/account');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const quickLogin = async (pinCode: string, defaultNext: string) => {
    setError(null);
    setBusy(true);
    try {
      await loginWithPin(pinCode);
      navigate(nextPath || defaultNext);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto py-4 space-y-5">
      {/* Interactive Demo Guide & First-Time Startup Alert */}
      <section className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden shadow-xs">
        {/* Top Costco Navy Demo Header */}
        <div className="club-navy-deep px-5 py-4 flex flex-wrap items-center justify-between gap-3 club-overlay-zone">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="club-gold-badge w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-xs">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="club-red-bg px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider">
                  {t('ENTORNO DEMO DE PRUEBA', 'TEST DEMO ENVIRONMENT')}
                </span>
                <span className="text-[11px] font-bold text-slate-200">
                  FreshMarket Wholesale Retail OS • Muluc Tech
                </span>
              </div>
              <h2 className="text-sm sm:text-base font-black text-white mt-0.5">
                {t(
                  'Guía Rápida: Cómo Probar este Sistema de Supermercado',
                  'Quick Guide: How to Explore This Supermarket Demo',
                )}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowSteps((v) => !v)}
            className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/30 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
            style={{ color: '#ffffff' }}
          >
            <span>{showSteps ? t('Ocultar guía', 'Hide guide') : t('Ver guía', 'Show guide')}</span>
            <ChevronDown className={`w-4 h-4 transition-transform ${showSteps ? 'rotate-180' : ''}`} />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-3.5">
          {/* Mandatory First-Time 15s Cold Start Alert */}
          <div className="rounded-xl bg-amber-950/40 border border-amber-500/45 px-4 py-3 flex items-start gap-3">
            <Clock className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed">
              <div className="font-black text-amber-300">
                {t(
                  '⏱️ Aviso importante: la primera vez tardará ~15 segundos en entrar',
                  '⏱️ Important Notice: First sign-in takes ~15 seconds',
                )}
              </div>
              <p className="text-slate-300 mt-0.5">
                {t(
                  'Este sitio es una demo interactiva de prueba en la nube con datos simulados. Al hacer tu primer inicio de sesión el servidor puede tardar alrededor de 15 segundos en despertar y responder; una vez activo, todas las pantallas y operaciones funcionan al instante.',
                  'This is a live cloud test demo with simulated store data. On your very first login, the server may take about 15 seconds to wake up and respond; once active, every screen and action runs in real time.',
                )}
              </p>
            </div>
          </div>

          {showSteps && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3.5 space-y-1">
                <div className="flex items-center gap-1.5 font-black text-white">
                  <span className="club-navy-bg w-5 h-5 rounded-full text-[10px] flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span>{t('Entra en 1 clic por rol', 'Sign in with 1 click')}</span>
                </div>
                <p className="text-slate-400 leading-relaxed">
                  {t(
                    'Usa cualquier perfil de la derecha (ADMIN 9999, MANAGER 1234, CAJERO 1111, CLIENTE 7777). Para clientes nuevos esta demo solo usa Email o Google.',
                    'Click any profile on the right (ADMIN 9999, MANAGER 1234, CASHIER 1111, CUSTOMER 7777). New customers sign up via Email or Google only.',
                  )}
                </p>
              </div>

              <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3.5 space-y-1">
                <div className="flex items-center gap-1.5 font-black text-white">
                  <span className="club-navy-bg w-5 h-5 rounded-full text-[10px] flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span>{t('Menús dinámicos (RBAC)', 'Role-based menus (RBAC)')}</span>
                </div>
                <p className="text-slate-400 leading-relaxed">
                  {t(
                    'Cada perfil muestra solo sus módulos autorizados: Cajas POS, Consola Manager, ERP/BI, Almacén, Atención a Clientes, Reparto o Monedero.',
                    'Each profile unlocks only its permitted screens: POS Lanes, Manager Console, ERP/BI, Warehouse, Guest Services, Delivery, or Customer Wallet.',
                  )}
                </p>
              </div>

              <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3.5 space-y-1">
                <div className="flex items-center gap-1.5 font-black text-white">
                  <span className="club-red-bg w-5 h-5 rounded-full text-[10px] flex items-center justify-center shrink-0">
                    3
                  </span>
                  <span>{t('Prueba libre sin riesgos', 'Safe sandbox testing')}</span>
                </div>
                <p className="text-slate-400 leading-relaxed">
                  {t(
                    'Cobra ventas con báscula y ticket térmico en POS, aprueba cancelaciones en Manager, haz pedidos online o explora los 7 reportes inteligentes BI.',
                    'Ring up sales with scales & receipts in POS, approve voids in Manager, place online orders, or explore all 7 smart BI reports freely.',
                  )}
                </p>
              </div>

              <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3.5 flex flex-col justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 font-black text-white">
                    <span className="club-gold-badge w-5 h-5 rounded-full text-[10px] flex items-center justify-center shrink-0">
                      4
                    </span>
                    <span>{t('Cambiar idioma a Inglés', 'Switch Language (ES / EN)')}</span>
                  </div>
                  <p className="text-slate-400 leading-relaxed">
                    {t(
                      'Pulsa el botón "ES" en la esquina superior derecha de la barra (o el botón de abajo) para cambiar todo el sistema a Inglés al instante.',
                      'Click the "EN" button in the top-right header bar (or the button below) to switch the entire system between English and Spanish instantly.',
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLang(lang === 'es' ? 'en' : 'es')}
                  className="club-navy-bg px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Languages className="w-3.5 h-3.5" />
                  {lang === 'es' ? 'Cambiar a Inglés (EN)' : 'Cambiar a Español (ES)'}
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              {t(
                'Contraseña universal para todos los correos demo:',
                'Universal password for all demo emails:',
              )}{' '}
              <code className="px-1.5 py-0.5 rounded bg-slate-800 text-white font-mono font-bold">demo123</code>
            </span>
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-400">
              <Sparkles className="w-3.5 h-3.5" />
              {t('Todos los datos son ficticios para evaluación', 'All store data is simulated for evaluation')}
            </span>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Login / Register Form */}
      <div className="lg:col-span-5 rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-black text-white">{t('Seguridad y Acceso', 'Security & Login')}</h1>
            <p className="text-xs text-slate-400">FreshMarket USA • RBAC & Rewards</p>
          </div>
        </div>

        {/* Fast Customer Social Sign-In (Google — Apple auto-enables only when Apple Services ID is configured) */}
        <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-white">
              {t('Acceso Fácil para Clientes', 'Easy Customer Sign-In')}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 text-[10px] font-black">
              +100 pts 🎁
            </span>
          </div>
          <p className="text-[11px] text-slate-400 leading-snug">
            {t(
              'En esta demo el acceso para clientes funciona únicamente con registro por correo electrónico o cuenta de Google.',
              'In this demo, customer login works only via Email registration or Google Account.',
            )}
          </p>
          <SocialCustomerAuth
            onSuccess={() => {
              navigate(nextPath || '/account');
            }}
          />
        </div>

        <div className="flex items-center gap-3 text-[11px] text-slate-400">
          <div className="h-px flex-1 bg-slate-800" />
          <span>{t('o inicia sesión con correo / PIN', 'or sign in with email / PIN')}</span>
          <div className="h-px flex-1 bg-slate-800" />
        </div>

        <div className="grid grid-cols-3 gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
          <button
            type="button"
            onClick={() => setMode('password')}
            className={`py-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer ${
              mode === 'password' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
            }`}
          >
            <Mail className="w-3.5 h-3.5" /> Email
          </button>
          <button
            type="button"
            onClick={() => setMode('pin')}
            className={`py-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer ${
              mode === 'pin' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" /> PIN
          </button>
          <button
            type="button"
            onClick={() => setMode('register')}
            className={`py-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer ${
              mode === 'register' ? 'club-red-bg' : 'text-slate-300'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" /> {t('Cliente', 'Join')}
          </button>
        </div>

        {error && (
          <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-3 py-2 text-xs text-rose-200 font-semibold">
            ⚠️ {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === 'password' && (
            <>
              <div>
                <label className="block text-xs text-slate-400 mb-1">{t('Correo', 'Email')}</label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 focus:border-emerald-500 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">{t('Contraseña (Demo: demo123)', 'Password (Demo: demo123)')}</label>
                <input
                  required
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 focus:border-emerald-500 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
                />
              </div>
            </>
          )}

          {mode === 'pin' && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">{t('PIN de Estación', 'Staff / Customer PIN')}</label>
                <input
                  required
                  type="password"
                  maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="••••"
                  className="w-full bg-slate-950 border border-slate-700 focus:border-emerald-500 rounded-xl px-3.5 py-3 text-xl text-center tracking-[0.5em] font-mono text-white outline-none"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'].map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => {
                      if (k === 'C') setPin('');
                      else if (k === '⌫') setPin((p) => p.slice(0, -1));
                      else if (pin.length < 6) setPin((p) => p + k);
                    }}
                    className="py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-sm font-bold text-white cursor-pointer"
                  >
                    {k}
                  </button>
                ))}
              </div>
            </div>
          )}

          {mode === 'register' && (
            <div className="space-y-2.5 text-xs">
              <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/35 p-3 text-emerald-300 font-semibold">
                🎁 {t('¡Regístrate gratis y recibe 100 Puntos de Bienvenida ($1.00 en tu Monedero)!', 'Join free and get 100 Welcome Bonus Points ($1.00 Wallet Credit)!')}
              </div>
              <input required value={regName} onChange={(e) => setRegName(e.target.value)} placeholder={t('Nombre completo', 'Full Name')} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-white" />
              <input required type="email" value={regEmail} onChange={(e) => setRegEmail(e.target.value)} placeholder="you@example.com" className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-white" />
              <input value={regPhone} onChange={(e) => setRegPhone(e.target.value)} placeholder="Phone" className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-white" />
              <input required type="password" value={regPassword} onChange={(e) => setRegPassword(e.target.value)} placeholder="Password" className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-white" />
            </div>
          )}

          <button
            disabled={busy}
            className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-black text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Lock className="w-4 h-4 shrink-0" />
            <span>
              {busy
                ? t('Conectando... (~15 seg la 1ª vez)', 'Connecting... (~15s first time)')
                : mode === 'register'
                  ? t('Crear Cuenta y Activar Monedero (+100 pts)', 'Create Account & Get +100 pts')
                  : t('Iniciar Sesión', 'Sign In')}
            </span>
          </button>
        </form>

        <div className="pt-2 border-t border-slate-800 text-center text-xs text-slate-400">
          {t('¿Cliente nuevo?', 'New customer?')}{' '}
          <Link to="/register" className="text-emerald-400 font-extrabold hover:underline">
            {t('Ir al Registro Completo (Google o Email)', 'Open Full Registration (Google or Email)')} →
          </Link>
        </div>
      </div>

      {/* Right: 1-Click Demo Role Switcher (All 9 Roles!) */}
      <div className="lg:col-span-7 rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-3">
        <div>
          <h2 className="font-bold text-white text-base flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-emerald-400" />
            {t('Accesos Rápidos por Rol (10 Perfiles Demo)', '1-Click Demo Role Switcher (10 Profiles)')}
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {t(
              'Prueba entrar como Almacenista, Recepcionista, Auditor (solo lectura) o Cliente (monedero de puntos) para ver los permisos en vivo.',
              'Try logging in as Warehouse, Receiver, Read-Only Auditor, or Customer (Points Wallet) to see live RBAC scoping.',
            )}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {DEMO_ROLES.map((r) => (
            <button
              key={r.role}
              disabled={busy}
              onClick={() => quickLogin(r.pin, r.next)}
              className="text-left rounded-xl bg-slate-950 hover:bg-slate-800/80 border border-slate-800 hover:border-emerald-500/40 p-3 flex flex-col justify-between gap-1.5 transition-all cursor-pointer"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className={`px-2 py-0.5 rounded-md border text-[10px] font-black ${r.color}`}>{r.role}</span>
                  <span className="text-[10px] text-slate-500 font-mono">PIN {r.pin}</span>
                </div>
                <div className="font-bold text-white text-xs mt-1">{r.name}</div>
                <div className="text-[11px] text-slate-400 leading-snug mt-0.5">{t(r.descEs, r.descEn)}</div>
              </div>
              <div className="text-[10px] text-emerald-400 font-bold pt-1">{t('Entrar como este rol →', 'Sign in →')}</div>
            </button>
          ))}
        </div>
      </div>
      </div>
    </div>
  );
}
