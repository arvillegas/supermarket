import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShoppingBag,
  Car,
  Truck,
  CheckCircle2,
  MapPin,
  Plus,
  Minus,
  Sparkles,
  Wallet,
  ChefHat,
  Clock,
} from 'lucide-react';
import { formatUsd, round2 } from '@supermercado/shared';
import { apiGet, apiPost, getSocket } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { useAuth } from '../lib/auth';
import { SocialCustomerAuth } from '../components/SocialCustomerAuth';

export function ShopPage() {
  const { lang, t } = useI18n();
  const { user, refreshUser } = useAuth();
  const [bootstrap, setBootstrap] = useState<any>(null);
  const [orders, setOrders] = useState<any[]>([]);
  const [dept, setDept] = useState('ALL');
  const [cart, setCart] = useState<Array<{ product: any; quantity: number }>>([]);
  const [fulfillmentType, setFulfillmentType] = useState<'CURBSIDE_PICKUP' | 'DELIVERY'>('CURBSIDE_PICKUP');
  const [customerName, setCustomerName] = useState('Emily Carter');
  const [customerPhone, setCustomerPhone] = useState('(512) 555-0188');
  const [deliveryAddress, setDeliveryAddress] = useState('1605 S Congress Ave, Austin, TX 78704');
  const [pickupSlot, setPickupSlot] = useState('Today 5:00 PM - 6:00 PM');
  const [substitutionPref, setSubstitutionPref] = useState('ALLOW_SIMILAR');
  const [parkingSpot, setParkingSpot] = useState('Spot #4');
  const [redeemWallet, setRedeemWallet] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<any>(null);
  const [offersData, setOffersData] = useState<any>(null);
  const [customerProfile, setCustomerProfile] = useState<any>(null);
  const [couponCode, setCouponCode] = useState('');
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [couponMsg, setCouponMsg] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [giftCardNumber, setGiftCardNumber] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'APPLE_PAY' | 'GOOGLE_PAY' | 'PAYPAL' | 'CARD_ONLINE'>('APPLE_PAY');
  const [installmentMonths, setInstallmentMonths] = useState<number>(1);
  const [customerEmailInput, setCustomerEmailInput] = useState('rachel@example.com');

  // Smart Recipe-to-Cart Assistant
  const [recipePrompt, setRecipePrompt] = useState('');
  const [recipeServings, setRecipeServings] = useState(4);
  const [recipeLoading, setRecipeLoading] = useState(false);
  const [recipeResult, setRecipeResult] = useState<any>(null);
  const [recipeBanner, setRecipeBanner] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setCustomerName(user.name);
      setCustomerEmailInput(user.email);
      if (user.phone) setCustomerPhone(user.phone);
      apiGet('/customer/me').then(setCustomerProfile).catch(() => {});
    } else {
      setCustomerProfile(null);
    }
  }, [user]);

  const loadAll = async () => {
    const [b, o, off] = await Promise.all([apiGet('/bootstrap'), apiGet('/orders'), apiGet('/offers')]);
    setBootstrap(b);
    setOrders(o);
    setOffersData(off);
  };

  useEffect(() => {
    loadAll().catch(console.error);
    const socket = getSocket();
    const reload = () => loadAll().catch(console.error);
    socket.on('order:updated', reload);
    socket.on('driver:location', reload);
    return () => {
      socket.off('order:updated', reload);
      socket.off('driver:location', reload);
    };
  }, []);

  const addToCart = (product: any) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product.id === product.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1 };
        return copy;
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const updateQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((i) => (i.product.id === productId ? { ...i, quantity: i.quantity + delta } : i))
        .filter((i) => i.quantity > 0),
    );
  };

  const subtotal = round2(cart.reduce((a, i) => a + i.product.price * i.quantity, 0));
  const deliveryFee = fulfillmentType === 'DELIVERY' ? 4.99 : 0;
  const availablePoints = user?.loyaltyPoints || 0;
  const maxWalletDiscount = round2(availablePoints / 100);
  const afterCoupon = Math.max(0, round2(subtotal + deliveryFee - couponDiscount));
  const appliedWalletDiscount = redeemWallet ? Math.min(maxWalletDiscount, afterCoupon) : 0;
  const estTotal = Math.max(0, round2(afterCoupon - appliedWalletDiscount));

  const handleApplyCoupon = async (codeOverride?: string) => {
    const code = (codeOverride ?? couponCode).trim();
    if (!code) return;
    setCouponMsg(null);
    try {
      const res = await apiPost('/coupons/validate', { code, subtotal });
      setCouponCode(res.coupon.code);
      setCouponDiscount(res.discountUsd);
      setCouponMsg(`✅ ${res.coupon.code}: -${formatUsd(res.discountUsd)} applied!`);
    } catch (err: any) {
      setCouponDiscount(0);
      setCouponMsg(`⚠️ ${err.message}`);
    }
  };

  const handleRepeatLastOrder = () => {
    const lastOrd = customerProfile?.orders?.[0];
    if (!lastOrd) return;
    const nextCart: Array<{ product: any; quantity: number }> = [];
    for (const it of lastOrd.items) {
      if (it.product) nextCart.push({ product: it.product, quantity: Math.max(1, Math.round(it.requestedQty)) });
    }
    setCart(nextCart);
  };

  const handleAddAllEssentials = () => {
    const freqs = customerProfile?.frequentProducts || [];
    for (const f of freqs.slice(0, 5)) {
      addToCart(f.product);
    }
  };

  const handleGenerateRecipe = async (promptOverride?: string, servingsOverride?: number) => {
    const q = (promptOverride ?? recipePrompt).trim();
    if (!q) return;
    setRecipePrompt(q);
    setRecipeLoading(true);
    setRecipeBanner(null);
    try {
      const res = await apiPost('/shop/recipe-to-cart', {
        prompt: q,
        servings: servingsOverride ?? recipeServings,
      });
      setRecipeResult(res);
    } finally {
      setRecipeLoading(false);
    }
  };

  const handleAddRecipeToCart = () => {
    if (!recipeResult?.items?.length) return;
    setCart((prev) => {
      const copy = [...prev];
      for (const item of recipeResult.items) {
        const idx = copy.findIndex((c) => c.product.id === item.product.id);
        if (idx >= 0) {
          copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + item.quantity };
        } else {
          copy.push({ product: item.product, quantity: item.quantity });
        }
      }
      return copy;
    });
    setRecipeBanner(
      t(
        `✅ ${recipeResult.items.length} ingredientes agregados al carrito!`,
        `✅ ${recipeResult.items.length} ingredients added to your cart!`,
      ),
    );
    setTimeout(() => setRecipeBanner(null), 4000);
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    setCheckoutError(null);
    try {
      const order = await apiPost('/orders', {
        customerName,
        customerPhone,
        customerEmail: customerEmailInput || user?.email || 'customer@example.com',
        fulfillmentType,
        pickupSlot,
        deliveryAddress,
        substitutionPref,
        redeemPoints: redeemWallet ? availablePoints : 0,
        couponCode: couponDiscount > 0 ? couponCode : undefined,
        giftCardNumber: giftCardNumber.trim() || undefined,
        paymentMethod,
        installmentMonths,
        items: cart.map((c) => ({ productId: c.product.id, quantity: c.quantity })),
      });
      setPlacedOrder(order);
      setCart([]);
      setRedeemWallet(false);
      setCouponCode('');
      setCouponDiscount(0);
      setCouponMsg(null);
      setGiftCardNumber('');
      refreshUser().catch(() => {});
      if (user) apiGet('/customer/me').then(setCustomerProfile).catch(() => {});
      loadAll();
    } catch (err: any) {
      setCheckoutError(err.message);
      loadAll();
    }
  };

  const handleCurbsideArrive = async (orderId: string) => {
    await apiPost(`/orders/${orderId}/curbside-arrive`, { parkingSpot });
    loadAll();
  };

  if (!bootstrap) return <div className="p-8 text-center text-slate-400">Loading Online Storefront...</div>;

  const visible =
    dept === 'ALL' ? bootstrap.products : bootstrap.products.filter((p: any) => p.departmentId === dept);

  return (
    <div className="space-y-6">
      <div className="club-navy-deep rounded-2xl border-b-4 border-[#c81010] p-5 flex flex-wrap items-center justify-between gap-4 shadow-md club-overlay-zone">
        <div>
          <h1 className="text-xl font-black text-white flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-[#ffd100]" />
            FreshMarket USA — {t('Tienda Online (Recoger o Entrega a Domicilio)', 'Online Grocery (Curbside Pickup & Delivery)')}
          </h1>
          <p className="text-xs text-slate-200 mt-0.5">
            {t('Sincronizado con el stock real en piso de la tienda • Preferencias de sustitución • Tracking en vivo', 'Synced with live store floor stock • Substitution preferences • Live order tracking')}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setFulfillmentType('CURBSIDE_PICKUP')}
            className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer ${
              fulfillmentType === 'CURBSIDE_PICKUP' ? 'club-gold-badge shadow-sm' : 'bg-white/15 text-white border border-white/30 hover:bg-white/25'
            }`}
          >
            <Car className="w-4 h-4" /> {t('Recoger en Tienda (Gratis)', 'Curbside Pickup (Free)')}
          </button>
          <button
            onClick={() => setFulfillmentType('DELIVERY')}
            className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer ${
              fulfillmentType === 'DELIVERY' ? 'club-red-bg shadow-sm' : 'bg-white/15 text-white border border-white/30 hover:bg-white/25'
            }`}
          >
            <Truck className="w-4 h-4" /> {t('Entrega a Domicilio ($4.99)', 'Home Delivery ($4.99)')}
          </button>
        </div>
      </div>

      {placedOrder && (
        <div className="rounded-2xl bg-emerald-500/15 border border-emerald-500/40 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-6 h-6 text-emerald-400" />
            <div className="text-xs">
              <div className="font-bold text-white text-sm">
                {t('¡Pedido confirmado!', 'Order Confirmed!')} {placedOrder.orderNumber}
              </div>
              <div className="text-emerald-200">
                Payment: <strong className="text-white">{placedOrder.paymentMethod}</strong> • PIN:{' '}
                <strong className="font-mono text-white">{placedOrder.deliveryPin}</strong> •{' '}
                {placedOrder.emailSentTo && (
                  <span>📧 {t('Resumen enviado a', 'Summary emailed to')} <strong>{placedOrder.emailSentTo}</strong></span>
                )}
              </div>
            </div>
          </div>
          <button onClick={() => setPlacedOrder(null)} className="text-xs text-slate-400 hover:text-white cursor-pointer">✕</button>
        </div>
      )}

      {/* EASY CUSTOMER SIGN-IN WITH GOOGLE OR APPLE (WITHOUT LOSING CART) */}
      {!user && (
        <div className="rounded-2xl bg-slate-900 border border-emerald-500/30 p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-black text-white flex items-center gap-1.5">
              <Wallet className="w-4 h-4 text-emerald-400" />
              {t(
                'Inicia sesión en 1 clic con Google o Apple para acumular puntos y guardar tus pedidos',
                'Sign in with 1 click via Google or Apple to earn Rewards points & save orders',
              )}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {t(
                'Recibe +100 puntos de bienvenida ($1.00) sin perder los productos de tu carrito.',
                'Get +100 Welcome Bonus points ($1.00) right here without losing your cart.',
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <SocialCustomerAuth compact />
            <Link
              to="/register?next=/shop"
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-xs"
            >
              {t('Crear Cuenta con Email', 'Register with Email')}
            </Link>
          </div>
        </div>
      )}

      {/* WEEKLY AD OFFERS BANNER */}
      {offersData?.campaigns?.filter((c: any) => c.active).length > 0 && (
        <div className="rounded-2xl bg-gradient-to-r from-amber-950/50 via-slate-900 to-slate-900 border border-amber-500/40 p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" /> {t('Folleto Semanal — Ofertas Activas (Weekly Ad)', 'Digital Weekly Ad — Active Deals')}
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {offersData.campaigns
              .filter((c: any) => c.active)
              .slice(0, 4)
              .map((c: any) => (
                <div key={c.id} className="rounded-xl bg-slate-950/80 border border-amber-500/30 p-3 flex flex-col justify-between gap-2 text-xs">
                  <div>
                    <span className="px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 font-black text-[9px]">{c.badgeText}</span>
                    <div className="font-bold text-white mt-1">{lang === 'es' ? c.titleEs : c.titleEn}</div>
                  </div>
                  {c.product && (
                    <button
                      onClick={() => addToCart(c.product)}
                      className="w-full py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 text-amber-200 font-bold text-[11px] cursor-pointer"
                    >
                      + {c.product.imageEmoji} {formatUsd(c.product.price)}
                    </button>
                  )}
                </div>
              ))}
          </div>
        </div>
      )}

      {/* BUY IT AGAIN / MOST BOUGHT PRODUCTS FOR REGISTERED CUSTOMERS */}
      {customerProfile?.frequentProducts?.length > 0 && (
        <div className="rounded-2xl bg-gradient-to-r from-emerald-950/50 via-slate-900 to-slate-900 border border-emerald-500/40 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-black text-white">
                🔄 {t(`Compra de Nuevo, ${user?.name?.split(' ')[0]} (Tus Más Comprados)`, `Buy It Again, ${user?.name?.split(' ')[0]} (Your Most Bought)`)}
              </h2>
              <p className="text-[11px] text-slate-400">
                {t('Basado en tu historial de compras — agrega tus esenciales en 1 clic.', 'Based on your order history — restock your favorites in 1 click.')}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={handleAddAllEssentials}
                className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs cursor-pointer"
              >
                + {t('Agregar Mis Esenciales', 'Add All Essentials')}
              </button>
              <button
                onClick={handleRepeatLastOrder}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-bold text-xs cursor-pointer"
              >
                ↺ {t('Repetir Último Pedido', 'Repeat Last Order')}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
            {customerProfile.frequentProducts.slice(0, 6).map((fp: any) => (
              <div key={fp.product.id} className="rounded-xl bg-slate-950 border border-slate-800 p-2.5 flex flex-col justify-between text-xs">
                <div>
                  <div className="flex justify-between items-center">
                    <span className="text-2xl">{fp.product.imageEmoji}</span>
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[9px] font-black">
                      {fp.timesBought}×
                    </span>
                  </div>
                  <div className="font-bold text-white text-[11px] line-clamp-2 mt-1">
                    {lang === 'es' ? fp.product.nameEs : fp.product.nameEn}
                  </div>
                </div>
                <button
                  onClick={() => addToCart(fp.product)}
                  className="mt-2 w-full py-1 rounded-lg bg-emerald-600/30 hover:bg-emerald-600 text-emerald-200 hover:text-white font-bold text-[10px] cursor-pointer"
                >
                  + {formatUsd(fp.product.price)}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SMART RECIPE-TO-CART ASSISTANT */}
      <div className="rounded-2xl bg-gradient-to-r from-violet-950/50 via-slate-900 to-slate-900 border border-violet-500/40 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black text-white flex items-center gap-2">
              <ChefHat className="w-4 h-4 text-violet-400" />
              ✨ {t('Asistente Inteligente de Recetas al Carrito (Recipe-to-Cart)', 'Smart Recipe-to-Cart Assistant')}
            </h2>
            <p className="text-[11px] text-slate-300 mt-0.5">
              {t(
                'Escribe qué quieres cocinar y para cuántas personas — emparejamos ingredientes en stock real y los agregamos al carrito en 1 clic.',
                'Tell us what you want to cook & servings — we match live in-stock products and add them to your cart in 1 click.',
              )}
            </p>
          </div>
          {recipeBanner && (
            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold">
              {recipeBanner}
            </span>
          )}
        </div>

        {/* Preset quick chips */}
        <div className="flex flex-wrap gap-1.5">
          {[
            { es: 'Tacos de pavo con guacamole', en: 'Turkey & guacamole tacos' },
            { es: 'Pasta italiana y pan artesanal', en: 'Italian spaghetti & sourdough' },
            { es: 'Desayuno saludable con café', en: 'High-protein breakfast & coffee' },
            { es: 'Comida familiar pollo rostizado', en: 'Family rotisserie chicken salad' },
            { es: 'Tabla de quesos y cerveza IPA', en: 'Charcuterie cheese board & IPA' },
          ].map((preset) => {
            const label = lang === 'es' ? preset.es : preset.en;
            return (
              <button
                key={preset.en}
                type="button"
                onClick={() => handleGenerateRecipe(label)}
                className="px-2.5 py-1 rounded-full bg-violet-500/15 hover:bg-violet-500/30 border border-violet-500/35 text-violet-200 text-[11px] font-bold cursor-pointer"
              >
                🍳 {label}
              </button>
            );
          })}
        </div>

        {/* Input row */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleGenerateRecipe();
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <input
            type="text"
            value={recipePrompt}
            onChange={(e) => setRecipePrompt(e.target.value)}
            placeholder={t(
              'Ej. "Cena mexicana con aguacate", "Desayuno fitness", "Pasta con tomate"...',
              'e.g. "Turkey tacos with avocado", "Healthy breakfast", "Italian pasta"...',
            )}
            className="flex-1 min-w-[200px] rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
          />
          <select
            value={recipeServings}
            onChange={(e) => setRecipeServings(Number(e.target.value))}
            className="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white font-bold"
          >
            <option value={2}>2 {t('personas', 'servings')}</option>
            <option value={4}>4 {t('personas', 'servings')}</option>
            <option value={6}>6 {t('personas', 'servings')}</option>
            <option value={8}>8 {t('personas', 'servings')}</option>
          </select>
          <button
            type="submit"
            disabled={recipeLoading}
            className="px-4 py-2 rounded-xl bg-violet-500 hover:bg-violet-400 disabled:opacity-50 text-white font-black text-xs cursor-pointer"
          >
            {recipeLoading ? t('Buscando...', 'Matching...') : t('Armar Canasta', 'Build Basket')}
          </button>
        </form>

        {/* Recipe Result Preview */}
        {recipeResult && (
          <div className="rounded-xl bg-slate-950/85 border border-violet-500/35 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
              <div>
                <div className="font-black text-white text-sm">
                  {lang === 'es' ? recipeResult.titleEs : recipeResult.titleEn}
                </div>
                <div className="text-[11px] text-slate-400 flex items-center gap-3 mt-0.5">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3 text-violet-400" /> {recipeResult.prepMinutes} min
                  </span>
                  <span>
                    🍽️ {recipeResult.servings} {t('porciones', 'servings')}
                  </span>
                  <span className="text-emerald-400 font-bold">
                    {t('Total estimado:', 'Est. Total:')} {formatUsd(recipeResult.estimatedTotal)}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleAddRecipeToCart}
                  className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs cursor-pointer"
                >
                  + {t('Agregar Todos los Ingredientes al Carrito', 'Add All Ingredients to Cart')} (
                  {recipeResult.items.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRecipeResult(null)}
                  className="px-2 py-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white text-xs cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
              <div className="md:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-2">
                {recipeResult.items.map((item: any) => (
                  <div
                    key={item.product.id}
                    className="rounded-lg bg-slate-900 border border-slate-800 p-2 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-lg shrink-0">{item.product.imageEmoji}</span>
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">
                          {lang === 'es' ? item.product.nameEs : item.product.nameEn}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {lang === 'es' ? item.noteEs : item.noteEn}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-black text-violet-300">×{item.quantity}</div>
                      <div className="text-[10px] text-emerald-400 font-bold">
                        {formatUsd(item.product.price * item.quantity)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="md:col-span-5 rounded-lg bg-slate-900/70 border border-slate-800 p-2.5 space-y-1.5">
                <div className="text-[10px] font-black uppercase tracking-wider text-violet-300">
                  {t('Preparación Rápida', 'Quick Prep Steps')}
                </div>
                <ol className="list-decimal list-inside space-y-1 text-[11px] text-slate-300">
                  {(lang === 'es' ? recipeResult.stepsEs : recipeResult.stepsEn).map((st: string, i: number) => (
                    <li key={i}>{st}</li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Product Catalog */}
        <div className="lg:col-span-8 space-y-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => setDept('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                dept === 'ALL' ? 'bg-white text-slate-950' : 'bg-slate-900 text-slate-300 border border-slate-800'
              }`}
            >
              {t('Todo', 'All')}
            </button>
            {bootstrap.departments.map((d: any) => (
              <button
                key={d.id}
                onClick={() => setDept(d.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  dept === d.id ? 'club-navy-bg' : 'bg-slate-900 text-slate-300 border border-slate-800'
                }`}
              >
                {lang === 'es' ? d.nameEs : d.nameEn}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {visible.map((p: any) => {
              const availableOnline = p.stockFloor > p.onlineSafetyStock;
              return (
                <div
                  key={p.id}
                  className="rounded-2xl bg-slate-900 border border-slate-800 p-3.5 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex justify-between items-start mb-1">
                      <span className="text-3xl">{p.imageEmoji}</span>
                      {p.promoType !== 'NONE' && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[9px] font-bold flex items-center gap-0.5">
                          <Sparkles className="w-2.5 h-2.5" /> PROMO
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-bold text-white line-clamp-2">
                      {lang === 'es' ? p.nameEs : p.nameEn}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">{p.aisle}</div>
                  </div>
                  <div className="mt-3 pt-2 border-t border-slate-800 flex items-center justify-between">
                    <span className="text-sm font-black text-emerald-400">
                      {formatUsd(p.price)}{p.unitType === 'LB' ? '/lb' : ''}
                    </span>
                    <button
                      disabled={!availableOnline}
                      onClick={() => addToCart(p)}
                      className="px-2.5 py-1.5 rounded-lg club-red-bg disabled:opacity-30 text-[11px] font-bold cursor-pointer"
                    >
                      {availableOnline ? t('+ Agregar', '+ Add') : t('Agotado', 'Low Stock')}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Cart & Live Orders */}
        <div className="lg:col-span-4 space-y-4">
          <form onSubmit={handleCheckout} className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
            <h2 className="font-bold text-white text-sm">{t('Tu Carrito Online', 'Your Online Cart')} ({cart.length})</h2>
            {cart.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">{t('Agrega artículos del catálogo.', 'Add items from the catalog.')}</p>
            ) : (
              <div className="divide-y divide-slate-800 max-h-48 overflow-y-auto">
                {cart.map((c) => (
                  <div key={c.product.id} className="py-2 flex items-center justify-between text-xs">
                    <span className="truncate pr-2 text-slate-200">
                      {c.product.imageEmoji} {lang === 'es' ? c.product.nameEs : c.product.nameEn}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button type="button" onClick={() => updateQty(c.product.id, -1)} className="p-1 rounded bg-slate-800 cursor-pointer">
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="font-bold w-4 text-center">{c.quantity}</span>
                      <button type="button" onClick={() => updateQty(c.product.id, 1)} className="p-1 rounded bg-slate-800 cursor-pointer">
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2 pt-2 border-t border-slate-800 text-xs">
              <input
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Your Name"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
              />
              <input
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="Phone"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
              />
              <input
                required
                type="email"
                value={customerEmailInput}
                onChange={(e) => setCustomerEmailInput(e.target.value)}
                placeholder={t('Email para resumen de pedido', 'Email for order summary')}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
              />
              {fulfillmentType === 'DELIVERY' ? (
                <input
                  required
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="Delivery Address"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                />
              ) : (
                <input
                  value={pickupSlot}
                  onChange={(e) => setPickupSlot(e.target.value)}
                  placeholder="Pickup Window"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                />
              )}
              <select
                value={substitutionPref}
                onChange={(e) => setSubstitutionPref(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
              >
                <option value="ALLOW_SIMILAR">{t('Si no hay: Sustituir por marca similar', 'Out of stock: Substitute similar brand')}</option>
                <option value="CALL_ME">{t('Si no hay: Llamarme antes de sustituir', 'Out of stock: Call me first')}</option>
                <option value="NO_SUBS">{t('Si no hay: No sustituir (reembolsar)', 'Out of stock: Do not substitute')}</option>
              </select>
            </div>

            {/* Digital Coupon & Gift Card Inputs */}
            <div className="space-y-1.5 pt-1 text-xs">
              <div className="flex gap-1.5">
                <input
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value)}
                  placeholder={t('Cupón (ej. SAVE5, FRESH15)', 'Coupon (e.g. SAVE5, FRESH15)')}
                  className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-1.5 text-white font-mono uppercase text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => handleApplyCoupon()}
                  className="px-3 py-1.5 rounded-xl club-navy-bg font-bold text-[11px] cursor-pointer"
                >
                  {t('Aplicar', 'Apply')}
                </button>
              </div>
              {customerProfile?.clippedCoupons?.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {customerProfile.clippedCoupons.map((cp: any) => (
                    <button
                      type="button"
                      key={cp.id}
                      onClick={() => handleApplyCoupon(cp.code)}
                      className="px-2 py-0.5 rounded bg-[#005daa]/15 text-[#005daa] text-[10px] font-mono font-bold cursor-pointer"
                    >
                      🎟️ {cp.code}
                    </button>
                  ))}
                </div>
              )}
              {couponMsg && <div className="text-[11px] text-amber-300">{couponMsg}</div>}
              <input
                value={giftCardNumber}
                onChange={(e) => setGiftCardNumber(e.target.value)}
                placeholder={t('Gift Card opcional (ej. GC-FM-1001)', 'Optional Gift Card (e.g. GC-FM-1001)')}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-1.5 text-white font-mono uppercase text-[11px]"
              />
            </div>

            {user && availablePoints > 0 && (
              <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs cursor-pointer">
                <span className="flex items-center gap-1.5 text-emerald-200 font-semibold">
                  <input
                    type="checkbox"
                    checked={redeemWallet}
                    onChange={(e) => setRedeemWallet(e.target.checked)}
                  />
                  <Wallet className="w-3.5 h-3.5 text-emerald-400" />
                  {t(`Usar Monedero (${availablePoints} pts = ${formatUsd(maxWalletDiscount)})`, `Redeem Wallet (${availablePoints} pts = ${formatUsd(maxWalletDiscount)})`)}
                </span>
                <Link to="/account" className="text-[10px] text-amber-300 underline shrink-0">
                  {t('Mi Cuenta', 'My Wallet')}
                </Link>
              </label>
            )}

            <div className="pt-2 border-t border-slate-800 text-xs space-y-1">
              <div className="flex justify-between text-slate-400">
                <span>Subtotal</span>
                <span>{formatUsd(subtotal)}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>{t('Envío', 'Delivery Fee')}</span>
                <span>{deliveryFee === 0 ? 'FREE' : formatUsd(deliveryFee)}</span>
              </div>
              {couponDiscount > 0 && (
                <div className="flex justify-between text-[#c81010] font-semibold">
                  <span>{t('Cupón Digital', 'Digital Coupon')} ({couponCode})</span>
                  <span>-{formatUsd(couponDiscount)}</span>
                </div>
              )}
              {appliedWalletDiscount > 0 && (
                <div className="flex justify-between text-amber-300 font-semibold">
                  <span>{t('Monedero de Puntos', 'Points Wallet Credit')}</span>
                  <span>-{formatUsd(appliedWalletDiscount)}</span>
                </div>
              )}
              <div className="flex justify-between font-black text-base text-white pt-1">
                <span>Est. Total</span>
                <span className="text-emerald-400">{formatUsd(estTotal)}</span>
              </div>
            </div>

            {/* Digital Wallet Payment Selector (Apple Pay / Google Pay / PayPal / Card) */}
            <div className="space-y-1.5 pt-2 border-t border-slate-800">
              <div className="text-[11px] font-bold text-slate-300">
                {t('Método de Pago Digital', 'Digital Payment Method')}
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-xs">
                {(
                  [
                    { id: 'APPLE_PAY', label: 'Apple Pay', activeCls: 'bg-black border-white text-white' },
                    { id: 'GOOGLE_PAY', label: 'G Pay', activeCls: 'bg-emerald-950 border-emerald-400 text-emerald-200' },
                    { id: 'PAYPAL', label: 'PayPal', activeCls: 'bg-[#003087] border-sky-400 text-white' },
                    { id: 'CARD_ONLINE', label: '💳 Card', activeCls: 'bg-indigo-700 border-indigo-400 text-white' },
                  ] as const
                ).map((pm) => (
                  <button
                    type="button"
                    key={pm.id}
                    onClick={() => setPaymentMethod(pm.id)}
                    className={`py-2 rounded-xl border font-black cursor-pointer transition-all ${
                      paymentMethod === pm.id
                        ? pm.activeCls
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {pm.label}
                  </button>
                ))}
              </div>

              {/* Online 0% APR MSI Installments */}
              <div className="grid grid-cols-4 gap-1 pt-1 text-[10px]">
                {[
                  { m: 1, min: 0, lbl: '1x' },
                  { m: 3, min: 50, lbl: '3 MSI' },
                  { m: 6, min: 100, lbl: '6 MSI' },
                  { m: 12, min: 200, lbl: '12 MSI' },
                ].map((opt) => {
                  const ok = estTotal >= opt.min;
                  return (
                    <button
                      type="button"
                      key={opt.m}
                      disabled={!ok}
                      onClick={() => setInstallmentMonths(opt.m)}
                      className={`py-1 rounded-lg border font-bold cursor-pointer disabled:opacity-30 ${
                        installmentMonths === opt.m
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                          : 'bg-slate-950 border-slate-800 text-slate-400'
                      }`}
                    >
                      {opt.lbl}
                      {opt.m > 1 && ok ? ` (${formatUsd(estTotal / opt.m)}/m)` : ''}
                    </button>
                  );
                })}
              </div>
            </div>

            {checkoutError && (
              <div className="rounded-xl bg-rose-500/15 border border-rose-500/50 px-3 py-2 text-xs text-rose-200 font-semibold">
                ⚠️ {checkoutError}
              </div>
            )}

            <button
              disabled={cart.length === 0}
              className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-black text-xs cursor-pointer"
            >
              {paymentMethod === 'APPLE_PAY'
                ? `${t('Pagar con Apple Pay', 'Pay with Apple Pay')} (${formatUsd(estTotal)})`
                : paymentMethod === 'GOOGLE_PAY'
                  ? `G ${t('Pagar con Google Pay', 'Pay with Google Pay')} (${formatUsd(estTotal)})`
                  : paymentMethod === 'PAYPAL'
                    ? `${t('Pagar con PayPal', 'Pay with PayPal')} (${formatUsd(estTotal)})`
                    : `${t('Confirmar Pedido Online', 'Place Online Order')} (${formatUsd(estTotal)})`}
            </button>
          </form>

          {/* Live Order Tracking Card */}
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
            <h2 className="font-bold text-white text-sm flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-sky-400" /> {t('Rastreo de Pedidos en Vivo', 'Live Order Tracker')}
            </h2>
            <div className="space-y-2.5 max-h-80 overflow-y-auto">
              {orders.slice(0, 6).map((o) => (
                <div key={o.id} className="rounded-xl bg-slate-950 border border-slate-800 p-3 text-xs space-y-1.5">
                  <div className="flex justify-between items-center">
                    <span className="font-mono font-bold text-white">{o.orderNumber}</span>
                    <span className="px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 text-[10px] font-bold">
                      {o.status}
                    </span>
                  </div>
                  <div className="text-slate-400">
                    {o.customerName} • {o.fulfillmentType} • PIN: <strong className="font-mono text-amber-300">{o.deliveryPin}</strong>
                  </div>
                  {o.fulfillmentType === 'CURBSIDE_PICKUP' && o.status === 'READY_FOR_PICKUP' && (
                    <div className="flex gap-1.5 pt-1">
                      <input
                        value={parkingSpot}
                        onChange={(e) => setParkingSpot(e.target.value)}
                        className="w-24 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-white"
                      />
                      <button
                        onClick={() => handleCurbsideArrive(o.id)}
                        className="flex-1 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[11px] cursor-pointer"
                      >
                        🚗 {t('¡Ya llegué al cajón!', "I'm Here! Check-In")}
                      </button>
                    </div>
                  )}
                  {o.status === 'OUT_FOR_DELIVERY' && o.driverLat && (
                    <div className="text-[11px] text-emerald-300 font-mono">
                      🚚 Driver {o.driver?.name}: {o.driverLat.toFixed(4)}, {o.driverLng?.toFixed(4)}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
