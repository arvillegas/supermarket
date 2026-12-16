import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Package,
  AlertTriangle,
  Truck,
  Map as MapIcon,
  Wrench,
  FileText,
  Thermometer,
  Sparkles,
  ArrowUpRight,
  CheckCircle2,
  ClipboardCheck,
  Plus,
  BarChart3,
  AlertOctagon,
  Users,
  Edit2,
  Trash2,
  CalendarRange,
  Eye,
  CalendarX2,
  Ticket,
  Tag,
  Gift,
  Clock,
  CreditCard,
  Wallet,
  ChefHat,
  ClipboardList,
  Brain,
  Search,
  Contact,
} from 'lucide-react';
import { formatUsd } from '@supermercado/shared';
import { apiDelete, apiGet, apiPatch, apiPost } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { useAuth } from '../lib/auth';
import { SalesReportsPanel } from '../components/erp/SalesReportsPanel';
import { SeasonalBuyingPanel } from '../components/erp/SeasonalBuyingPanel';
import { ExpiryControlPanel } from '../components/erp/ExpiryControlPanel';
import { StockAlertsPanel } from '../components/erp/StockAlertsPanel';
import { UsersCatalogPanel } from '../components/erp/UsersCatalogPanel';
import { ProductFormModal } from '../components/erp/ProductFormModal';
import { OffersCouponsPanel } from '../components/erp/OffersCouponsPanel';
import { ShelfTagsPanel } from '../components/erp/ShelfTagsPanel';
import { GiftCardsPanel } from '../components/erp/GiftCardsPanel';
import { PayrollTimeClockPanel } from '../components/erp/PayrollTimeClockPanel';
import { DirectOrderModal } from '../components/erp/DirectOrderModal';
import { SupplierPaymentsPanel } from '../components/erp/SupplierPaymentsPanel';
import { StoreExpensesPanel } from '../components/erp/StoreExpensesPanel';
import { ProductionPanel } from '../components/erp/ProductionPanel';
import { CycleCountPanel } from '../components/erp/CycleCountPanel';
import { BiIntelligencePanel } from '../components/erp/BiIntelligencePanel';
import { CustomersDirectoryPanel } from '../components/erp/CustomersDirectoryPanel';

type Tab =
  | 'reports'
  | 'bi'
  | 'seasonal'
  | 'offers'
  | 'tags'
  | 'expiry'
  | 'alerts'
  | 'inventory'
  | 'production'
  | 'cycle'
  | 'suppliers'
  | 'ap'
  | 'expenses'
  | 'giftcards'
  | 'payroll'
  | 'customers'
  | 'users'
  | 'shrinkage'
  | 'stands'
  | 'assets'
  | 'tickets';

const ROLE_TABS: Record<string, Tab[]> = {
  ADMIN: ['reports', 'bi', 'seasonal', 'offers', 'tags', 'expiry', 'alerts', 'inventory', 'production', 'cycle', 'suppliers', 'ap', 'expenses', 'giftcards', 'payroll', 'customers', 'users', 'shrinkage', 'stands', 'assets', 'tickets'],
  MANAGER: ['reports', 'bi', 'seasonal', 'offers', 'tags', 'expiry', 'alerts', 'inventory', 'production', 'cycle', 'suppliers', 'ap', 'expenses', 'giftcards', 'payroll', 'customers', 'users', 'shrinkage', 'stands', 'assets', 'tickets'],
  WAREHOUSE: ['expiry', 'alerts', 'tags', 'inventory', 'production', 'cycle', 'shrinkage', 'stands', 'assets'],
  RECEIVER: ['suppliers', 'expiry', 'inventory', 'cycle', 'alerts'],
  AUDITOR: ['reports', 'bi', 'seasonal', 'production', 'cycle', 'ap', 'expenses', 'payroll', 'customers', 'expiry', 'offers', 'giftcards', 'tickets', 'shrinkage'],
};

