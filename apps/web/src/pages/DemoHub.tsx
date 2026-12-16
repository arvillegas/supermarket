import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Monitor,
  ScanBarcode,
  Tag,
  ShieldCheck,
  Building2,
  ShoppingBag,
  Truck,
  Thermometer,
  AlertTriangle,
  DollarSign,
  Package,
  ExternalLink,
  Sparkles,
  Brain,
  Headset,
  Wallet,
  ChefHat,
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  UserCheck,
  CheckCircle2,
  Award,
  Ticket,
  Flame,
  Clock,
  Pause,
  Play,
} from 'lucide-react';
import { formatUsd } from '@supermercado/shared';
import { apiGet } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { useAuth } from '../lib/auth';
import { SocialCustomerAuth } from '../components/SocialCustomerAuth';

interface WorkspaceCard {
  to: string;
  title: string;
  desc: string;
  icon: any;
  iconBg: string;
  badge: string;
  allowedRoles?: string[];
}

interface PromoSlide {
  id: string;
  image: string;
  badgeEs: string;
  badgeEn: string;
  highlightEs: string;
  highlightEn: string;
  titleEs: string;
  titleEn: string;
  subtitleEs: string;
  subtitleEn: string;
  ctaEs: string;
  ctaEn: string;
  ctaTo: string;
  secondaryCtaEs?: string;
  secondaryCtaEn?: string;
  secondaryTo?: string;
}

const PROMO_SLIDES: PromoSlide[] = [
  {
    id: 'produce',
    image: '/banners/promo-produce.jpg',
    badgeEs: 'AHORRO INSTANTÁNEO • ESTA SEMANA',
    badgeEn: 'INSTANT SAVINGS • THIS WEEK',
    highlightEs: 'HASTA -25% EN FRESCOS',
    highlightEn: 'UP TO 25% OFF FRESH PRODUCE',
    titleEs: 'Frutas y Verduras Recién Llegadas del Campo',
    titleEn: 'Farm-Fresh Organic Produce at Club Prices',
    subtitleEs: 'Aguacate Hass, Tomate Roma, Manzana Honeycrisp y orgánicos con stock garantizado en piso y entrega hoy mismo.',
    subtitleEn: 'Hass avocados, Roma tomatoes, Honeycrisp apples & crisp greens — live store floor stock with same-day delivery.',
    ctaEs: 'Comprar Ofertas Ahora',
    ctaEn: 'Shop Weekly Deals',
    ctaTo: '/shop',
    secondaryCtaEs: 'Armar Receta al Carrito',
    secondaryCtaEn: 'Try Recipe-to-Cart',
    secondaryTo: '/shop',
  },
  {
    id: 'deli',
    image: '/banners/promo-deli-bakery.jpg',
    badgeEs: 'HORNEADO Y ROSTIZADO HOY',
    badgeEn: 'FRESHLY BAKED & ROASTED TODAY',
    highlightEs: 'POLLO ROSTIZADO $7.99',
    highlightEn: 'HOT ROTISSERIE CHICKEN $7.99',
    titleEs: 'Panadería Artesanal y Salchichonería Gourmet',
    titleEn: 'Artisan Bakery & Gourmet Deli Counter',
    subtitleEs: 'Croissants de mantequilla, pan de masa madre, pechuga de pavo rebanada al momento y quesos añejos.',
    subtitleEn: 'Flaky butter croissants, country sourdough loaves, freshly sliced turkey breast & aged sharp cheddar.',
    ctaEs: 'Ver Panadería y Deli',
    ctaEn: 'Explore Bakery & Deli',
    ctaTo: '/shop',
    secondaryCtaEs: 'Crear Cuenta (+100 pts)',
    secondaryCtaEn: 'Join Free (+100 pts)',
    secondaryTo: '/register',
  },
  {
    id: 'pantry',
    image: '/banners/promo-dairy-pantry.jpg',
    badgeEs: 'FOLLETO SEMANAL • SOLO MIEMBROS',
    badgeEn: 'WEEKLY AD • MEMBER SAVINGS',
    highlightEs: '2×1 YOGURT GRIEGO • PASTA 2×$3',
    highlightEn: 'BOGO GREEK YOGURT • PASTA 2 FOR $3',
    titleEs: 'Ahorra en Lácteos Orgánicos y Despensa Familiar',
    titleEn: 'Stock Up on Organic Dairy & Family Pantry',
    subtitleEs: 'Leche orgánica, huevo de libre pastoreo, aceite de oliva extra virgen y café colombiano con puntos dobles.',
    subtitleEn: 'Organic whole milk, pasture-raised eggs, extra virgin olive oil & Colombian roast coffee — earn 2 pts per $1.',
    ctaEs: 'Ver Folleto Completo',
    ctaEn: 'View All Weekly Deals',
    ctaTo: '/shop',
    secondaryCtaEs: 'Activar Cupones Gratis',
    secondaryCtaEn: 'Unlock Digital Coupons',
    secondaryTo: '/register',
  },
  {
    id: 'curbside',
    image: '/banners/promo-curbside.jpg',
    badgeEs: 'COMPRA ONLINE • SIN BAJARTE DEL AUTO',
    badgeEn: 'ORDER ONLINE • FREE CURBSIDE',
    highlightEs: 'CURBSIDE PICKUP GRATIS',
    highlightEn: 'FREE CURBSIDE PICKUP TODAY',
    titleEs: 'Surtido Experto por Pasillo y Entrega a Domicilio',
    titleEn: 'Aisle-Picked Freshness & Same-Day Delivery',
    subtitleEs: 'Paga fácil con Apple Pay, Google Pay, PayPal o hasta 12 MSI. Recibe tu resumen de compra por email al instante.',
    subtitleEn: 'Check out fast with Apple Pay, Google Pay, PayPal or 0% APR plans. Live GPS tracking & instant email receipts.',
    ctaEs: 'Hacer Mi Pedido Hoy',
    ctaEn: 'Start Online Order',
    ctaTo: '/shop',
    secondaryCtaEs: 'Consultor de Precios',
    secondaryCtaEn: 'Check Store Prices',
    secondaryTo: '/price-checker',
  },
];

