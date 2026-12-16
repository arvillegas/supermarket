import { useEffect, useState } from 'react';
import {
  ClipboardList,
  Truck,
  CheckCircle2,
  Navigation,
  MapPin,
  Car,
  RefreshCw,
} from 'lucide-react';
import { formatUsd } from '@supermercado/shared';
import { apiGet, apiPatch, apiPost, getSocket } from '../lib/api';
import { useI18n } from '../lib/i18n';

export function OpsPage() {
  const { t } = useI18n();
  const [tab, setTab] = useState<'picker' | 'driver'>('picker');
  const [orders, setOrders] = useState<any[]>([]);
  const [pinInputs, setPinInputs] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);

  const loadOrders = async () => {
    const data = await apiGet('/orders');
    setOrders(data);
  };

  useEffect(() => {
    loadOrders().catch(console.error);
    const socket = getSocket();
    const reload = () => loadOrders().catch(console.error);
    socket.on('order:created', reload);
    socket.on('order:updated', reload);
    socket.on('driver:location', reload);
    return () => {
      socket.off('order:created', reload);
      socket.off('order:updated', reload);
      socket.off('driver:location', reload);
    };
  }, []);

  const flash = (s: string) => {
    setMsg(s);
    setTimeout(() => setMsg(null), 4000);
  };

  const handleClaimPick = async (orderId: string) => {
    await apiPost(`/orders/${orderId}/claim-pick`, {});
    flash('🛒 Order claimed — follow aisle-sorted pick path!');
    loadOrders();
  };

  const handleUpdateItem = async (
    orderId: string,
    itemId: string,
    status: 'PICKED' | 'SUBSTITUTED' | 'OUT_OF_STOCK',
    requestedQty: number,
  ) => {
    await apiPatch(`/orders/${orderId}/items/${itemId}`, {
      status,
      pickedQty: status === 'OUT_OF_STOCK' ? 0 : requestedQty,
      substitutedWith: status === 'SUBSTITUTED' ? 'Organic Store Brand Equivalent' : undefined,
    });
    loadOrders();
  };

  const handleDispatch = async (orderId: string) => {
    await apiPost(`/orders/${orderId}/dispatch`, {});
    flash('🚚 Driver dispatched with cold-chain bags!');
    loadOrders();
  };

  const handleMoveDriver = async (orderId: string) => {
    await apiPost(`/orders/${orderId}/driver-location`, { stepTowardCustomer: true });
    loadOrders();
  };

  const handleDeliver = async (order: any) => {
    try {
      const pin = pinInputs[order.id] ?? order.deliveryPin;
      await apiPost(`/orders/${order.id}/deliver`, {
        pin,
        deliveryPhotoNote: 'Photo captured at front door — verified with 4-digit customer PIN',
      });
      flash(`✅ ${order.orderNumber} marked DELIVERED!`);
      loadOrders();
    } catch (err: any) {
      flash(`❌ ${err.message}`);
    }
  };

  const pickingQueue = orders.filter((o) => ['NEW', 'PICKING'].includes(o.status));
  const deliveryQueue = orders.filter((o) =>
    ['READY_FOR_PICKUP', 'CUSTOMER_ARRIVED', 'OUT_FOR_DELIVERY', 'DELIVERED'].includes(o.status),
  );

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-gradient-to-r from-sky-950/60 via-slate-900 to-slate-900 border border-sky-500/30 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-black text-white">
            {t('Operación Omnicanal: Pickers en Tienda y Control de Repartidores', 'Omnichannel Ops: In-Store Pickers & Delivery Drivers')}
          </h1>
          <p className="text-xs text-slate-300 mt-0.5">
            {t('Surtido ordenado por pasillo • Alertas Curbside • Tracking GPS en vivo • Entrega con PIN', 'Aisle-sorted pick paths • Curbside arrival alerts • Live GPS tracking • PIN proof of delivery')}
          </p>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => setTab('picker')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              tab === 'picker' ? 'bg-sky-500 text-slate-950' : 'bg-slate-950 text-slate-300 border border-slate-700'
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            {t('App Pickers (Surtidores)', 'In-Store Pickers')} ({pickingQueue.length})
          </button>
          <button
            onClick={() => setTab('driver')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              tab === 'driver' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-950 text-slate-300 border border-slate-700'
            }`}
          >
            <Truck className="w-4 h-4" />
            {t('Repartidores & Curbside', 'Drivers & Curbside')} ({deliveryQueue.length})
          </button>
        </div>
      </div>

      {msg && (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/40 px-4 py-2.5 text-xs font-semibold text-emerald-200">
          {msg}
        </div>
      )}

      {/* PICKER TAB */}
      {tab === 'picker' && (
        <div className="space-y-4">
          {pickingQueue.length === 0 ? (
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-10 text-center text-xs text-slate-400">
              {t('No hay pedidos pendientes de surtir. Crea uno nuevo en Tienda Online (/shop).', 'No pending orders to pick. Place a new order in Online Shop (/shop).')}
            </div>
          ) : (
            pickingQueue.map((order) => (
              <div key={order.id} className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-black text-white text-base">{order.orderNumber}</span>
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                        {order.status}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 text-[10px] font-bold">
                        {order.fulfillmentType}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400 mt-1">
                      {order.customerName} • Sub pref: <strong className="text-slate-200">{order.substitutionPref}</strong> • Total {formatUsd(order.total)}
                    </div>
                  </div>
                  {order.status === 'NEW' && (
                    <button
                      onClick={() => handleClaimPick(order.id)}
                      className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs cursor-pointer"
                    >
                      {t('Tomar Pedido e Iniciar Surtido', 'Claim & Start Aisle Pick')}
                    </button>
                  )}
                </div>

                {/* Aisle-Sorted Pick List */}
                <div className="divide-y divide-slate-800 border-t border-slate-800 pt-2">
                  {order.items.map((item: any) => (
                    <div key={item.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-3">
                        <span className="px-2 py-1 rounded-lg bg-slate-950 border border-slate-700 font-mono text-[11px] text-sky-300 font-bold">
                          📍 {item.aisle}
                        </span>
                        <div>
                          <div className="font-bold text-white">
                            {item.product?.imageEmoji} {item.productName} × {item.requestedQty}
                          </div>
                          {item.substitutedWith && (
                            <div className="text-[11px] text-amber-300">⇄ Sub: {item.substitutedWith}</div>
                          )}
                        </div>
                      </div>

                      {item.status === 'PENDING' ? (
                        <div className="flex gap-1.5">
                          <button
                            onClick={() => handleUpdateItem(order.id, item.id, 'PICKED', item.requestedQty)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] cursor-pointer"
                          >
                            ✓ {t('Surtido', 'Picked')}
                          </button>
                          <button
                            onClick={() => handleUpdateItem(order.id, item.id, 'SUBSTITUTED', item.requestedQty)}
                            className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold text-[11px] cursor-pointer"
                          >
                            ⇄ {t('Sustituir', 'Substitute')}
                          </button>
                        </div>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                          ✓ {item.status}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* DRIVER & CURBSIDE TAB */}
      {tab === 'driver' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {deliveryQueue.map((order) => {
            const isArrived = order.status === 'CUSTOMER_ARRIVED';
            const isOut = order.status === 'OUT_FOR_DELIVERY';
            const isDelivered = order.status === 'DELIVERED';

            // Calculate visual progress percentage on our Austin TX mini-map
            const startLat = 30.2615;
            const startLng = -97.7555;
            const targetLat = order.deliveryLat || 30.2489;
            const targetLng = order.deliveryLng || -97.7686;
            const curLat = order.driverLat || startLat;
            const curLng = order.driverLng || startLng;
            const totalDist = Math.hypot(targetLat - startLat, targetLng - startLng) || 0.01;
            const remDist = Math.hypot(targetLat - curLat, targetLng - curLng);
            const pct = isDelivered ? 100 : Math.min(95, Math.max(8, Math.round((1 - remDist / totalDist) * 100)));

            return (
              <div
                key={order.id}
                className={`rounded-2xl p-5 border space-y-4 ${
                  isArrived
                    ? 'bg-amber-950/40 border-amber-500 animate-pulse'
                    : isDelivered
                      ? 'bg-slate-900/60 border-emerald-500/30'
                      : 'bg-slate-900 border-slate-800'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-black text-white text-base">{order.orderNumber}</span>
                      <span className="px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 text-[10px] font-bold">
                        {order.status}
                      </span>
                    </div>
                    <div className="text-xs text-slate-300 mt-1">
                      <strong>{order.customerName}</strong> • {order.customerPhone}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1">
                      {order.fulfillmentType === 'CURBSIDE_PICKUP' ? (
                        <>
                          <Car className="w-3.5 h-3.5 text-amber-400" /> Curbside Pickup —{' '}
                          <strong className="text-amber-300">{order.parkingSpot || order.pickupSlot}</strong>
                        </>
                      ) : (
                        <>
                          <MapPin className="w-3.5 h-3.5 text-pink-400" /> {order.deliveryAddress}
                        </>
                      )}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-black text-emerald-400">{formatUsd(order.total)}</div>
                    <div className="text-[10px] text-slate-400 font-mono">PIN: {order.deliveryPin}</div>
                  </div>
                </div>

                {/* Live Visual GPS Route Map for Delivery Orders */}
                {order.fulfillmentType === 'DELIVERY' && (isOut || isDelivered) && (
                  <div className="rounded-xl bg-slate-950 border border-slate-800 p-4 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-sky-300 font-bold flex items-center gap-1">
                        <Navigation className="w-3.5 h-3.5" /> Austin Live GPS — {order.driver?.name || 'Liam Brooks'}
                      </span>
                      <span className="font-mono text-slate-400">
                        {curLat.toFixed(4)}, {curLng.toFixed(4)}
                      </span>
                    </div>
                    <div className="relative h-8 bg-slate-900 rounded-full border border-slate-800 flex items-center px-3">
                      <span className="text-xs z-10">🏪</span>
                      <div className="flex-1 mx-2 h-1.5 bg-slate-800 rounded-full relative overflow-hidden">
                        <div className="h-full bg-emerald-500 transition-all duration-500" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="text-xs z-10">🏠</span>
                      <span
                        className="absolute top-1/2 -translate-y-1/2 text-base transition-all duration-500"
                        style={{ left: `calc(${pct}% - 10px)` }}
                      >
                        🚚
                      </span>
                    </div>
                    {isOut && (
                      <button
                        onClick={() => handleMoveDriver(order.id)}
                        className="w-full py-1.5 rounded-lg bg-sky-600/30 hover:bg-sky-600/50 border border-sky-500/40 text-sky-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" /> {t('Simular Avance GPS del Repartidor', 'Simulate Driver GPS Ping (+40%)')}
                      </button>
                    )}
                  </div>
                )}

                {/* Action Footer */}
                {!isDelivered ? (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-800">
                    {order.fulfillmentType === 'DELIVERY' && order.status === 'READY_FOR_PICKUP' && (
                      <button
                        onClick={() => handleDispatch(order.id)}
                        className="flex-1 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs cursor-pointer"
                      >
                        🚚 {t('Asignar Repartidor y Salir a Ruta', 'Dispatch Driver Now')}
                      </button>
                    )}

                    {(isOut || order.fulfillmentType === 'CURBSIDE_PICKUP') && (
                      <>
                        {order.fulfillmentType === 'DELIVERY' && (
                          <input
                            value={pinInputs[order.id] ?? order.deliveryPin}
                            onChange={(e) => setPinInputs({ ...pinInputs, [order.id]: e.target.value })}
                            placeholder="4-digit PIN"
                            className="w-28 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono text-center"
                          />
                        )}
                        <button
                          onClick={() => handleDeliver(order)}
                          className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          {order.fulfillmentType === 'CURBSIDE_PICKUP'
                            ? t('Entregar en Cajón', 'Complete Curbside Handoff')
                            : t('Confirmar Entrega con PIN + Foto', 'Confirm Delivery (PIN + Photo)')}
                        </button>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="text-xs text-emerald-400 font-semibold flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> {order.deliveryPhotoNote || 'Delivered'}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