export function AdminErpPage() {
  const { lang, t } = useI18n();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const isAuditor = user?.role === 'AUDITOR';
  const allowedTabs = ROLE_TABS[user?.role || 'ADMIN'] || ROLE_TABS.ADMIN;
  const queryTab = searchParams.get('tab') as Tab | null;
  const initialTab = queryTab && allowedTabs.includes(queryTab) ? queryTab : allowedTabs[0];
  const [tab, setTab] = useState<Tab>(initialTab);
  const [navSearch, setNavSearch] = useState('');
  const [bootstrap, setBootstrap] = useState<any>(null);
  const [stockAlertCount, setStockAlertCount] = useState(0);
  const [expiredUrgentCount, setExpiredUrgentCount] = useState(0);
  const [pendingTagsCount, setPendingTagsCount] = useState(0);
  const [overdueApCount, setOverdueApCount] = useState(0);
  const [directOrderOpen, setDirectOrderOpen] = useState(false);
  const [dockDestination, setDockDestination] = useState<'BACKROOM' | 'FLOOR' | 'SPLIT_50_50'>('BACKROOM');
  const [productModal, setProductModal] = useState<{ open: boolean; product?: any }>({ open: false });

  useEffect(() => {
    if (queryTab && allowedTabs.includes(queryTab) && queryTab !== tab) {
      setTab(queryTab);
    }
  }, [queryTab, user?.role]);

  useEffect(() => {
    if (!allowedTabs.includes(tab)) {
      setTab(allowedTabs[0]);
    }
  }, [user?.role]);

  const selectTab = (next: Tab) => {
    setTab(next);
    setSearchParams({ tab: next }, { replace: true });
  };
  const [lots, setLots] = useState<any[]>([]);
  const [shrinkage, setShrinkage] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [pos, setPos] = useState<any[]>([]);
  const [stands, setStands] = useState<any[]>([]);
  const [assets, setAssets] = useState<any[]>([]);
  const [sales, setSales] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [shifts, setShifts] = useState<any[]>([]);
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [banner, setBanner] = useState<string | null>(null);

  // Shrinkage form
  const [shrProductId, setShrProductId] = useState('');
  const [shrReason, setShrReason] = useState('EXPIRED');
  const [shrQty, setShrQty] = useState('2');
  const [shrNotes, setShrNotes] = useState('');

  // Blind Dock Receiving modal
  const [receivingPo, setReceivingPo] = useState<any>(null);
  const [blindCounts, setBlindCounts] = useState<Record<string, string>>({});

  // Stand edit
  const [selectedStand, setSelectedStand] = useState<any>(null);

  const loadAll = async () => {
    const [b, lt, sh, sup, orders, st, ast, sl, inv, shf, stAlerts, expCtrl, shelfTags, apBills] = await Promise.all([
      apiGet('/bootstrap'),
      apiGet('/inventory/lots'),
      apiGet('/shrinkage'),
      apiGet('/suppliers'),
      apiGet('/purchase-orders'),
      apiGet('/stands'),
      apiGet('/assets'),
      apiGet('/pos/sales'),
      apiGet('/invoices'),
      apiGet('/pos/shifts'),
      apiGet('/alerts/stock'),
      apiGet('/inventory/expiry-control'),
      apiGet('/shelf-tags'),
      apiGet('/supplier-bills'),
    ]);
    setBootstrap(b);
    setLots(lt);
    setShrinkage(sh);
    setSuppliers(sup);
    setPos(orders);
    setStands(st);
    setAssets(ast);
    setSales(sl);
    setInvoices(inv);
    setShifts(shf);
    setStockAlertCount(stAlerts.counts?.total || 0);
    setExpiredUrgentCount(expCtrl.summary?.urgentTotal || 0);
    setPendingTagsCount(shelfTags.pendingCount || 0);
    setOverdueApCount(apBills.summary?.overdueCount || 0);
    if (!shrProductId && b.products[0]) setShrProductId(b.products[0].id);
  };

  useEffect(() => {
    loadAll().catch(console.error);
  }, []);

  const flash = (msg: string) => {
    setBanner(msg);
    setTimeout(() => setBanner(null), 5000);
  };

  const handleApplyClearance = async (productId: string, name: string) => {
    await apiPost(`/products/${productId}/clearance`, { discountPct: 30 });
    flash(`🏷️ ${name}: -30% Clearance promo activated live across POS, SCO, Kiosks & Online!`);
    loadAll();
  };

  const handleRestockFloor = async (productId: string, name: string) => {
    await apiPost(`/products/${productId}/restock-floor`, { quantity: 10 });
    flash(`📦 Moved +10 units of "${name}" from Backroom to Sales Floor!`);
    loadAll();
  };

  const handleCreateShrinkage = async (e: React.FormEvent) => {
    e.preventDefault();
    const rec = await apiPost('/shrinkage', {
      productId: shrProductId,
      reason: shrReason,
      quantity: Number(shrQty),
      notes: shrNotes,
    });
    setShrNotes('');
    flash(`📉 Shrinkage logged: -${rec.quantity} ${rec.product.nameEn} (Cost impact: ${formatUsd(rec.costImpact)})`);
    loadAll();
  };

  const handleBlindReceive = async () => {
    if (!receivingPo) return;
    const counts = receivingPo.items.map((item: any) => ({
      itemId: item.id,
      receivedQty: Number(blindCounts[item.id] ?? item.orderedQty),
    }));
    const updated = await apiPost(`/purchase-orders/${receivingPo.id}/receive`, {
      counts,
      destination: dockDestination,
      notes: `Blind dock count verified -> stocked to ${dockDestination}`,
    });
    setReceivingPo(null);
    flash(
      `✅ ${updated.poNumber} received at dock -> Stock updated (${dockDestination}) & AP Bill ${updated.generatedBill?.billNumber || ''} created automatically!`,
    );
    loadAll();
  };

  const handleCreateQuickPo = async () => {
    if (!suppliers[0] || !bootstrap?.products?.length) return;
    const lowItems = bootstrap.products.slice(0, 3);
    const po = await apiPost('/purchase-orders', {
      supplierId: suppliers[0].id,
      items: lowItems.map((p: any) => ({ productId: p.id, orderedQty: 25, unitCost: p.cost })),
    });
    flash(`📝 New Purchase Order ${po.poNumber} sent to ${po.supplier.name} (${formatUsd(po.totalCost)})`);
    loadAll();
  };

  const handleTempSim = async (assetId: string, tempF: number) => {
    const updated = await apiPost(`/assets/${assetId}/temp`, { tempF });
    flash(`🌡️ Sensor reading updated: ${updated.nameEn} → ${tempF}°F (${updated.status})`);
    loadAll();
  };

  const handleLogMaintenance = async (assetId: string) => {
    await apiPost(`/assets/${assetId}/maintenance`, {
      type: 'PREVENTIVE',
      description: 'Technician inspection & calibration completed',
      cost: 175,
      technician: 'Austin Retail Facilities LLC',
    });
    flash('🔧 Maintenance logged & asset restored to OPERATIONAL.');
    loadAll();
  };

  const handleUpdateStand = async (standId: string, fillLevelPct: number) => {
    await apiPatch(`/stands/${standId}`, { fillLevelPct });
    setSelectedStand(null);
    flash('🗺️ Stand planogram updated.');
    loadAll();
  };

  if (!bootstrap) return <div className="p-8 text-center text-slate-400">Loading Admin ERP...</div>;

  const filteredProducts =
    deptFilter === 'ALL'
      ? bootstrap.products
      : bootstrap.products.filter((p: any) => p.departmentId === deptFilter);

  const allTabs: Array<{ id: Tab; group: string; icon: any; label: string; badge?: number }> = [
    { id: 'reports', group: 'analytics', icon: BarChart3, label: t('Reportes de Ventas', 'Sales Reports') },
    { id: 'bi', group: 'analytics', icon: Brain, label: t('Inteligencia BI (7)', 'BI Intelligence (7)') },
    { id: 'seasonal', group: 'analytics', icon: CalendarRange, label: t('Compras Temporada (1-3m)', 'Seasonal Buying (1-3m)') },

    { id: 'inventory', group: 'inventory', icon: Package, label: t('Productos y Stock', 'Products & Stock') },
    { id: 'alerts', group: 'inventory', icon: AlertOctagon, label: t('Alertas de Stock', 'Stock Alerts'), badge: stockAlertCount },
    { id: 'expiry', group: 'inventory', icon: CalendarX2, label: t('Caducados (FEFO)', 'Expired (FEFO)'), badge: expiredUrgentCount },
    { id: 'production', group: 'inventory', icon: ChefHat, label: t('Producción Interna', 'Internal Production') },
    { id: 'cycle', group: 'inventory', icon: ClipboardList, label: t('Inventario Cíclico', 'Cycle Counts') },
    { id: 'shrinkage', group: 'inventory', icon: AlertTriangle, label: t('Control de Mermas', 'Shrinkage Log') },

    { id: 'offers', group: 'marketing', icon: Ticket, label: t('Ofertas y Cupones', 'Offers & Coupons') },
    { id: 'tags', group: 'marketing', icon: Tag, label: t('Etiquetas de Anaquel', 'Shelf Tags'), badge: pendingTagsCount },
    { id: 'giftcards', group: 'marketing', icon: Gift, label: t('Gift Cards y Crédito', 'Gift Cards & Credit') },
    { id: 'stands', group: 'marketing', icon: MapIcon, label: t('Stands y Planograma', 'Stands & Planogram') },

    { id: 'suppliers', group: 'finance', icon: Truck, label: t('Proveedores y Pedidos', 'Suppliers & POs') },
    { id: 'ap', group: 'finance', icon: CreditCard, label: t('Pagos a Proveedores', 'Supplier AP'), badge: overdueApCount },
    { id: 'expenses', group: 'finance', icon: Wallet, label: t('Gastos del Súper', 'Store Expenses') },
    { id: 'tickets', group: 'finance', icon: FileText, label: t('Tickets y Facturas', 'Tickets & Invoices') },

    { id: 'payroll', group: 'team', icon: Clock, label: t('Nómina y Checador', 'Time Clock & Payroll') },
    { id: 'customers', group: 'team', icon: Contact, label: t('Lista de Clientes', 'Customers List') },
    { id: 'users', group: 'team', icon: Users, label: t('Usuarios y Roles', 'Users & RBAC') },
    { id: 'assets', group: 'team', icon: Wrench, label: t('Mobiliario e IoT °F', 'Assets & IoT °F') },
  ];

  const groupMeta: Array<{ id: string; label: string }> = [
    { id: 'analytics', label: t('📊 Analítica e Inteligencia', '📊 Analytics & BI') },
    { id: 'inventory', label: t('📦 Inventario y Operación', '📦 Inventory & Ops') },
    { id: 'marketing', label: t('🏷️ Marketing y Piso', '🏷️ Merchandising') },
    { id: 'finance', label: t('💰 Compras y Finanzas', '💰 Purchasing & Finance') },
    { id: 'team', label: t('👥 Equipo, Clientes y Activos', '👥 Team, Customers & Assets') },
  ];

  const tabs = allTabs.filter((tb) => allowedTabs.includes(tb.id));
  const filteredNavTabs = navSearch.trim()
    ? tabs.filter((tb) => tb.label.toLowerCase().includes(navSearch.toLowerCase()))
    : tabs;
  const activeTabInfo = tabs.find((tb) => tb.id === tab) || tabs[0];
  const activeGroupInfo = groupMeta.find((g) => g.id === activeTabInfo?.group);

  const totalShrinkageCost = shrinkage.reduce((a, r) => a + r.costImpact, 0);
  const totalStandRent = stands.reduce((a, s) => a + s.monthlyRentUsd, 0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-5 items-start">
      {/* LEFT SIDEBAR (Desktop) / COMPACT CATEGORY SELECTOR (Mobile) */}
      <aside className="lg:sticky lg:top-20 rounded-2xl bg-slate-900 border border-slate-800 p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
          <div>
            <div className="text-sm font-black text-white">{t('ERP Backoffice', 'Backoffice ERP')}</div>
            <div className="text-[11px] text-slate-400">FreshMarket USA • {user?.role || 'ADMIN'}</div>
          </div>
          <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-300 text-[10px] font-black">
            {tabs.length} {t('mód.', 'mods')}
          </span>
        </div>

        {/* Mobile / Tablet Friendly Select Dropdown */}
        <div className="lg:hidden space-y-2">
          <label className="text-[11px] font-bold text-slate-400 block">
            {t('Seleccionar módulo ERP:', 'Select ERP module:')}
          </label>
          <select
            value={tab}
            onChange={(e) => selectTab(e.target.value as Tab)}
            className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-xs font-bold text-white"
          >
            {groupMeta.map((grp) => {
              const items = tabs.filter((tb) => tb.group === grp.id);
              if (items.length === 0) return null;
              return (
                <optgroup key={grp.id} label={grp.label}>
                  {items.map((tb) => (
                    <option key={tb.id} value={tb.id}>
                      {tb.label} {tb.badge ? `(${tb.badge})` : ''}
                    </option>
                  ))}
                </optgroup>
              );
            })}
          </select>
        </div>

        {/* Desktop Search + Categorized Navigation Tree */}
        <div className="hidden lg:block space-y-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={navSearch}
              onChange={(e) => setNavSearch(e.target.value)}
              placeholder={t('Buscar módulo...', 'Filter modules...')}
              className="w-full rounded-xl bg-slate-950 border border-slate-800 pl-8 pr-3 py-2 text-xs text-white"
            />
          </div>

          <div className="space-y-3.5 max-h-[calc(100vh-220px)] overflow-y-auto pr-1">
            {groupMeta.map((grp) => {
              const items = filteredNavTabs.filter((tb) => tb.group === grp.id);
              if (items.length === 0) return null;
              return (
                <div key={grp.id} className="space-y-1">
                  <div className="px-2 text-[10px] font-black uppercase tracking-wider text-slate-400">
                    {grp.label}
                  </div>
                  {items.map((tb) => {
                    const Icon = tb.icon;
                    const active = tab === tb.id;
                    return (
                      <button
                        key={tb.id}
                        type="button"
                        onClick={() => selectTab(tb.id)}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors text-left ${
                          active
                            ? 'bg-emerald-600 text-white shadow-sm'
                            : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{tb.label}</span>
                        </span>
                        {tb.badge ? (
                          <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px] font-black shrink-0">
                            {tb.badge}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT AREA */}
      <div className="space-y-5 min-w-0">
        {/* Clean Active Module Breadcrumb Header */}
        <div className="rounded-2xl bg-slate-900 border border-slate-800 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">
              {activeGroupInfo?.label || 'ERP'}
            </div>
            <h1 className="text-lg sm:text-xl font-black text-white mt-0.5">{activeTabInfo?.label}</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            {allowedTabs.includes('bi') && tab !== 'bi' && (
              <button
                type="button"
                onClick={() => selectTab('bi')}
                className="px-3 py-1.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/35 text-indigo-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Brain className="w-3.5 h-3.5" /> {t('Ir a Inteligencia BI', 'Open BI Hub')}
              </button>
            )}
            {allowedTabs.includes('alerts') && stockAlertCount > 0 && tab !== 'alerts' && (
              <button
                type="button"
                onClick={() => selectTab('alerts')}
                className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <AlertOctagon className="w-3.5 h-3.5" /> {stockAlertCount} {t('Alertas Stock', 'Stock Alerts')}
              </button>
            )}
          </div>
        </div>

      {isAuditor && (
        <div className="rounded-xl bg-indigo-500/15 border border-indigo-500/40 px-4 py-2.5 text-xs font-bold text-indigo-200 flex items-center gap-2">
          <Eye className="w-4 h-4 text-indigo-400" />
          {t('MODO AUDITOR (SOLO LECTURA) — Puedes consultar reportes, proyecciones, mermas, tickets e invoices y exportar CSV sin modificar inventario ni precios.', 'AUDITOR MODE (READ-ONLY) — View reports, forecasts, shrinkage, tickets/invoices & export CSV with zero write permissions.')}
        </div>
      )}

      {banner && (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/40 px-4 py-2.5 text-xs font-semibold text-emerald-200">
          {banner}
        </div>
      )}

      {/* TAB: SALES REPORTS (DAY / WEEK / MONTH BY DEPARTMENT) */}
      {tab === 'reports' && <SalesReportsPanel readOnly={isAuditor} />}

      {/* TAB: EXECUTIVE BI INTELLIGENCE HUB (ALL 7 SMART REPORTS) */}
      {tab === 'bi' && (
        <BiIntelligencePanel
          readOnly={isAuditor}
          onNotify={(msg) => {
            flash(msg);
            loadAll();
          }}
        />
      )}

      {/* TAB: SEASONAL BUYING PLANNER (1, 2, 3 MONTHS AHEAD) */}
      {tab === 'seasonal' && (
        <SeasonalBuyingPanel
          readOnly={isAuditor}
          onNotify={(msg) => {
            flash(msg);
            loadAll();
          }}
        />
      )}

      {/* TAB: OFFERS, WEEKLY AD & DIGITAL COUPONS */}
      {tab === 'offers' && (
        <OffersCouponsPanel
          products={bootstrap.products}
          departments={bootstrap.departments}
          readOnly={isAuditor}
          onNotify={(msg) => {
            flash(msg);
            loadAll();
          }}
        />
      )}

      {/* TAB: SHELF TAGS PRINT QUEUE */}
      {tab === 'tags' && (
        <ShelfTagsPanel
          products={bootstrap.products}
          readOnly={isAuditor}
          onNotify={(msg) => {
            flash(msg);
            loadAll();
          }}
        />
      )}

      {/* TAB: INTERNAL PRODUCTION & RECIPES */}
      {tab === 'production' && (
        <ProductionPanel
          readOnly={isAuditor}
          onNotify={(msg) => {
            flash(msg);
            loadAll();
          }}
        />
      )}

      {/* TAB: MOBILE CYCLE COUNTS */}
      {tab === 'cycle' && (
        <CycleCountPanel
          readOnly={isAuditor}
          onNotify={(msg) => {
            flash(msg);
            loadAll();
          }}
        />
      )}

      {/* TAB: REGISTERED CUSTOMERS DIRECTORY (ADMIN / MANAGER / AUDITOR) */}
      {tab === 'customers' && (
        <CustomersDirectoryPanel
          readOnly={isAuditor}
          onNotify={(msg) => {
            flash(msg);
            loadAll();
          }}
        />
      )}

      {/* TAB: SUPPLIER PAYMENTS (ACCOUNTS PAYABLE) */}
      {tab === 'ap' && (
        <SupplierPaymentsPanel
          readOnly={isAuditor}
          onNotify={(msg) => {
            flash(msg);
            loadAll();
          }}
        />
      )}

      {/* TAB: STORE OPERATING EXPENSES & P&L */}
      {tab === 'expenses' && (
        <StoreExpensesPanel
          readOnly={isAuditor}
          onNotify={(msg) => {
            flash(msg);
            loadAll();
          }}
        />
      )}

      {/* TAB: GIFT CARDS & STORE CREDIT */}
      {tab === 'giftcards' && (
        <GiftCardsPanel
          readOnly={isAuditor}
          onNotify={(msg) => {
            flash(msg);
            loadAll();
          }}
        />
      )}

      {/* TAB: TIME CLOCK & US PAYROLL */}
      {tab === 'payroll' && (
        <PayrollTimeClockPanel
          readOnly={isAuditor}
          onNotify={(msg) => {
            flash(msg);
            loadAll();
          }}
        />
      )}

      {/* TAB: EXPIRED PRODUCTS & FEFO CONTROL */}
      {tab === 'expiry' && (
        <ExpiryControlPanel
          products={bootstrap.products}
          readOnly={isAuditor}
          onNotify={(msg) => {
            flash(msg);
            loadAll();
          }}
        />
      )}

      {/* TAB: LOW STOCK & OUT-OF-STOCK ALERTS */}
      {tab === 'alerts' && (
        <StockAlertsPanel
          onAction={(msg) => {
            flash(msg);
            loadAll();
          }}
        />
      )}

      {/* TAB: USERS & SECURITY CATALOG */}
      {tab === 'users' && <UsersCatalogPanel onNotify={(msg) => flash(msg)} />}

      {/* TAB 1: INVENTORY & EXPIRING LOTS */}
      {tab === 'inventory' && (
        <div className="space-y-5">
          {/* Anti-Shrinkage Expiring Lots Card */}
          <div className="rounded-2xl bg-amber-950/30 border border-amber-500/40 p-4 space-y-3">
            <h2 className="text-sm font-bold text-amber-200 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              {t('Alertas de Caducidad (FEFO) — Liquidación Automática Anti-Merma', 'FEFO Expiry Alerts — Automated Anti-Shrinkage Clearance')}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              {lots
                .filter((l) => l.status === 'EXPIRING_SOON' || l.status === 'CLEARANCE')
                .map((lot) => {
                  const daysLeft = Math.ceil((new Date(lot.expiresAt).getTime() - Date.now()) / 86400000);
                  return (
                    <div key={lot.id} className="rounded-xl bg-slate-950/80 border border-slate-800 p-3 space-y-2">
                      <div className="flex justify-between items-start">
                        <span className="text-xs font-bold text-white">
                          {lot.product.imageEmoji} {lang === 'es' ? lot.product.nameEs : lot.product.nameEn}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px] font-bold">
                          {daysLeft}d
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Lot <span className="font-mono">{lot.lotNumber}</span> • Qty: {lot.qtyFloor + lot.qtyBackroom}
                      </div>
                      {lot.status === 'CLEARANCE' ? (
                        <div className="text-[11px] font-bold text-emerald-400 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> {t('Liquidación -30% Activa', '-30% Clearance Active')}
                        </div>
                      ) : (
                        <button
                          onClick={() => handleApplyClearance(lot.productId, lot.product.nameEn)}
                          className="w-full py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-black cursor-pointer"
                        >
                          {t('Aplicar Liquidación -30%', 'Apply -30% Clearance')}
                        </button>
                      )}
                    </div>
                  );
                })}
            </div>
          </div>

          {/* Department Filter + Inventory Table */}
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                <button
                  onClick={() => setDeptFilter('ALL')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                    deptFilter === 'ALL' ? 'bg-white text-slate-950' : 'bg-slate-950 text-slate-300'
                  }`}
                >
                  {t('Todos los Departamentos', 'All Departments')}
                </button>
                {bootstrap.departments.map((d: any) => (
                  <button
                    key={d.id}
                    onClick={() => setDeptFilter(d.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                      deptFilter === d.id ? 'bg-emerald-500 text-slate-950' : 'bg-slate-950 text-slate-300'
                    }`}
                  >
                    {lang === 'es' ? d.nameEs : d.nameEn}
                  </button>
                ))}
              </div>
              <button
                onClick={() => setProductModal({ open: true })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> {t('Nuevo Producto', 'New Product')}
              </button>
            </div>

            {/* Mobile Responsive Inventory Cards */}
            <div className="md:hidden space-y-2.5">
              {filteredProducts.map((p: any) => {
                const lowFloor = p.stockFloor <= p.reorderPoint * 0.6;
                return (
                  <div key={p.id} className="rounded-xl bg-slate-950 border border-slate-800 p-3 space-y-2 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-white">
                          {p.imageEmoji} {lang === 'es' ? p.nameEs : p.nameEn}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {lang === 'es' ? p.department?.nameEs : p.department?.nameEn} • {p.aisle}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-bold text-emerald-400">
                          {formatUsd(p.price)}{p.unitType === 'LB' ? '/lb' : ''}
                        </div>
                        <div className="text-[10px] text-slate-500">Cost {formatUsd(p.cost)}</div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1">
                      <span className="px-1.5 py-0.5 rounded bg-slate-900 text-slate-400 font-mono text-[10px]">{p.sku}</span>
                      {p.snapEligible && <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 text-[10px]">SNAP</span>}
                      {p.taxable ? (
                        <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px]">8.25% Tax</span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px]">0% Grocery</span>
                      )}
                      {p.promoType !== 'NONE' && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">{p.promoType}</span>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
                      <div>
                        <span className="text-slate-400">{t('Piso / Bodega', 'Floor / Back')}: </span>
                        <span className={`font-bold ${lowFloor ? 'text-rose-400' : 'text-white'}`}>{p.stockFloor}</span>
                        <span className="text-slate-500"> / {p.stockBackroom}</span>
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          onClick={() => setProductModal({ open: true, product: p })}
                          className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                          title={t('Editar', 'Edit')}
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleRestockFloor(p.id, p.nameEn)}
                          disabled={p.stockBackroom <= 0}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-[11px] font-bold text-white cursor-pointer"
                        >
                          {t('Reponer +10', 'Restock +10')}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop & Tablet Inventory Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-[11px] text-slate-400 uppercase border-b border-slate-800">
                  <tr>
                    <th className="py-2 pr-3">{t('Producto', 'Product')}</th>
                    <th className="py-2 pr-3">{t('Depto / Pasillo', 'Dept / Aisle')}</th>
                    <th className="py-2 pr-3">{t('Precio / Costo', 'Price / Cost')}</th>
                    <th className="py-2 pr-3">{t('Reglas US', 'US Rules')}</th>
                    <th className="py-2 pr-3">{t('Piso / Bodega', 'Floor / Backroom')}</th>
                    <th className="py-2">{t('Acción', 'Action')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {filteredProducts.map((p: any) => {
                    const lowFloor = p.stockFloor <= p.reorderPoint * 0.6;
                    return (
                      <tr key={p.id} className="text-slate-300">
                        <td className="py-2.5 pr-3">
                          <div className="font-bold text-white">
                            {p.imageEmoji} {lang === 'es' ? p.nameEs : p.nameEn}
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            {p.sku} • UPC {p.upc} {p.scalePlu ? `• PLU ${p.scalePlu}` : ''}
                            {p.size ? ` • ${p.size}/${p.color}` : ''}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <div>{lang === 'es' ? p.department?.nameEs : p.department?.nameEn}</div>
                          <div className="text-[10px] text-slate-500">{p.aisle} ({p.standCode || '-'})</div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="font-bold text-emerald-400">
                            {formatUsd(p.price)}{p.unitType === 'LB' ? '/lb' : ''}
                          </div>
                          <div className="text-[10px] text-slate-500">Cost: {formatUsd(p.cost)}</div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="flex flex-wrap gap-1">
                            {p.snapEligible && <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 text-[10px]">SNAP</span>}
                            {p.taxable ? (
                              <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px]">8.25% Tax</span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px]">0% Grocery</span>
                            )}
                            {p.promoType !== 'NONE' && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">{p.promoType}</span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className={`font-bold ${lowFloor ? 'text-rose-400' : 'text-white'}`}>{p.stockFloor}</span>
                          <span className="text-slate-500"> / {p.stockBackroom}</span>
                          {lowFloor && p.stockBackroom > 0 && (
                            <div className="text-[10px] text-amber-400">⚠ Low on shelf</div>
                          )}
                        </td>
                        <td className="py-2.5">
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => setProductModal({ open: true, product: p })}
                              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                              title={t('Editar producto', 'Edit product')}
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleRestockFloor(p.id, p.nameEn)}
                              disabled={p.stockBackroom <= 0}
                              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-[11px] font-bold text-white cursor-pointer"
                            >
                              {t('Reponer +10', 'Restock +10')}
                            </button>
                            <button
                              onClick={async () => {
                                await apiDelete(`/products/${p.id}`);
                                flash(`🗑️ Deactivated ${p.nameEn}`);
                                loadAll();
                              }}
                              className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-600/40 text-rose-300 cursor-pointer"
                              title={t('Desactivar producto', 'Deactivate product')}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SHRINKAGE / MERMAS */}
      {tab === 'shrinkage' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {!isAuditor && (
          <form onSubmit={handleCreateShrinkage} className="lg:col-span-4 rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
            <h2 className="font-bold text-white text-sm">{t('Registrar Merma', 'Log Shrinkage / Waste')}</h2>
            <select
              value={shrProductId}
              onChange={(e) => setShrProductId(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            >
              {bootstrap.products.map((p: any) => (
                <option key={p.id} value={p.id}>
                  {p.imageEmoji} {lang === 'es' ? p.nameEs : p.nameEn} (Cost {formatUsd(p.cost)})
                </option>
              ))}
            </select>
            <select
              value={shrReason}
              onChange={(e) => setShrReason(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            >
              <option value="EXPIRED">{t('Caducidad', 'Expired / Past Sell-By')}</option>
              <option value="DAMAGED_FLOOR">{t('Daño / Rotura en Piso', 'Damaged on Floor')}</option>
              <option value="DELI_TRIM">{t('Merma Operativa (Recorte Salchichonería)', 'Deli Slicing / Trim Waste')}</option>
              <option value="THEFT_SUSPECTED">{t('Robo Hormiga / Faltante', 'Suspected Theft / Pilferage')}</option>
              <option value="TEMP_EXCURSION">{t('Falla de Cadena de Frío', 'Cold Chain Temp Excursion')}</option>
            </select>
            <input
              type="number"
              step="0.1"
              value={shrQty}
              onChange={(e) => setShrQty(e.target.value)}
              placeholder="Quantity (units or lb)"
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            />
            <input
              value={shrNotes}
              onChange={(e) => setShrNotes(e.target.value)}
              placeholder={t('Observaciones...', 'Notes...')}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            />
            <button className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 font-bold text-xs text-white cursor-pointer">
              {t('Descontar Merma del Inventario', 'Record Shrinkage & Deduct Stock')}
            </button>
          </form>
          )}

          <div className={`${isAuditor ? 'lg:col-span-12' : 'lg:col-span-8'} rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3`}>
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-white text-sm">{t('Historial de Mermas', 'Shrinkage Ledger')}</h2>
              <span className="px-3 py-1 rounded-xl bg-rose-500/20 text-rose-300 text-xs font-black">
                {t('Impacto Total', 'Total Cost Impact')}: {formatUsd(totalShrinkageCost)}
              </span>
            </div>
            <div className="divide-y divide-slate-800">
              {shrinkage.map((r) => (
                <div key={r.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-bold text-white">
                      {r.product.imageEmoji} {lang === 'es' ? r.product.nameEs : r.product.nameEn}
                    </div>
                    <div className="text-slate-400 mt-0.5">
                      <span className="px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 font-mono text-[10px] mr-2">{r.reason}</span>
                      {r.notes} • {r.reportedBy?.name}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-black text-rose-400">-{formatUsd(r.costImpact)}</div>
                    <div className="text-[10px] text-slate-500">Qty: {r.quantity} {r.product.unitType}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SUPPLIERS & BLIND DOCK RECEIVING */}
      {tab === 'suppliers' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {suppliers.map((s) => (
              <div key={s.id} className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="font-mono text-[10px] text-emerald-400">{s.code}</span>
                  <span className="text-amber-300 font-bold">★ {s.rating}</span>
                </div>
                <div className="font-bold text-white text-sm">{s.name}</div>
                <div className="text-slate-400">{s.category}</div>
                <div className="text-[11px] text-slate-500 pt-1">
                  {s.contactName} • {s.paymentTerms} • Lead {s.leadTimeDays}d
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-white text-sm">{t('Pedidos Directos a Proveedores y Recepción Ciega en Andén', 'Direct Supplier Orders & Blind Dock Receiving')}</h2>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setDirectOrderOpen(true)}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-xs font-black text-slate-950 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> {t('Pedido Directo a Proveedor', 'New Direct Supplier Order')}
                </button>
                <button
                  onClick={handleCreateQuickPo}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white cursor-pointer"
                >
                  {t('OC Rápida', 'Quick Reorder PO')}
                </button>
              </div>
            </div>
            <div className="space-y-2.5">
              {pos.map((po) => (
                <div key={po.id} className="rounded-xl bg-slate-950 border border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-white text-sm">{po.poNumber}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          po.status === 'RECEIVED' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {po.status}
                      </span>
                    </div>
                    <div className="text-slate-400 mt-1">
                      {po.supplier.name} • {po.items.length} SKUs • Total: <strong className="text-white">{formatUsd(po.totalCost)}</strong>
                    </div>
                    {po.blindCountNotes && <div className="text-[11px] text-emerald-300/80 mt-1">✓ {po.blindCountNotes}</div>}
                  </div>

                  {po.status !== 'RECEIVED' && (
                    <button
                      onClick={() => {
                        setReceivingPo(po);
                        setBlindCounts({});
                      }}
                      className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <ClipboardCheck className="w-4 h-4" />
                      {t('Recepción Ciega en Andén', 'Blind Dock Receive')}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: STANDS & INTERACTIVE STORE FLOOR MAP */}
      {tab === 'stands' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-900 border border-slate-800 p-4">
            <div>
              <h2 className="font-bold text-white text-sm">{t('Mapa Interactivo de Stands, Cabeceras y Exhibición', 'Interactive Store Floor Planogram & Brand Stands')}</h2>
              <p className="text-xs text-slate-400">{t('Haz clic en cualquier stand para auditar nivel de llenado o renta de marca.', 'Click any stand to audit fill level or brand lease.')}</p>
            </div>
            <div className="px-4 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-xs">
              <span className="text-slate-300">{t('Ingresos Renta Stands / Mes', 'Monthly Stand Lease Revenue')}: </span>
              <strong className="text-emerald-300 text-sm">{formatUsd(totalStandRent)}/mo</strong>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {stands.map((st) => {
              const low = st.fillLevelPct < 35;
              return (
                <button
                  key={st.id}
                  onClick={() => setSelectedStand(st)}
                  className={`text-left rounded-2xl p-4 border transition-all cursor-pointer ${
                    low
                      ? 'bg-rose-950/40 border-rose-500/60'
                      : st.rentedByBrand
                        ? 'bg-indigo-950/30 border-indigo-500/40'
                        : 'bg-slate-900 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono text-xs font-bold text-amber-300">{st.code}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-slate-950 text-slate-300">{st.type}</span>
                  </div>
                  <div className="font-bold text-white text-sm">{lang === 'es' ? st.nameEs : st.nameEn}</div>
                  <div className="text-[11px] text-slate-400">{st.aisle} • {st.zone}</div>

                  {st.rentedByBrand && (
                    <div className="mt-2 px-2.5 py-1 rounded-lg bg-indigo-500/20 text-indigo-200 text-[11px] font-semibold">
                      🏷️ Brand Sponsor: {st.rentedByBrand} ({formatUsd(st.monthlyRentUsd)}/mo)
                    </div>
                  )}

                  <div className="mt-3 space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-400">{t('Nivel de Anaquel', 'Shelf Fill Level')}</span>
                      <span className={`font-bold ${low ? 'text-rose-400' : 'text-emerald-400'}`}>{st.fillLevelPct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-950 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${low ? 'bg-rose-500' : 'bg-emerald-500'}`}
                        style={{ width: `${st.fillLevelPct}%` }}
                      />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 5: FIXED ASSETS / MOBILIARIO & IOT COOLER SENSORS */}
      {tab === 'assets' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {assets.map((a) => {
            const isAlert = a.status === 'ALERT';
            return (
              <div
                key={a.id}
                className={`rounded-2xl p-4 border space-y-3 ${
                  isAlert ? 'bg-rose-950/40 border-rose-500' : 'bg-slate-900 border-slate-800'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-[11px] text-emerald-400 font-bold">{a.assetTag}</div>
                    <div className="font-bold text-white text-sm">{lang === 'es' ? a.nameEs : a.nameEn}</div>
                    <div className="text-[11px] text-slate-400">
                      {a.brand} {a.model} • {a.location}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      isAlert
                        ? 'bg-rose-500 text-white animate-pulse'
                        : a.status === 'MAINTENANCE_DUE'
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-emerald-500/20 text-emerald-300'
                    }`}
                  >
                    {a.status}
                  </span>
                </div>

                {a.hasTempSensor && (
                  <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-400 flex items-center gap-1">
                        <Thermometer className="w-4 h-4 text-sky-400" /> IoT Cold Chain Sensor
                      </span>
                      <span className={`text-lg font-black ${isAlert ? 'text-rose-400' : 'text-sky-300'}`}>
                        {a.currentTempF}°F
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-500">
                      Safe Range: {a.minTempF}°F – {a.maxTempF}°F
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleTempSim(a.id, 36.4)}
                        className="flex-1 py-1 rounded-lg bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-200 text-[10px] font-bold cursor-pointer"
                      >
                        Sim Normal (36.4°F)
                      </button>
                      <button
                        onClick={() => handleTempSim(a.id, 45.2)}
                        className="flex-1 py-1 rounded-lg bg-rose-600/30 hover:bg-rose-600/50 text-rose-200 text-[10px] font-bold cursor-pointer"
                      >
                        Sim Alert (45.2°F)
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-[11px] text-slate-400">
                  <span>Value: <strong className="text-slate-200">{formatUsd(a.purchaseCost)}</strong></span>
                  <button
                    onClick={() => handleLogMaintenance(a.id)}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold cursor-pointer"
                  >
                    🔧 {t('Registrar Mant.', 'Log Service')}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 6: TICKETS, INVOICES & SHIFTS */}
      {tab === 'tickets' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
            <h2 className="font-bold text-white text-sm">{t('Tickets Recientes (Clic para Portal Invoice QR)', 'Recent Receipts (Click for QR Invoice Portal)')}</h2>
            <div className="divide-y divide-slate-800">
              {sales.map((s) => (
                <div key={s.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-mono font-bold text-white">{s.receiptNumber}</div>
                    <div className="text-[11px] text-slate-400">
                      {s.terminal?.code} • {s.channel} • {s.items.length} items • {s.status}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-emerald-400">{formatUsd(s.total)}</span>
                    <Link
                      to={`/receipt/${s.receiptNumber}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-white"
                    >
                      QR / Invoice <ArrowUpRight className="w-3 h-3" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
              <h2 className="font-bold text-white text-sm">{t('Facturas Emitidas (US Commercial & Tax-Exempt Invoices)', 'Issued Commercial / Tax-Exempt Invoices')}</h2>
              <div className="divide-y divide-slate-800 text-xs">
                {invoices.map((inv) => (
                  <div key={inv.id} className="py-2.5 flex justify-between">
                    <div>
                      <div className="font-mono font-bold text-indigo-300">{inv.invoiceNumber}</div>
                      <div className="text-slate-300">{inv.companyName || inv.customerName}</div>
                      {inv.taxExemptId && <div className="text-[10px] text-emerald-400">Tax-Exempt: {inv.taxExemptId}</div>}
                    </div>
                    <div className="font-bold text-white">{formatUsd(inv.total)}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
              <h2 className="font-bold text-white text-sm">{t('Turnos y Cortes de Caja', 'Cashier Shifts & Blind Counts')}</h2>
              <div className="divide-y divide-slate-800 text-xs">
                {shifts.map((sh) => (
                  <div key={sh.id} className="py-2 flex justify-between">
                    <div>
                      <div className="font-bold text-white">{sh.terminal?.code} — {sh.cashier?.name}</div>
                      <div className="text-[10px] text-slate-400">
                        Expected: {formatUsd(sh.expectedCash)} | Drops: {formatUsd(sh.cashDrops)}
                      </div>
                    </div>
                    <div className="text-right">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${sh.status === 'OPEN' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-300'}`}>
                        {sh.status}
                      </span>
                      {sh.variance != null && (
                        <div className={`text-[11px] font-bold mt-0.5 ${sh.variance === 0 ? 'text-emerald-400' : 'text-amber-300'}`}>
                          Var: {formatUsd(sh.variance)}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* BLIND DOCK RECEIVING MODAL */}
      {receivingPo && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-amber-500/50 rounded-2xl max-w-lg w-full p-5 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-white">
                {t('Recepción Ciega en Andén', 'Blind Dock Count')} — {receivingPo.poNumber}
              </h3>
              <button onClick={() => setReceivingPo(null)} className="text-slate-400 hover:text-white cursor-pointer">✕</button>
            </div>
            <p className="text-xs text-slate-400">
              {t('Captura las cantidades contadas físicamente en andén. Al confirmar se suma al inventario seleccionado y se genera automáticamente la Cuenta por Pagar.', 'Enter physically counted quantities at dock. On confirm, stock updates immediately and the Supplier AP Bill is created.')}
            </p>
            <div className="flex items-center justify-between gap-2 bg-slate-950 p-2.5 rounded-xl border border-slate-800 text-xs">
              <span className="text-slate-300 font-semibold">{t('Destino de mercancía:', 'Stock Destination:')}</span>
              <select
                value={dockDestination}
                onChange={(e) => setDockDestination(e.target.value as any)}
                className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-emerald-300 font-bold"
              >
                <option value="BACKROOM">{t('Bodega (Backroom)', 'Backroom Warehouse')}</option>
                <option value="FLOOR">{t('Directo a Piso de Venta', 'Direct to Sales Floor')}</option>
                <option value="SPLIT_50_50">{t('50% Piso / 50% Bodega', 'Split 50% Floor / 50% Backroom')}</option>
              </select>
            </div>
            <div className="space-y-2.5">
              {receivingPo.items.map((item: any) => (
                <div key={item.id} className="flex items-center justify-between gap-3 bg-slate-950 p-3 rounded-xl border border-slate-800">
                  <div className="text-xs font-bold text-white">
                    {item.product.imageEmoji} {lang === 'es' ? item.product.nameEs : item.product.nameEn}
                  </div>
                  <input
                    type="number"
                    placeholder={`Count (hint: ${item.orderedQty})`}
                    value={blindCounts[item.id] ?? ''}
                    onChange={(e) => setBlindCounts({ ...blindCounts, [item.id]: e.target.value })}
                    className="w-36 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
              ))}
            </div>
            <button
              onClick={handleBlindReceive}
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-bold text-xs text-white cursor-pointer"
            >
              {t('Confirmar Conteo e Ingresar a Bodega', 'Confirm Count & Stock Backroom')}
            </button>
          </div>
        </div>
      )}

      {/* DIRECT SUPPLIER ORDER MODAL */}
      {directOrderOpen && (
        <DirectOrderModal
          suppliers={suppliers}
          products={bootstrap.products}
          onClose={() => setDirectOrderOpen(false)}
          onCreated={(msg) => {
            flash(msg);
            loadAll();
          }}
        />
      )}

      {/* PRODUCT CREATE / EDIT MODAL */}
      {productModal.open && (
        <ProductFormModal
          product={productModal.product}
          departments={bootstrap.departments}
          onClose={() => setProductModal({ open: false })}
          onSaved={(msg) => {
            flash(msg);
            loadAll();
          }}
        />
      )}

      {/* STAND EDIT MODAL */}
      {selectedStand && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-sm w-full p-5 space-y-4">
            <div className="flex justify-between">
              <h3 className="font-bold text-white text-sm">{selectedStand.code} — {selectedStand.nameEn}</h3>
              <button onClick={() => setSelectedStand(null)} className="text-slate-400 cursor-pointer">✕</button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[20, 65, 95].map((pct) => (
                <button
                  key={pct}
                  onClick={() => handleUpdateStand(selectedStand.id, pct)}
                  className="py-2 rounded-xl bg-slate-800 hover:bg-emerald-600 text-xs font-bold text-white cursor-pointer"
                >
                  Set Fill {pct}%
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
