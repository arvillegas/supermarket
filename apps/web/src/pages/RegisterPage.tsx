import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  UserPlus,
  Mail,
  Lock,
  Phone,
  User,
  Gift,
  CheckCircle2,
  Sparkles,
  Ticket,
  Receipt,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { SocialCustomerAuth } from '../components/SocialCustomerAuth';

export function RegisterPage() {
  const { t } = useI18n();
  const { registerCustomer } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const nextPath = params.get('next') || '/account';

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptOffers, setAcceptOffers] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 6) {
      setError(t('La contraseña debe tener al menos 6 caracteres.', 'Password must be at least 6 characters.'));
      return;
    }
    if (password !== confirmPassword) {
      setError(t('Las contraseñas no coinciden.', 'Passwords do not match.'));
      return;
    }

    setBusy(true);
    try {
      await registerCustomer({
        name: name.trim(),
        email: email.trim(),
        password,
        phone: phone.trim() || undefined,
      });
      navigate(nextPath);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const benefits = [
    {
      icon: Gift,
      title: t('+100 Puntos de Bienvenida ($1.00)', '+100 Welcome Bonus Points ($1.00)'),
      desc: t('Acreditados al instante en tu monedero al crear tu cuenta.', 'Credited immediately to your Rewards wallet upon sign-up.'),
    },
    {
      icon: Ticket,
      title: t('Cupones Digitales y Ofertas VIP', 'Digital Coupons & VIP Weekly Ad'),
      desc: t('Activa cupones en 1 clic y recibe promociones exclusivas.', 'Clip 1-click coupons and unlock member-only discounts.'),
    },
    {
      icon: Receipt,
      title: t('Historial, Recibos por Email y "Compra de Nuevo"', 'Order History, Email Receipts & Buy It Again'),
      desc: t('Repite tu despensa en segundos y consulta tus facturas.', 'Reorder your favorites in seconds and view email summaries.'),
    },
  ];

  return (
    <div className="max-w-5xl mx-auto py-4 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Customer Registration Card (Google, Apple, and Email Form) */}
      <div className="lg:col-span-7 rounded-3xl bg-slate-900 border border-slate-800 p-6 sm:p-8 space-y-5 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-400 shrink-0">
              <UserPlus className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-white">
                {t('Crear Cuenta de Cliente', 'Create Customer Account')}
              </h1>
              <p className="text-xs text-slate-400">
                {t('FreshMarket Rewards • Gratis y con +100 pts de regalo', 'FreshMarket Rewards • Free + 100 Welcome Bonus pts')}
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[11px] font-black shrink-0">
            +100 pts 🎁
          </span>
        </div>

        {/* Instant Registration with Google (Apple auto-enables if Services ID is configured) */}
        <div className="space-y-2.5">
          <div className="text-xs font-extrabold text-slate-300">
            {t(
              'Registro rápido con cuenta de Google (en esta demo solo está activo registro con Email o Google):',
              'Fast sign-up with Google Account (this demo supports Email or Google Account registration):',
            )}
          </div>
          <SocialCustomerAuth
            onSuccess={() => {
              navigate(nextPath);
            }}
          />
        </div>

        {/* Divider */}
        <div className="flex items-center gap-3 text-xs text-slate-400">
          <div className="h-px flex-1 bg-slate-800" />
          <span className="font-semibold">{t('o regístrate con tu correo electrónico', 'or register with your email')}</span>
          <div className="h-px flex-1 bg-slate-800" />
        </div>

        {error && (
          <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-3.5 py-2.5 text-xs text-rose-300 font-semibold">
            ⚠️ {error}
          </div>
        )}

        {/* Option 3: Full Email Registration Form */}
        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-400 font-bold mb-1">
                {t('Nombre completo *', 'Full Name *')}
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  required
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('Ej. Ana Morales', 'e.g. Ana Morales')}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-9 pr-3 py-2.5 text-sm text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-400 font-bold mb-1">
                {t('Teléfono (opcional)', 'Phone (optional)')}
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="(512) 555-0199"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-9 pr-3 py-2.5 text-sm text-white"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-slate-400 font-bold mb-1">
              {t('Correo electrónico *', 'Email Address *')}
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu.correo@ejemplo.com"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-9 pr-3 py-2.5 text-sm text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-400 font-bold mb-1">
                {t('Contraseña (mín. 6 caracteres) *', 'Password (min. 6 chars) *')}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  required
                  minLength={6}
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-9 pr-3 py-2.5 text-sm text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-400 font-bold mb-1">
                {t('Confirmar contraseña *', 'Confirm Password *')}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  required
                  minLength={6}
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-9 pr-3 py-2.5 text-sm text-white"
                />
              </div>
            </div>
          </div>

          <label className="flex items-start gap-2.5 pt-1 text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={acceptOffers}
              onChange={(e) => setAcceptOffers(e.target.checked)}
              className="mt-0.5 accent-emerald-500"
            />
            <span className="text-[11px] leading-snug">
              {t(
                'Deseo recibir resúmenes de compra, cupones digitales y ofertas del folleto semanal por email.',
                'Send me email order summaries, digital coupons, and Weekly Ad offers.',
              )}
            </span>
          </label>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-black text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors"
          >
            <CheckCircle2 className="w-4 h-4" />
            {busy
              ? t('Creando tu cuenta...', 'Creating your account...')
              : t('Crear Mi Cuenta y Recibir +100 pts', 'Create Account & Claim +100 pts')}
          </button>
        </form>

        <div className="pt-3 border-t border-slate-800 text-center text-xs text-slate-400">
          {t('¿Ya tienes cuenta o eres personal de tienda?', 'Already have an account or store staff?')}{' '}
          <Link to="/login" className="text-emerald-400 font-extrabold hover:underline">
            {t('Inicia sesión aquí', 'Sign in here')} →
          </Link>
        </div>
      </div>

      {/* Right: FreshMarket Rewards Benefits */}
      <div className="lg:col-span-5 rounded-3xl bg-gradient-to-br from-emerald-950/50 via-slate-900 to-slate-900 border border-emerald-500/25 p-6 space-y-5">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-bold">
            <Sparkles className="w-3.5 h-3.5" /> FreshMarket Rewards
          </div>
          <h2 className="text-lg font-black text-white">
            {t('Beneficios incluidos gratis con tu cuenta', 'Free perks included with your account')}
          </h2>
          <p className="text-xs text-slate-300">
            {t(
              'Usa tu cuenta en la Tienda Online, en Cajas Tradicionales y en Autocobro.',
              'Use your account across Online Shop, POS registers, and Self-Checkout.',
            )}
          </p>
        </div>

        <div className="space-y-3">
          {benefits.map((b, idx) => {
            const Icon = b.icon;
            return (
              <div
                key={idx}
                className="rounded-2xl bg-slate-950/75 border border-slate-800 p-3.5 flex items-start gap-3"
              >
                <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-black text-white">{b.title}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">{b.desc}</div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="rounded-2xl bg-slate-950/75 border border-slate-800 p-4 space-y-2 text-xs">
          <div className="font-black text-white">
            {t('¿Solo quieres explorar la tienda primero?', 'Want to browse the store first?')}
          </div>
          <p className="text-[11px] text-slate-400">
            {t(
              'Puedes agregar productos y probar el Asistente de Recetas sin registrarte, y crear tu cuenta después sin perder tu carrito.',
              'Add groceries and try the Recipe Assistant as a guest, then register anytime without losing your cart.',
            )}
          </p>
          <Link
            to="/shop"
            className="inline-flex items-center gap-1 text-xs font-extrabold text-emerald-400 hover:underline pt-1"
          >
            {t('Explorar Tienda Online', 'Explore Online Shop')} <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