export function DemoHub() {
  const { lang, t } = useI18n();
  const { user } = useAuth();
  const [dash, setDash] = useState<any>(null);
  const [stockAlertCount, setStockAlertCount] = useState<number | null>(null);
  const [offersData, setOffersData] = useState<any>(null);
  const [bootstrap, setBootstrap] = useState<any>(null);
  const [showGuide, setShowGuide] = useState(false);

  // Dynamic Carousel state
  const [slideIdx, setSlideIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  const isStaff = Boolean(user && user.role !== 'CUSTOMER');
  const isExecutiveOrOps = Boolean(
    user && ['ADMIN', 'MANAGER', 'WAREHOUSE', 'RECEIVER', 'AUDITOR', 'PICKER', 'DRIVER'].includes(user.role),
  );
  const isAdminOrManager = Boolean(user && ['ADMIN', 'MANAGER'].includes(user.role));

  // Load live Weekly Offers & Departments for the public/customer storefront homepage
  useEffect(() => {
    apiGet('/offers').then(setOffersData).catch(() => {});
    apiGet('/bootstrap').then(setBootstrap).catch(() => {});
  }, []);

  // Load executive KPIs only for authorized staff roles
  useEffect(() => {
    if (!isExecutiveOrOps) {
      setDash(null);
      setStockAlertCount(null);
      return;
    }
    apiGet('/dashboard').then(setDash).catch(console.error);
    apiGet('/alerts/stock')
      .then((r) => setStockAlertCount(r.counts?.total ?? 0))
      .catch(() => {});
  }, [user?.role]);

  // Auto-advance promotional carousel every 5 seconds
  useEffect(() => {
    if (paused || isStaff) return;
    const id = setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % PROMO_SLIDES.length);
    }, 5000);
    return () => clearInterval(id);
  }, [paused, isStaff]);

  const canSee = (allowedRoles?: string[]) => {
    if (!allowedRoles) return true;
    if (!user) return false;
    return allowedRoles.includes(user.role);
  };

  // ===========================================================================
  // VIEW A: PUBLIC VISITOR (!user) & REGISTERED CUSTOMER (CUSTOMER)
  // Authentic Costco-inspired Supermarket Storefront with Dynamic Carousel & Live Offers!
  // ===========================================================================
  if (!isStaff) {
    const activeSlide = PROMO_SLIDES[slideIdx];
    const liveCampaigns = (offersData?.campaigns || []).filter((c: any) => c.active);
    const liveCoupons = (offersData?.coupons || []).filter((c: any) => c.active);
    const promoProducts = (bootstrap?.products || []).filter((p: any) => p.promoType && p.promoType !== 'NONE');
    const departments = bootstrap?.departments || [];

    return (
      <div className="space-y-8">
        {/* Logged-in Customer Personal Rewards Ribbon */}
        {user?.role === 'CUSTOMER' && (
          <section className="rounded-2xl bg-slate-900 border-2 border-[#005daa]/30 p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="club-navy-bg w-11 h-11 rounded-2xl flex items-center justify-center shrink-0">
                <Award className="w-6 h-6" />
              </div>
              <div>
                <div className="text-xs font-bold text-slate-400">
                  {t(`¡Hola de nuevo, ${user.name.split(' ')[0]}! • Miembro`, `Welcome back, ${user.name.split(' ')[0]}! • Member`)}{' '}
                  <span className="club-gold-badge ml-1 px-2 py-0.5 rounded-full text-[10px] font-black">
                    {user.loyaltyTier || 'BRONZE'}
                  </span>
                </div>
                <div className="text-lg font-black text-white">
                  {user.loyaltyPoints ?? 0} pts{' '}
                  <span className="text-sm font-extrabold" style={{ color: '#c81010' }}>
                    ({formatUsd((user.loyaltyPoints ?? 0) / 100)} {t('disponibles', 'available')})
                  </span>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                to="/shop"
                className="club-red-bg px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 shadow-sm"
              >
                <ShoppingBag className="w-4 h-4" /> {t('Comprar Ahora', 'Shop Now')}
              </Link>
              <Link
                to="/account"
                className="club-navy-bg px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm"
              >
                <Wallet className="w-4 h-4" /> {t('Mi Monedero y Pedidos', 'My Wallet & Orders')}
              </Link>
            </div>
          </section>
        )}

        {/* 1. DYNAMIC AUTO-PLAYING PROMOTIONAL HERO CAROUSEL */}
        <section
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          className="relative rounded-3xl overflow-hidden border border-slate-800 shadow-xl min-h-[410px] sm:min-h-[440px] lg:min-h-[470px] flex items-end sm:items-center"
          style={{ backgroundColor: '#00204a' }}
        >
          {/* Crossfading background photographs (slight overscan prevents edge hairlines) */}
          {PROMO_SLIDES.map((s, idx) => (
            <img
              key={s.id}
              src={s.image}
              alt={lang === 'es' ? s.titleEs : s.titleEn}
              className={`absolute inset-0 w-full h-full object-cover object-center transition-all duration-700 ${
                idx === slideIdx ? 'opacity-100 scale-[1.03]' : 'opacity-0 scale-[1.07] pointer-events-none'
              }`}
            />
          ))}

          {/* Deep Costco Navy-to-transparent readability scrim */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(95deg, rgba(0, 32, 74, 0.92) 0%, rgba(0, 56, 118, 0.78) 48%, rgba(0, 24, 56, 0.20) 100%)',
            }}
          />

          {/* Slide Content Overlay */}
          <div className="relative z-10 w-full px-5 pt-7 pb-16 sm:px-10 sm:py-12 sm:pb-16 lg:px-14 lg:py-12 lg:pb-16 club-overlay-zone">
            <div className="max-w-xl space-y-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="club-red-bg px-3 py-1 rounded-full text-[11px] font-black tracking-wider uppercase shadow-md">
                  {lang === 'es' ? activeSlide.badgeEs : activeSlide.badgeEn}
                </span>
                <span className="club-gold-badge px-3 py-1 rounded-full text-[11px] font-black tracking-wider uppercase shadow-md">
                  {lang === 'es' ? activeSlide.highlightEs : activeSlide.highlightEn}
                </span>
              </div>

              <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black text-white leading-tight drop-shadow-sm">
                {lang === 'es' ? activeSlide.titleEs : activeSlide.titleEn}
              </h1>

              <p className="text-xs sm:text-sm lg:text-base text-slate-200 leading-relaxed max-w-lg">
                {lang === 'es' ? activeSlide.subtitleEs : activeSlide.subtitleEn}
              </p>

              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <Link
                  to={activeSlide.ctaTo}
                  className="club-red-bg px-5 py-3 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 shadow-lg transition-transform hover:scale-[1.02]"
                >
                  <ShoppingBag className="w-4 h-4" />
                  {lang === 'es' ? activeSlide.ctaEs : activeSlide.ctaEn}
                  <ArrowRight className="w-4 h-4" />
                </Link>
                {activeSlide.secondaryTo && (
                  <Link
                    to={activeSlide.secondaryTo}
                    className="px-4 py-3 rounded-xl text-xs sm:text-sm font-extrabold border-2 border-white/80 text-white hover:bg-white/15 backdrop-blur-xs transition-colors"
                    style={{ color: '#ffffff' }}
                  >
                    {lang === 'es' ? activeSlide.secondaryCtaEs : activeSlide.secondaryCtaEn}
                  </Link>
                )}
              </div>
            </div>
          </div>

          {/* Prev / Next Arrows */}
          <button
            type="button"
            onClick={() => setSlideIdx((prev) => (prev - 1 + PROMO_SLIDES.length) % PROMO_SLIDES.length)}
            aria-label={t('Oferta anterior', 'Previous slide')}
            className="fm-solid-brand hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full items-center justify-center bg-black/55 hover:bg-black/80 text-white backdrop-blur-xs cursor-pointer transition-colors"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setSlideIdx((prev) => (prev + 1) % PROMO_SLIDES.length)}
            aria-label={t('Siguiente oferta', 'Next slide')}
            className="fm-solid-brand hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full items-center justify-center bg-black/55 hover:bg-black/80 text-white backdrop-blur-xs cursor-pointer transition-colors"
          >
            <ChevronRight className="w-5 h-5" />
          </button>

          {/* Bottom Carousel Controls & Dots */}
          <div className="absolute bottom-3.5 left-5 right-5 sm:left-10 sm:right-10 z-20 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {PROMO_SLIDES.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSlideIdx(idx)}
                  aria-label={`Slide ${idx + 1}`}
                  className={`h-2.5 rounded-full transition-all cursor-pointer ${
                    idx === slideIdx ? 'w-9 bg-[#ffd100]' : 'w-2.5 bg-white/55 hover:bg-white/85'
                  }`}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="fm-solid-brand px-2.5 py-1 rounded-full bg-black/60 hover:bg-black/85 text-[10px] font-bold text-white flex items-center gap-1 cursor-pointer"
            >
              {paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
              <span>{paused ? t('Reanudar', 'Play') : t('Auto', 'Auto')}</span>
            </button>
          </div>
        </section>

        {/* 2. MINI THUMBNAIL QUICK-JUMP STRIP FOR THE 4 PROMO BANNERS */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {PROMO_SLIDES.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSlideIdx(idx)}
              className={`group rounded-2xl overflow-hidden border-2 text-left transition-all cursor-pointer flex items-center gap-3 p-2.5 bg-slate-900 ${
                idx === slideIdx
                  ? 'border-[#c81010] shadow-md'
                  : 'border-slate-800 hover:border-[#005daa]/50 opacity-85 hover:opacity-100'
              }`}
            >
              <img
                src={s.image}
                alt={lang === 'es' ? s.highlightEs : s.highlightEn}
                className="w-16 h-12 rounded-xl object-cover shrink-0"
              />
              <div className="min-w-0">
                <div className="text-[10px] font-black uppercase truncate" style={{ color: '#c81010' }}>
                  {lang === 'es' ? s.highlightEs : s.highlightEn}
                </div>
                <div className="text-xs font-bold text-white line-clamp-2 leading-snug">
                  {lang === 'es' ? s.titleEs : s.titleEn}
                </div>
              </div>
            </button>
          ))}
        </section>

        {/* 3. LIVE WEEKLY AD — OFERTAS ACTUALES EN TIENDA (FROM POSTGRESQL) */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider" style={{ color: '#c81010' }}>
                <Flame className="w-4 h-4" /> {t('Folleto Semanal en Vivo', 'Live Weekly Ad Savings')}
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-white mt-0.5">
                {t('Ofertas Activas de Esta Semana', "This Week's Hot Warehouse Deals")}
              </h2>
            </div>
            <Link
              to="/shop"
              className="club-navy-bg px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 shadow-xs"
            >
              {t('Ver Todo el Catálogo', 'Shop All Products')} <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {liveCampaigns.slice(0, 4).map((c: any) => {
              const prod = c.product;
              const promoPrice =
                prod && c.promoType === 'PERCENT_OFF' && c.promoValue
                  ? prod.price * (1 - c.promoValue / 100)
                  : prod?.price;

              return (
                <div
                  key={c.id}
                  className="rounded-2xl bg-slate-900 border border-slate-800 hover:border-[#005daa]/50 overflow-hidden flex flex-col justify-between transition-all hover:-translate-y-0.5 shadow-xs"
                >
                  {/* Costco-style Red Savings Top Bar */}
                  <div className="club-red-bg px-3.5 py-1.5 flex items-center justify-between text-[10px] font-black uppercase tracking-wider">
                    <span>{c.badgeText || 'INSTANT SAVINGS'}</span>
                    <span className="flex items-center gap-1 opacity-90">
                      <Clock className="w-3 h-3" /> {t('Vigente', 'Live')}
                    </span>
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-4xl">{prod?.imageEmoji || '🛒'}</span>
                        {c.membersOnly && (
                          <span className="club-gold-badge px-2 py-0.5 rounded-full text-[9px] font-black uppercase">
                            {t('Solo Miembros', 'Members Only')}
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-black text-white leading-snug">
                        {lang === 'es' ? c.titleEs : c.titleEn}
                      </h3>
                      {prod && (
                        <div className="text-[11px] text-slate-400">
                          {lang === 'es' ? prod.nameEs : prod.nameEn} • {prod.aisle}
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-2">
                      {prod ? (
                        <div>
                          <div className="flex items-baseline gap-1.5">
                            <span className="text-lg font-black" style={{ color: '#c81010' }}>
                              {formatUsd(promoPrice || prod.price)}
                            </span>
                            {promoPrice && promoPrice < prod.price && (
                              <span className="text-xs line-through text-slate-400">{formatUsd(prod.price)}</span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400 font-semibold">
                            {prod.unitType === 'LB' ? '/ lb' : t('por pieza', 'each')} •{' '}
                            {prod.stockFloor > 0 ? t('En existencia', 'In stock') : t('Agotado', 'Out of stock')}
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs font-black" style={{ color: '#005daa' }}>
                          {t('Oferta Departamental', 'Dept. Savings')}
                        </span>
                      )}

                      <Link
                        to="/shop"
                        className="club-navy-bg px-3 py-2 rounded-xl text-xs font-black shrink-0"
                      >
                        {t('Comprar', 'Shop')} →
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Fill with additional live discounted/clearance products if fewer than 4 campaigns */}
            {liveCampaigns.length < 4 &&
              promoProducts.slice(0, 4 - liveCampaigns.length).map((prod: any) => (
                <div
                  key={prod.id}
                  className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden flex flex-col justify-between"
                >
                  <div className="club-red-bg px-3.5 py-1.5 text-[10px] font-black uppercase tracking-wider">
                    {lang === 'es' ? prod.promoLabelEs || prod.promoType : prod.promoLabelEn || prod.promoType}
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <span className="text-4xl">{prod.imageEmoji}</span>
                      <h3 className="text-sm font-black text-white mt-2">
                        {lang === 'es' ? prod.nameEs : prod.nameEn}
                      </h3>
                      <div className="text-[11px] text-slate-400">{prod.aisle}</div>
                    </div>
                    <div className="pt-3 border-t border-slate-800 flex items-center justify-between">
                      <span className="text-lg font-black" style={{ color: '#c81010' }}>
                        {formatUsd(prod.price)}
                      </span>
                      <Link to="/shop" className="club-navy-bg px-3 py-2 rounded-xl text-xs font-black">
                        {t('Comprar', 'Shop')} →
                      </Link>
                    </div>
                  </div>
                </div>
              ))}
          </div>
        </section>

        {/* 4. DIGITAL COUPONS + DEPARTMENTS QUICK SHOP */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Active Digital Coupons */}
          <div className="lg:col-span-5 rounded-3xl bg-slate-900 border border-slate-800 p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-black text-white flex items-center gap-2">
                <Ticket className="w-4 h-4" style={{ color: '#c81010' }} />
                {t('Cupones Digitales Activos', 'Active Digital Coupons')}
              </h3>
              <Link to={user ? '/account' : '/register'} className="text-xs font-extrabold hover:underline" style={{ color: '#005daa' }}>
                {user ? t('Ver Mi Monedero →', 'My Wallet →') : t('Activar Gratis →', 'Join Free →')}
              </Link>
            </div>
            <div className="space-y-2.5">
              {liveCoupons.slice(0, 3).map((cp: any) => (
                <div
                  key={cp.id}
                  className="rounded-xl bg-slate-950/75 border-2 border-dashed border-[#005daa]/35 p-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <span className="club-gold-badge px-2 py-0.5 rounded font-mono text-[10px] font-black">
                      {cp.code}
                    </span>
                    <div className="font-bold text-white mt-1 truncate">
                      {lang === 'es' ? cp.titleEs : cp.titleEn}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {t('Compra mínima:', 'Min. purchase:')} {formatUsd(cp.minPurchaseUsd)}
                    </div>
                  </div>
                  <Link
                    to={user ? '/shop' : '/register'}
                    className="club-red-bg px-3 py-1.5 rounded-lg text-[11px] font-black shrink-0"
                  >
                    {t('Usar', 'Use')}
                  </Link>
                </div>
              ))}
            </div>
          </div>

          {/* Shop by Department */}
          <div className="lg:col-span-7 rounded-3xl bg-slate-900 border border-slate-800 p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-black text-white">
                {t('Explora Nuestros Departamentos', 'Shop by Department')}
              </h3>
              <Link to="/shop" className="text-xs font-extrabold hover:underline" style={{ color: '#005daa' }}>
                {t('Ir a Tienda Online →', 'Open Online Shop →')}
              </Link>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {departments.map((d: any) => (
                <Link
                  key={d.id}
                  to="/shop"
                  className="rounded-xl bg-slate-950/75 hover:bg-slate-800 border border-slate-800 hover:border-[#005daa]/45 p-3 flex items-center gap-2.5 transition-colors"
                >
                  <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: d.color }} />
                  <div className="min-w-0">
                    <div className="text-xs font-black text-white truncate">
                      {lang === 'es' ? d.nameEs : d.nameEn}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">{d.aisleRange}</div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* 5. COSTCO-STYLE MEMBERSHIP & EASY SIGN-UP BANNER (ONLY FOR GUESTS) */}
        {!user && (
          <section className="club-navy-deep rounded-3xl p-6 sm:p-8 shadow-lg space-y-5 club-overlay-zone">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                <div className="inline-flex items-center gap-2">
                  <span className="club-gold-badge px-3 py-1 rounded-full text-[11px] font-black uppercase">
                    FreshMarket Rewards • +100 pts 🎁
                  </span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-black text-white">
                  {t(
                    'Únete Gratis y Ahorra Más en Cada Compra',
                    'Join Free & Unlock Member-Only Warehouse Savings',
                  )}
                </h2>
                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                  {t(
                    'Regístrate en segundos con tu cuenta de Google, Apple o correo electrónico. Recibe $1.00 de bienvenida, cupones digitales, "Compra de Nuevo" y tus tickets por email.',
                    'Sign up in seconds with Google, Apple, or email. Claim $1.00 welcome bonus, digital coupons, Buy It Again & instant email receipts.',
                  )}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row lg:flex-col gap-2.5 shrink-0 min-w-[260px]">
                <SocialCustomerAuth compact={false} />
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    to="/register"
                    className="club-red-bg py-2.5 px-3 rounded-xl text-xs font-black text-center shadow-sm"
                  >
                    {t('Registro con Email', 'Sign Up with Email')}
                  </Link>
                  <Link
                    to="/login"
                    className="py-2.5 px-3 rounded-xl text-xs font-extrabold text-center border border-white/40 hover:bg-white/10 text-white"
                    style={{ color: '#ffffff' }}
                  >
                    {t('Acceso Personal', 'Staff / Login')}
                  </Link>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 6. PUBLIC IN-STORE KIOSKS BAR (Self-Checkout & Price Checker) */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Link
            to="/self-checkout"
            className="group rounded-2xl bg-slate-900 border border-slate-800 hover:border-[#005daa]/50 p-5 flex items-center justify-between gap-4 transition-all"
          >
            <div className="flex items-center gap-3.5">
              <div className="club-navy-bg w-12 h-12 rounded-2xl flex items-center justify-center shrink-0">
                <ScanBarcode className="w-6 h-6" />
              </div>
              <div>
                <div className="text-sm font-black text-white group-hover:underline">
                  {t('Estación de Autocobro (Self-Checkout)', 'Self-Checkout Lanes (SCO)')}
                </div>
                <div className="text-xs text-slate-400 mt-0.5">
                  {t('Escanea y paga tus compras rápido con verificación de peso.', 'Scan and check out fast with guided bagging verification.')}
                </div>
              </div>
            </div>
            <ArrowRight className="w-5 h-5 text-slate-400 shrink-0" />
          </Link>

          <Link
            to="/price-checker"
            className="group rounded-2xl bg-slate-900 border border-slate-800 hover:border-[#c81010]/50 p-5 flex items-center justify-between gap-4 transition-all"
          >
            <div className="flex items-center gap-3.5">
              <div className="club-red-bg w-12 h-12 rounded-2xl flex items-center justify-center shrink-0">
                <Tag className="w-6 h-6" />
              </div>
              <div>
                <div className="text-sm font-black text-white group-hover:underline">
                  {t('Consultor de Precios en Pasillo', 'In-Aisle Price Checker Kiosk')}
                </div>
                <div className="text-xs text-slate-400 mt-0.5">
                  {t('Verifica precios, promociones activas y pasillo al instante.', 'Scan any barcode to check live prices, deals & aisle.')}
                </div>
              </div>
            </div>
            <ArrowRight className="w-5 h-5 text-slate-400 shrink-0" />
          </Link>
        </section>
      </div>
    );
  }

  // ===========================================================================
  // VIEW B: AUTHENTICATED STORE STAFF (ADMIN, MANAGER, CASHIER, WAREHOUSE, ETC.)
  // Clean Role-Scoped Operations & Executive Dashboard
  // ===========================================================================
  const kpis = dash?.kpis;

  const rawSections: Array<{ id: string; title: string; subtitle: string; cards: WorkspaceCard[] }> = [
    {
      id: 'floor',
      title: t('Operación de Personal en Piso y Logística', 'Staff Floor & Logistics Operations'),
      subtitle: t(
        'Estaciones autorizadas para tu rol sincronizadas en tiempo real.',
        'Authorized stations for your role synced in real time.',
      ),
      cards: [
        {
          to: '/pos',
          title: t('Cajas Tradicionales (POS)', 'Traditional POS Lanes'),
          desc: t(
            'Báscula etiquetadora (lb), Tax US, EBT/SNAP, Apple/Google Pay, MSI y ticket térmico.',
            'US scale (lb), Sales Tax, EBT/SNAP, Apple/Google Pay, 0% APR & thermal receipt.',
          ),
          icon: Monitor,
          iconBg: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
          badge: '3 Cajas',
          allowedRoles: ['ADMIN', 'MANAGER', 'CASHIER'],
        },
        {
          to: '/customer-service',
          title: t('Atención a Clientes y RMAs', 'Guest Services & RMAs'),
          desc: t(
            'Autorización de devoluciones, reemplazos, crédito en tienda y RMAs a proveedores.',
            'Customer returns, replacements, store credit, and vendor RMA tracking.',
          ),
          icon: Headset,
          iconBg: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
          badge: 'CS Desk',
          allowedRoles: ['CUSTOMER_SERVICE', 'ADMIN', 'MANAGER'],
        },
        {
          to: '/ops',
          title: t('Pickers y Repartidores', 'Pickers & Drivers'),
          desc: t(
            'Surtido ordenado por pasillo, llegada Curbside, GPS en vivo y entrega con PIN.',
            'Aisle-sorted picking, Curbside alerts, live GPS & 4-digit PIN delivery.',
          ),
          icon: Truck,
          iconBg: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
          badge: 'Logística',
          allowedRoles: ['ADMIN', 'MANAGER', 'PICKER', 'DRIVER'],
        },
      ],
    },
    {
      id: 'management',
      title: t('Administración, BI y Control', 'Management, BI & Control'),
      subtitle: t(
        'Decisiones inteligentes, inventarios, proveedores, nómina y aprobaciones.',
        'Smart BI reports, inventory, purchasing, payroll & manager overrides.',
      ),
      cards: [
        {
          to: '/admin?tab=bi',
          title: t('Centro de Inteligencia BI', 'BI Intelligence Hub'),
          desc: t(
            '7 reportes inteligentes: GMROI, tráfico vs. cajas, antifraude, combos, proveedores y RFM.',
            '7 smart reports: GMROI, traffic vs. staffing, anti-fraud, market basket & RFM.',
          ),
          icon: Brain,
          iconBg: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30',
          badge: '7 Reportes BI',
          allowedRoles: ['ADMIN', 'MANAGER', 'AUDITOR'],
        },
        {
          to: '/admin',
          title: t('ERP Backoffice Completo', 'Full Backoffice ERP'),
          desc: t(
            'Stock, FEFO, compras en andén, CxP proveedores, gastos, nómina, clientes y OAuth.',
            'Stock, FEFO, blind dock receiving, AP bills, expenses, payroll, customers & OAuth.',
          ),
          icon: Building2,
          iconBg: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
          badge: 'ERP',
          allowedRoles: ['ADMIN', 'MANAGER', 'WAREHOUSE', 'RECEIVER', 'AUDITOR'],
        },
        {
          to: '/admin?tab=production',
          title: t('Producción e Inventario Cíclico', 'Production & Cycle Counts'),
          desc: t(
            'Lotes de panadería/deli con FEFO automático y conteos físicos sin cerrar tienda.',
            'Bakery/deli batch production with FEFO lots & mobile cycle counts.',
          ),
          icon: ChefHat,
          iconBg: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
          badge: 'Operación',
          allowedRoles: ['ADMIN', 'MANAGER', 'WAREHOUSE', 'AUDITOR'],
        },
        {
          to: '/manager',
          title: t('Consola Cajero Manager', 'Manager Console'),
          desc: t(
            'Autorizaciones instantáneas vía Push, NFC o PIN (1234) con bitácora antifraude.',
            'Instant Push/NFC/PIN (1234) approvals with full loss-prevention audit.',
          ),
          icon: ShieldCheck,
          iconBg: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
          badge: 'PIN: 1234',
          allowedRoles: ['ADMIN', 'MANAGER'],
        },
      ],
    },
    {
      id: 'online',
      title: t('Tienda Pública y Autoservicio', 'Public Storefront & Kiosks'),
      subtitle: t('Accesos públicos para clientes y pruebas rápidas.', 'Public customer stations & quick checks.'),
      cards: [
        {
          to: '/shop',
          title: t('Tienda Online + Recetas', 'Online Shop + Recipes'),
          desc: t('Catálogo online, Recetas al Carrito, Pickup y Delivery.', 'Online catalog, Recipe-to-Cart, Pickup & Delivery.'),
          icon: ShoppingBag,
          iconBg: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
          badge: 'Tienda Web',
        },
        {
          to: '/self-checkout',
          title: t('Autocobro (Self-Checkout)', 'Self-Checkout (SCO)'),
          desc: t('2 carriles guiados con verificación de peso en bolsa.', '2 guided lanes with bagging weight sensor.'),
          icon: ScanBarcode,
          iconBg: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
          badge: '2 Carriles',
        },
        {
          to: '/price-checker',
          title: t('Consultor de Precios', 'Price Checker Kiosks'),
          desc: t('Escaneo UPC/báscula, ofertas vigentes y ubicación en pasillo.', 'UPC/scale scan, active deals & aisle lookup.'),
          icon: Tag,
          iconBg: 'bg-violet-500/15 text-violet-400 border-violet-500/30',
          badge: '3 Kioscos',
        },
        {
          to: '/account',
          title: t('Mi Cuenta y Monedero', 'Rewards & Wallet'),
          desc: t('Puntos de lealtad, cupones y cuentas vinculadas.', 'Loyalty wallet, coupons & linked accounts.'),
          icon: Wallet,
          iconBg: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
          badge: 'Loyalty',
        },
      ],
    },
  ];

  const sections = rawSections
    .map((sec) => ({ ...sec, cards: sec.cards.filter((c) => canSee(c.allowedRoles)) }))
    .filter((sec) => sec.cards.length > 0);

  return (
    <div className="space-y-7">
      {/* Staff Executive Hero */}
      <section className="club-navy-deep rounded-3xl p-6 sm:p-8 shadow-md club-overlay-zone">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-white text-xs font-bold">
              <Sparkles className="w-3.5 h-3.5 text-[#ffd100]" />
              {t('Panel Operativo:', 'Staff Workspace:')} {user?.role} • FreshMarket Wholesale
            </div>
            <h1 className="text-2xl sm:text-4xl font-black text-white tracking-tight">
              {t(`¡Hola, ${user?.name.split(' ')[0]}!`, `Welcome back, ${user?.name.split(' ')[0]}`)}
            </h1>
            <p className="text-sm text-slate-200 leading-relaxed">
              {t(
                'Accede a tus estaciones autorizadas en tiempo real. Todos los módulos están sincronizados con PostgreSQL.',
                'Access your authorized stations in real time. All modules sync live with PostgreSQL.',
              )}
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5 shrink-0">
            {canSee(['ADMIN', 'MANAGER', 'CASHIER']) && (
              <Link to="/pos" className="club-red-bg px-4 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 shadow-sm">
                <Monitor className="w-4 h-4" /> {t('Abrir Caja POS', 'Open POS')}
              </Link>
            )}
            {canSee(['ADMIN', 'MANAGER', 'AUDITOR']) && (
              <Link
                to="/admin?tab=bi"
                className="club-gold-badge px-4 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 shadow-sm"
              >
                <Brain className="w-4 h-4" /> {t('Inteligencia BI', 'BI Reports')}
              </Link>
            )}
            <Link
              to="/login"
              className="px-4 py-2.5 rounded-xl border border-white/40 hover:bg-white/10 text-white text-xs font-bold flex items-center gap-2"
              style={{ color: '#ffffff' }}
            >
              <UserCheck className="w-4 h-4" /> {t('Cambiar Rol', 'Switch Role')}
            </Link>
          </div>
        </div>
      </section>

      {/* Live Executive KPI Cards */}
      {isExecutiveOrOps && (
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {canSee(['ADMIN', 'MANAGER', 'AUDITOR']) && (
            <Link
              to="/admin?tab=reports"
              className="rounded-2xl bg-slate-900 border border-slate-800 hover:border-[#005daa]/50 p-4 transition-all hover:-translate-y-0.5 flex flex-col justify-between gap-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-400">{t('Ventas de Hoy', "Today's Revenue")}</span>
                <span className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
                  <DollarSign className="w-4 h-4" />
                </span>
              </div>
              <div className="text-2xl font-black text-white">
                {kpis ? formatUsd(kpis.todayRevenue) : '—'}
              </div>
              <div className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1">
                {t('Ver reportes de ventas', 'View sales reports')} <ArrowRight className="w-3 h-3" />
              </div>
            </Link>
          )}

          {canSee(['ADMIN', 'MANAGER', 'PICKER', 'DRIVER']) && (
            <Link
              to="/ops"
              className="rounded-2xl bg-slate-900 border border-slate-800 hover:border-[#005daa]/50 p-4 transition-all hover:-translate-y-0.5 flex flex-col justify-between gap-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-400">{t('Pedidos Online Activos', 'Active Online Orders')}</span>
                <span className="w-8 h-8 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center">
                  <Package className="w-4 h-4" />
                </span>
              </div>
              <div className="text-2xl font-black text-white">{kpis?.activeOnlineOrders ?? '—'}</div>
              <div className="text-[11px] text-sky-400 font-semibold flex items-center gap-1">
                {t('Ir a Pickers y Reparto', 'Open Pick & Delivery')} <ArrowRight className="w-3 h-3" />
              </div>
            </Link>
          )}

          {canSee(['ADMIN', 'MANAGER', 'WAREHOUSE', 'RECEIVER', 'AUDITOR']) && (
            <Link
              to="/admin?tab=expiry"
              className="rounded-2xl bg-slate-900 border border-slate-800 hover:border-amber-500/50 p-4 transition-all hover:-translate-y-0.5 flex flex-col justify-between gap-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-400">{t('Lotes FEFO / Stock', 'FEFO & Stock Alerts')}</span>
                <span className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center">
                  <AlertTriangle className="w-4 h-4" />
                </span>
              </div>
              <div className="text-2xl font-black text-amber-400">
                {kpis ? `${kpis.expiringLotsCount} / ${stockAlertCount ?? 0}` : '—'}
              </div>
              <div className="text-[11px] text-amber-400 font-semibold flex items-center gap-1">
                {t('Revisar caducidad y stock', 'Review FEFO & stock')} <ArrowRight className="w-3 h-3" />
              </div>
            </Link>
          )}

          {isAdminOrManager && (
            <Link
              to="/manager"
              className="rounded-2xl bg-slate-900 border border-slate-800 hover:border-[#c81010]/50 p-4 transition-all hover:-translate-y-0.5 flex flex-col justify-between gap-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-400">{t('Alertas Frío / Manager', 'Cold & Manager Alerts')}</span>
                <span className="w-8 h-8 rounded-xl bg-rose-500/15 text-rose-400 flex items-center justify-center">
                  <Thermometer className="w-4 h-4" />
                </span>
              </div>
              <div className="text-2xl font-black text-rose-400">
                {kpis ? `${kpis.tempAlertsCount} / ${kpis.pendingApprovals || 0}` : '—'}
              </div>
              <div className="text-[11px] text-rose-400 font-semibold flex items-center gap-1">
                {t('Abrir Consola Manager', 'Open Manager Console')} <ArrowRight className="w-3 h-3" />
              </div>
            </Link>
          )}
        </section>
      )}

      {/* Role-Filtered Workspace Sections */}
      <div className="space-y-6">
        {sections.map((section) => (
          <section key={section.id} className="space-y-3">
            <div>
              <h2 className="text-base sm:text-lg font-black text-white">{section.title}</h2>
              <p className="text-xs text-slate-400">{section.subtitle}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              {section.cards.map((card) => {
                const Icon = card.icon;
                return (
                  <div
                    key={card.to}
                    className="group rounded-2xl bg-slate-900 border border-slate-800 hover:border-[#005daa]/50 p-5 flex flex-col justify-between gap-4 transition-all hover:-translate-y-0.5"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className={`w-10 h-10 rounded-xl border flex items-center justify-center ${card.iconBg}`}>
                          <Icon className="w-5 h-5" />
                        </div>
                        <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                          {card.badge}
                        </span>
                      </div>
                      <div>
                        <h3 className="text-sm font-black text-white group-hover:text-emerald-400 transition-colors">
                          {card.title}
                        </h3>
                        <p className="text-xs text-slate-400 leading-relaxed mt-1">{card.desc}</p>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-800 flex items-center justify-between">
                      <Link
                        to={card.to}
                        className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-400 hover:underline"
                      >
                        {t('Abrir', 'Open')} <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                      <a
                        href={card.to}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white"
                      >
                        {t('Nueva pestaña', 'New tab')} <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      {/* Collapsible Demo Guide (Admin / Manager) */}
      {isAdminOrManager && (
        <section className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-800/60 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              <BookOpen className="w-5 h-5 text-emerald-400 shrink-0" />
              <div>
                <div className="text-sm font-black text-white">
                  {t('Guía Rápida para Presentar la Demo (6 Flujos Estrella)', 'Quick Demo Presentation Guide (6 Hero Flows)')}
                </div>
                <div className="text-xs text-slate-400">
                  {t('Haz clic para expandir el recorrido paso a paso', 'Click to expand step-by-step walkthrough')}
                </div>
              </div>
            </div>
            <ChevronDown className={`w-5 h-5 text-slate-400 transition-transform ${showGuide ? 'rotate-180' : ''}`} />
          </button>

          {showGuide && (
            <div className="px-5 pb-5 pt-2 border-t border-slate-800 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              {[
                t('1. Cajas (/pos): Simula báscula GS1 "2-...", mezcla productos EBT y con Tax, cobra con Apple/Google Pay, PayPal o MSI y ve el ticket térmico con QR.', '1. POS (/pos): Simulate a GS1 "2-..." scale label, mix SNAP & taxed items, pay via Apple/Google Pay, PayPal or 0% APR, and view the 80mm receipt.'),
                t('2. Consola Manager (/manager): En otra pestaña solicita cancelación o devolución desde /pos → aprueba en vivo con NFC o PIN 1234.', '2. Manager (/manager): Trigger a void/return in /pos → approve live via NFC or PIN 1234 from a second tab.'),
                t('3. Autocobro (/self-checkout): Escanea cerveza IPA (21+) o simula discrepancia de peso en bolsa para ver el bloqueo y liberación remota.', '3. Self-Checkout (/self-checkout): Scan Craft IPA (21+) or bagging mismatch to test remote manager unlock.'),
                t('4. Tienda Online (/shop → /ops): Usa el Asistente de Recetas al Carrito, confirma Pickup/Delivery, súrtelo por pasillo y entrega con GPS + PIN.', '4. Online Shop (/shop → /ops): Try Recipe-to-Cart, place Pickup/Delivery, pick aisle-by-aisle, and deliver with GPS + PIN.'),
                t('5. ERP & BI (/admin?tab=bi): Explora los 7 reportes inteligentes (GMROI, Mapa de calor, Antifraude, Market Basket, Proveedores, RFM y Fiscal TX).', '5. ERP & BI (/admin?tab=bi): Explore all 7 smart BI reports (GMROI, Staffing Heatmap, Fraud Radar, Market Basket, Suppliers, RFM & TX Tax).'),
                t('6. Producción y Conteo Cíclico (/admin?tab=production): Hornea un lote de croissants con FEFO automático y realiza un conteo físico sin cerrar tienda.', '6. Production & Cycle Counts (/admin?tab=production): Run a bakery batch with auto FEFO lot and reconcile a mobile cycle count.'),
              ].map((step, idx) => (
                <div
                  key={idx}
                  className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 text-slate-300 leading-relaxed flex items-start gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{step}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
