import { useEffect, useState } from 'react';
import {
  Users,
  Search,
  Award,
  Wallet,
  ShoppingBag,
  Download,
  RotateCcw,
  Eye,
  Power,
  X,
  Mail,
  Phone,
  Clock,
} from 'lucide-react';
import { formatUsd } from '@supermercado/shared';
import { apiGet, apiPatch } from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import { GoogleLogo, AppleLogo } from '../SocialCustomerAuth';

function exportCustomersCsv(rows: any[]) {
  const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const headers = [
    'Name',
    'Email',
    'Phone',
    'Tier',
    'Points',
    'WalletUSD',
    'Orders',
    'TotalSpentUSD',
    'GoogleEmail',
    'AppleEmail',
    'Status',
    'JoinedAt',
  ];
  const csv = [
    headers.map(esc).join(','),
    ...rows.map((c) =>
      [
        c.name,
        c.email,
        c.phone || '',
        c.loyaltyTier,
        c.loyaltyPoints,
        c.walletUsd,
        c.ordersCount,
        c.totalSpentUsd,
        c.googleEmail || '',
        c.appleEmail || '',
        c.active ? 'ACTIVE' : 'INACTIVE',
        new Date(c.createdAt).toLocaleDateString(),
      ]
        .map(esc)
        .join(','),
    ),
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'freshmarket-customers.csv';
  a.click();
  URL.revokeObjectURL(url);
}

export function CustomersDirectoryPanel({
  readOnly,
  onNotify,
}: {
  readOnly?: boolean;
  onNotify?: (msg: string) => void;
}) {
  const { t } = useI18n();
  const [data, setData] = useState<any>(null);
  const [search, setSearch] = useState('');
  const [tier, setTier] = useState('ALL');
  const [authMethod, setAuthMethod] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [activity, setActivity] = useState('ALL');
  const [sort, setSort] = useState('SPEND_DESC');
  const [selected, setSelected] = useState<any>(null);

  const load = async () => {
    const qs = new URLSearchParams({
      search,
      tier,
      authMethod,
      status,
      activity,
      sort,
    });
    const res = await apiGet(`/customers?${qs.toString()}`);
    setData(res);
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      load().catch(console.error);
    }, 150);
    return () => clearTimeout(timer);
  }, [search, tier, authMethod, status, activity, sort]);

  const handleToggleActive = async (c: any) => {
    if (readOnly) return;
    await apiPatch(`/users/${c.id}`, { active: !c.active });
    onNotify?.(`${c.active ? '🔒' : '🔓'} ${c.name} ${c.active ? t('desactivado', 'deactivated') : t('activado', 'activated')}`);
    load();
  };

  const resetFilters = () => {
    setSearch('');
    setTier('ALL');
    setAuthMethod('ALL');
    setStatus('ALL');
    setActivity('ALL');
    setSort('SPEND_DESC');
  };

  if (!data) {
    return (
      <div className="p-8 text-center text-slate-400 text-sm">
        {t('Cargando directorio de clientes...', 'Loading customers directory...')}
      </div>
    );
  }

  const { summary, customers } = data;
  const hasFilters =
    Boolean(search) || tier !== 'ALL' || authMethod !== 'ALL' || status !== 'ALL' || activity !== 'ALL';

  const tierStyle = (tr: string) => {
    if (tr === 'GOLD') return 'bg-amber-500/20 border-amber-500/40 text-amber-400';
    if (tr === 'SILVER') return 'bg-sky-500/20 border-sky-500/40 text-sky-400';
    return 'bg-orange-500/15 border-orange-500/35 text-orange-400';
  };

  return (
    <div className="space-y-5">
      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="text-[11px] font-bold uppercase text-slate-400">{t('Clientes Registrados', 'Registered Customers')}</div>
          <div className="text-2xl font-black text-white mt-1">{summary.totalCustomers}</div>
          <div className="text-[11px] text-emerald-400 mt-0.5">
            {summary.activeCount} {t('activos', 'active')}
          </div>
        </div>
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="text-[11px] font-bold uppercase text-slate-400">{t('Niveles de Lealtad', 'Loyalty Tiers')}</div>
          <div className="text-lg font-black text-amber-400 mt-1">
            🥇 {summary.goldCount} • 🥈 {summary.silverCount} • 🥉 {summary.bronzeCount}
          </div>
          <div className="text-[11px] text-slate-500">GOLD / SILVER / BRONZE</div>
        </div>
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="text-[11px] font-bold uppercase text-slate-400">{t('Google / Apple Ligados', 'Linked Google / Apple')}</div>
          <div className="text-2xl font-black text-indigo-400 mt-1">
            {summary.linkedGoogleCount} / {summary.linkedAppleCount}
          </div>
          <div className="text-[11px] text-slate-500">Google ID / Apple ID</div>
        </div>
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="text-[11px] font-bold uppercase text-slate-400">{t('Compras / Monederos', 'Spend / Wallet Balance')}</div>
          <div className="text-2xl font-black text-emerald-400 mt-1">{formatUsd(summary.totalCustomerSpendUsd)}</div>
          <div className="text-[11px] text-amber-400 mt-0.5">
            {t('Puntos en monedero:', 'Points liability:')} {formatUsd(summary.totalWalletLiabilityUsd)}
          </div>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-black text-white flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-400" />
            {t('Directorio y Filtros de Clientes', 'Customer Directory & Filters')}
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 text-[11px] font-black">
              {customers.length} / {summary.totalCustomers}
            </span>
          </h2>
          <div className="flex flex-wrap gap-2">
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> {t('Limpiar filtros', 'Reset')}
              </button>
            )}
            <button
              type="button"
              onClick={() => exportCustomersCsv(customers)}
              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> {t('Exportar CSV', 'Export CSV')}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs">
          <div className="sm:col-span-2 relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('Buscar nombre, correo, teléfono, Gmail/iCloud...', 'Search name, email, phone, Google/Apple...')}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 pl-8 pr-3 py-2 text-xs text-white"
            />
          </div>

          <select
            value={tier}
            onChange={(e) => setTier(e.target.value)}
            className="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white font-semibold"
          >
            <option value="ALL">{t('Nivel: Todos', 'Tier: All')}</option>
            <option value="GOLD">🥇 GOLD</option>
            <option value="SILVER">🥈 SILVER</option>
            <option value="BRONZE">🥉 BRONZE</option>
          </select>

          <select
            value={authMethod}
            onChange={(e) => setAuthMethod(e.target.value)}
            className="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white font-semibold"
          >
            <option value="ALL">{t('Cuenta: Todas', 'Auth: All')}</option>
            <option value="GOOGLE">{t('Con Google vinculado', 'Linked Google')}</option>
            <option value="APPLE">{t('Con Apple vinculado', 'Linked Apple')}</option>
            <option value="EMAIL_ONLY">{t('Solo Email/Password', 'Email Only')}</option>
          </select>

          <select
            value={activity}
            onChange={(e) => setActivity(e.target.value)}
            className="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white font-semibold"
          >
            <option value="ALL">{t('Actividad: Todas', 'Activity: All')}</option>
            <option value="WITH_ORDERS">{t('Con compras', 'Has Orders')}</option>
            <option value="NO_ORDERS">{t('Sin compras aún', 'No Orders Yet')}</option>
          </select>

          <div className="grid grid-cols-2 gap-1.5">
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="rounded-xl bg-slate-950 border border-slate-700 px-2 py-2 text-xs text-white font-semibold"
            >
              <option value="ALL">{t('Estado', 'Status')}</option>
              <option value="ACTIVE">{t('Activos', 'Active')}</option>
              <option value="INACTIVE">{t('Inactivos', 'Inactive')}</option>
            </select>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="rounded-xl bg-slate-950 border border-slate-700 px-2 py-2 text-xs text-white font-semibold"
            >
              <option value="SPEND_DESC">{t('Mayor $', 'Top $')}</option>
              <option value="POINTS_DESC">{t('Más pts', 'Top pts')}</option>
              <option value="RECENT_DESC">{t('Nuevos', 'Newest')}</option>
              <option value="NAME_ASC">A–Z</option>
            </select>
          </div>
        </div>
      </div>

      {/* Customer Cards List */}
      {customers.length === 0 ? (
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-10 text-center text-xs text-slate-400">
          {t('No se encontraron clientes con los filtros seleccionados.', 'No customers match the selected filters.')}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {customers.map((c: any) => (
            <div
              key={c.id}
              className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 text-xs ${
                c.active ? 'bg-slate-900 border-slate-800' : 'bg-slate-950/60 border-rose-500/35 opacity-70'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-black text-white text-sm truncate">{c.name}</div>
                    <div className="text-[11px] text-slate-400 truncate flex items-center gap-1">
                      <Mail className="w-3 h-3 shrink-0" /> {c.email}
                    </div>
                    {c.phone && (
                      <div className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                        <Phone className="w-3 h-3 shrink-0" /> {c.phone}
                      </div>
                    )}
                  </div>
                  <span className={`px-2 py-0.5 rounded-lg border text-[10px] font-black shrink-0 ${tierStyle(c.loyaltyTier)}`}>
                    {c.loyaltyTier}
                  </span>
                </div>

                {/* Linked Providers Badges */}
                <div className="flex flex-wrap gap-1.5">
                  {c.googleId && (
                    <span className="px-2 py-0.5 rounded-lg bg-slate-950 border border-slate-700 text-[10px] font-bold text-slate-200 flex items-center gap-1">
                      <GoogleLogo className="w-3 h-3" /> Google
                    </span>
                  )}
                  {c.appleId && (
                    <span className="px-2 py-0.5 rounded-lg bg-slate-950 border border-slate-700 text-[10px] font-bold text-slate-200 flex items-center gap-1">
                      <AppleLogo className="w-3 h-3" /> Apple
                    </span>
                  )}
                  {!c.googleId && !c.appleId && (
                    <span className="px-2 py-0.5 rounded-lg bg-slate-950 border border-slate-800 text-[10px] text-slate-400">
                      Email
                    </span>
                  )}
                  {!c.active && (
                    <span className="px-2 py-0.5 rounded-lg bg-rose-500/20 text-rose-400 text-[10px] font-black">
                      {t('INACTIVO', 'INACTIVE')}
                    </span>
                  )}
                </div>

                {/* Stats Row */}
                <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-950/75 border border-slate-800 p-2.5 text-center">
                  <div>
                    <div className="text-[10px] text-slate-400">{t('Monedero', 'Wallet')}</div>
                    <div className="font-black text-emerald-400">{formatUsd(c.walletUsd)}</div>
                    <div className="text-[9px] text-slate-500">{c.loyaltyPoints} pts</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">{t('Compras', 'Orders')}</div>
                    <div className="font-black text-white">{c.ordersCount}</div>
                    <div className="text-[9px] text-slate-500">
                      {c.onlineOrdersCount} web / {c.inStoreCount} pos
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">{t('Total Gastado', 'Spent')}</div>
                    <div className="font-black text-amber-400">{formatUsd(c.totalSpentUsd)}</div>
                    <div className="text-[9px] text-slate-500">
                      {c.lastOrderAt ? new Date(c.lastOrderAt).toLocaleDateString() : '—'}
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setSelected(c)}
                  className="px-3 py-1.5 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/35 text-indigo-400 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" /> {t('Ver Historial', 'View Profile')}
                </button>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => handleToggleActive(c)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                  >
                    <Power className="w-3 h-3" /> {c.active ? t('Pausar', 'Pause') : t('Activar', 'Activate')}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Customer Detail Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3 sticky top-0 bg-slate-900">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-black text-white">{selected.name}</h3>
                  <span className={`px-2 py-0.5 rounded-md border text-[10px] font-black ${tierStyle(selected.loyaltyTier)}`}>
                    {selected.loyaltyTier}
                  </span>
                </div>
                <div className="text-xs text-slate-400">
                  {selected.email} {selected.phone ? `• ${selected.phone}` : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl bg-slate-950 border border-slate-800 p-3">
                  <div className="text-[10px] text-slate-400 flex items-center gap-1">
                    <Wallet className="w-3.5 h-3.5 text-emerald-400" /> {t('Monedero', 'Wallet')}
                  </div>
                  <div className="text-lg font-black text-emerald-400 mt-0.5">{formatUsd(selected.walletUsd)}</div>
                  <div className="text-[10px] text-slate-500">{selected.loyaltyPoints} pts</div>
                </div>
                <div className="rounded-xl bg-slate-950 border border-slate-800 p-3">
                  <div className="text-[10px] text-slate-400 flex items-center gap-1">
                    <ShoppingBag className="w-3.5 h-3.5 text-sky-400" /> {t('Pedidos', 'Orders')}
                  </div>
                  <div className="text-lg font-black text-white mt-0.5">{selected.ordersCount}</div>
                  <div className="text-[10px] text-slate-500">Avg {formatUsd(selected.avgOrderUsd)}</div>
                </div>
                <div className="rounded-xl bg-slate-950 border border-slate-800 p-3">
                  <div className="text-[10px] text-slate-400 flex items-center gap-1">
                    <Award className="w-3.5 h-3.5 text-amber-400" /> {t('Gasto Total', 'Total LTV')}
                  </div>
                  <div className="text-lg font-black text-amber-400 mt-0.5">{formatUsd(selected.totalSpentUsd)}</div>
                  <div className="text-[10px] text-slate-500">
                    {t('Alta:', 'Joined:')} {new Date(selected.createdAt).toLocaleDateString()}
                  </div>
                </div>
              </div>

              {(selected.googleEmail || selected.appleEmail) && (
                <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 flex flex-wrap gap-3">
                  {selected.googleEmail && (
                    <span className="flex items-center gap-1.5 text-slate-200 font-semibold">
                      <GoogleLogo className="w-4 h-4" /> {selected.googleEmail}
                    </span>
                  )}
                  {selected.appleEmail && (
                    <span className="flex items-center gap-1.5 text-slate-200 font-semibold">
                      <AppleLogo className="w-4 h-4" /> {selected.appleEmail}
                    </span>
                  )}
                </div>
              )}

              <div className="space-y-2">
                <div className="font-black text-white uppercase tracking-wider text-[11px]">
                  {t('Últimos Pedidos Online', 'Recent Online Orders')} ({selected.recentOrders.length})
                </div>
                {selected.recentOrders.length === 0 ? (
                  <div className="text-slate-400 italic">{t('Sin pedidos online todavía.', 'No online orders yet.')}</div>
                ) : (
                  <div className="space-y-1.5">
                    {selected.recentOrders.map((o: any) => (
                      <div key={o.id} className="rounded-xl bg-slate-950 border border-slate-800 p-2.5 flex items-center justify-between gap-2">
                        <div>
                          <span className="font-mono font-black text-white mr-2">{o.orderNumber}</span>
                          <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-400 text-[10px] font-bold">{o.status}</span>
                        </div>
                        <div className="text-right">
                          <span className="font-black text-emerald-400">{formatUsd(o.total)}</span>
                          <span className="text-slate-500 ml-2">{new Date(o.createdAt).toLocaleDateString()}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="font-black text-white uppercase tracking-wider text-[11px] flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-amber-400" />
                  {t('Movimientos de Puntos', 'Loyalty Transactions')} ({selected.recentTransactions.length})
                </div>
                <div className="space-y-1.5">
                  {selected.recentTransactions.map((tx: any) => (
                    <div key={tx.id} className="rounded-xl bg-slate-950 border border-slate-800 p-2.5 flex items-center justify-between gap-2">
                      <span className="text-slate-300">{tx.description}</span>
                      <span className={`font-black shrink-0 ${tx.points >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {tx.points >= 0 ? '+' : ''}
                        {tx.points} pts
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
