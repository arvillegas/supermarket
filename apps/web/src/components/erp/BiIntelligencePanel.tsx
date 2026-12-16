import { useEffect, useState } from 'react';
import {
  Brain,
  TrendingUp,
  Clock,
  ShieldAlert,
  ShoppingBasket,
  Award,
  Users,
  Globe,
  Download,
  RefreshCw,
  Mail,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';
import { formatUsd } from '@supermercado/shared';
import { apiGet, apiPost } from '../../lib/api';
import { useI18n } from '../../lib/i18n';

type BiView = 'margin' | 'traffic' | 'fraud' | 'basket' | 'suppliers' | 'rfm' | 'omni';

function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const esc = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function BiIntelligencePanel({
  readOnly,
  onNotify,
}: {
  readOnly?: boolean;
  onNotify?: (msg: string) => void;
}) {
  const { lang, t } = useI18n();
  const [data, setData] = useState<any>(null);
  const [view, setView] = useState<BiView>('margin');
  const [quadrantFilter, setQuadrantFilter] = useState<string>('ALL');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const load = async () => {
    const res = await apiGet('/reports/bi');
    setData(res);
  };

  useEffect(() => {
    load().catch(console.error);
  }, []);

  if (!data) {
    return (
      <div className="p-8 text-center text-slate-400 text-sm">
        {t('Calculando inteligencia de negocio desde PostgreSQL...', 'Computing live BI analytics from PostgreSQL...')}
      </div>
    );
  }

  const handleReactivate = async (userId: string, name: string) => {
    if (readOnly) return;
    setBusyKey(`react-${userId}`);
    try {
      const res = await apiPost('/reports/bi/reactivate-customer', { userId });
      onNotify?.(
        `📧 ${t('Cupón de reactivación', 'Reactivation coupon')} ${res.couponCode} (-15%) ${t(
          'enviado por email a',
          'emailed to',
        )} ${name}!`,
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateCombo = async (pair: any) => {
    if (readOnly) return;
    setBusyKey(`combo-${pair.pairKey}`);
    try {
      const camp = await apiPost('/reports/bi/create-combo-offer', {
        productAId: pair.productA.id,
        productBId: pair.productB.id,
      });
      onNotify?.(`🔥 ${t('Combo activado en Folleto Semanal:', 'Combo activated in Weekly Ad:')} ${camp.titleEs}`);
      await load();
    } finally {
      setBusyKey(null);
    }
  };

  const handleExportCurrentCsv = () => {
    if (view === 'margin') {
      downloadCsv(
        'bi-true-margin-gmroi.csv',
        ['SKU', 'Product', 'Dept', 'UnitsSold', 'NetRevenue', 'COGS', 'Shrinkage', 'TrueNetProfit', 'TrueMargin%', 'GMROI', 'Quadrant'],
        data.trueMargin.skuMatrix.map((s: any) => [
          s.sku,
          s.nameEn,
          s.deptCode,
          s.unitsSold,
          s.netRevenue,
          s.cogs,
          s.shrinkageCost,
          s.trueNetProfit,
          s.trueMarginPct,
          s.gmroi,
          s.quadrant,
        ]),
      );
    } else if (view === 'traffic') {
      downloadCsv(
        'bi-hourly-staffing.csv',
        ['Hour', 'Tickets', 'Revenue', 'RecRegisters', 'RecSCO', 'EstStaff', 'EstLaborCostHr', 'Load'],
        data.trafficStaffing.staffingSchedule.map((h: any) => [
          h.label,
          h.tickets,
          h.revenue,
          h.recommendedRegisters,
          h.recommendedSco,
          h.estStaffNeeded,
          h.estHourlyLaborCost,
          h.status,
        ]),
      );
    } else if (view === 'fraud') {
      downloadCsv(
        'bi-loss-prevention.csv',
        ['Staff', 'Role', 'Sales', 'VoidSales', 'VoidItems', 'Overrides', 'OverrideUSD', 'CashVarianceUSD', 'RiskScore', 'Level'],
        data.lossPrevention.cashierRiskProfiles.map((c: any) => [
          c.name,
          c.role,
          c.salesCount,
          c.voidedSales,
          c.voidedItems,
          c.approvalsRequested,
          c.overrideAmountUsd,
          c.cashVarianceUsd,
          c.riskScore,
          c.riskLevel,
        ]),
      );
    } else if (view === 'basket') {
      downloadCsv(
        'bi-market-basket.csv',
        ['ProductA', 'ProductB', 'CoOccurrences', 'Support%', 'Confidence%', 'Lift', 'SuggestedComboUSD'],
        data.marketBasket.pairs.map((p: any) => [
          p.productA.nameEn,
          p.productB.nameEn,
          p.coOccurrences,
          p.supportPct,
          p.confidencePct,
          p.lift,
          p.suggestedBundlePrice,
        ]),
      );
    } else if (view === 'suppliers') {
      downloadCsv(
        'bi-supplier-scorecard.csv',
        ['Code', 'Supplier', 'POs', 'SpendUSD', 'DockAccuracy%', 'OnTime%', 'RmaValueUSD', 'DefectRate%', 'Score', 'Grade'],
        data.supplierScorecard.suppliers.map((s: any) => [
          s.code,
          s.name,
          s.poCount,
          s.totalSpend,
          s.dockAccuracyPct,
          s.onTimePct,
          s.rmaValue,
          s.defectRatePct,
          s.score,
          s.grade,
        ]),
      );
    } else if (view === 'rfm') {
      downloadCsv(
        'bi-customer-rfm.csv',
        ['Customer', 'Email', 'Tier', 'Points', 'RecencyDays', 'Frequency', 'MonetaryLTV', 'Segment'],
        data.rfmPromoRoi.customers.map((c: any) => [
          c.name,
          c.email,
          c.loyaltyTier,
          c.loyaltyPoints,
          c.recencyDays,
          c.frequency,
          c.monetaryLtv,
          c.segment,
        ]),
      );
    } else {
      downloadCsv(
        'bi-omnichannel.csv',
        ['Channel', 'Orders', 'Revenue', 'AvgTicket', 'Fees', 'EstOpsCost', 'NetContribution', 'NetMargin%'],
        data.omnichannelTax.channels.map((ch: any) => [
          ch.labelEn,
          ch.orders,
          ch.revenue,
          ch.avgTicket,
          ch.feeIncome,
          ch.estOpsCost,
          ch.netContribution,
          ch.netMarginPct,
        ]),
      );
    }
  };

  const navItems: Array<{ id: BiView; icon: any; label: string }> = [
    { id: 'margin', icon: TrendingUp, label: t('1. Margen Real y GMROI', '1. True Margin & GMROI') },
    { id: 'traffic', icon: Clock, label: t('2. Tráfico vs. Cajas', '2. Traffic & Staffing') },
    { id: 'fraud', icon: ShieldAlert, label: t('3. Radar Antifraude', '3. Loss Prevention') },
    { id: 'basket', icon: ShoppingBasket, label: t('4. Canasta (Combos)', '4. Market Basket') },
    { id: 'suppliers', icon: Award, label: t('5. Scorecard Proveedores', '5. Supplier Scorecard') },
    { id: 'rfm', icon: Users, label: t('6. Clientes RFM y Promos', '6. RFM & Promo ROI') },
    { id: 'omni', icon: Globe, label: t('7. Omnicanal, Stands y Tax', '7. Omnichannel & Tax') },
  ];

  const heatColor = (intensity: number) => {
    if (intensity === 0) return 'bg-slate-900 text-slate-600 border-slate-800';
    if (intensity === 1) return 'bg-emerald-950/70 text-emerald-300 border-emerald-800/60';
    if (intensity === 2) return 'bg-emerald-700/60 text-white border-emerald-500/50';
    if (intensity === 3) return 'bg-amber-600/75 text-white border-amber-400/60';
    return 'bg-rose-600/85 text-white border-rose-400 font-black';
  };

  const filteredSkus =
    quadrantFilter === 'ALL'
      ? data.trueMargin.skuMatrix
      : data.trueMargin.skuMatrix.filter((s: any) => s.quadrant === quadrantFilter);

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-indigo-950/60 via-slate-900 to-slate-900 border border-indigo-500/40 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-black text-white flex items-center gap-2">
            <Brain className="w-5 h-5 text-indigo-400" />
            {t(
              'Centro de Inteligencia de Negocios (BI) — 7 Reportes Inteligentes',
              'Executive Business Intelligence (BI) Hub — 7 Smart Reports',
            )}
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">
            {t(
              'Calculado en vivo desde ventas POS, autocobro, online, mermas, overrides, nómina, proveedores y lealtad.',
              'Computed live from POS, self-checkout, online orders, shrinkage, overrides, payroll, suppliers & loyalty.',
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => load()}
            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> {t('Actualizar', 'Refresh')}
          </button>
          <button
            type="button"
            onClick={handleExportCurrentCsv}
            className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> {t('Exportar CSV', 'Export CSV')}
          </button>
        </div>
      </div>

      {/* 7 Sub-Report Selector */}
      <div className="flex flex-wrap gap-1.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setView(item.id)}
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                view === item.id
                  ? 'bg-indigo-500 text-white shadow-lg shadow-indigo-500/20'
                  : 'bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* ==================== 1. TRUE MARGIN VS SHRINKAGE & GMROI ==================== */}
      {view === 'margin' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <div className="text-[11px] font-bold uppercase text-slate-400">{t('Utilidad Neta Real', 'True Net Profit')}</div>
              <div className="text-2xl font-black text-emerald-400 mt-1">
                {formatUsd(data.trueMargin.summary.totalTrueNetProfit)}
              </div>
              <div className="text-[11px] text-slate-500">{t('Después de mermas y devoluciones', 'Net of shrinkage & returns')}</div>
            </div>
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <div className="text-[11px] font-bold uppercase text-slate-400">GMROI {t('Anualizado', 'Annualized')}</div>
              <div className="text-2xl font-black text-indigo-400 mt-1">{data.trueMargin.summary.overallGmroi}×</div>
              <div className="text-[11px] text-slate-500">
                {t('Retorno por $1 en inventario', 'Return per $1 of inventory')}
              </div>
            </div>
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <div className="text-[11px] font-bold uppercase text-slate-400">{t('Impacto Merma', 'Shrinkage Drag')}</div>
              <div className="text-2xl font-black text-rose-400 mt-1">
                -{formatUsd(data.trueMargin.summary.totalShrinkageCost)}
              </div>
              <div className="text-[11px] text-slate-500">
                {data.trueMargin.summary.leakingSkuCount} {t('SKUs con fuga de margen', 'margin-leaking SKUs')}
              </div>
            </div>
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <div className="text-[11px] font-bold uppercase text-slate-400">{t('Capital en Inventario', 'Inventory at Cost')}</div>
              <div className="text-2xl font-black text-white mt-1">
                {formatUsd(data.trueMargin.summary.totalInventoryVal)}
              </div>
              <div className="text-[11px] text-amber-400">
                {data.trueMargin.summary.slowMoverCount} {t('SKUs de baja rotación', 'slow-mover SKUs')}
              </div>
            </div>
          </div>

          {/* Department True Margin Cards */}
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-300">
              {t('Rentabilidad Neta Real por Departamento (Bruto vs. Merma vs. GMROI)', 'True Net Profitability by Department (Gross vs. Shrinkage vs. GMROI)')}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {data.trueMargin.byDepartment.map((d: any) => (
                <div key={d.departmentId} className="rounded-xl bg-slate-950/80 border border-slate-800 p-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-white flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: d.color }} />
                      {lang === 'es' ? d.nameEs : d.nameEn}
                    </span>
                    <span className="px-2 py-0.5 rounded-lg bg-indigo-500/20 text-indigo-300 font-black text-[10px]">
                      GMROI {d.gmroi}×
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                    <div className="text-slate-400">{t('Venta Neta:', 'Net Sales:')} <strong className="text-white">{formatUsd(d.netRevenue)}</strong></div>
                    <div className="text-slate-400">{t('Utilidad Bruta:', 'Gross Profit:')} <strong className="text-slate-200">{formatUsd(d.grossProfit)}</strong></div>
                    <div className="text-rose-400">{t('Merma:', 'Shrink:')} <strong>-{formatUsd(d.shrinkageCost)}</strong></div>
                    <div className="text-amber-400">{t('Devoluc.:', 'Returns:')} <strong>-{formatUsd(d.returnImpact)}</strong></div>
                  </div>
                  <div className="pt-2 border-t border-slate-800 flex items-center justify-between">
                    <span className="text-slate-400">{t('Margen Real:', 'True Margin:')}</span>
                    <span className={`font-black ${d.trueNetProfit < 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                      {formatUsd(d.trueNetProfit)} ({d.trueMarginPct}%)
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* ABC / Health Matrix */}
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-300">
                {t('Clasificación Inteligente de SKUs (Estrellas / Vacas / Hueso / Fuga)', 'Smart SKU Matrix (Stars / Cash Cows / Slow Movers / Margin Leaks)')}
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'ALL', label: t('Todos', 'All') },
                  { id: 'STAR', label: '⭐ STAR' },
                  { id: 'CASH_COW', label: '🐄 CASH COW' },
                  { id: 'SLOW_MOVER', label: '🐢 SLOW MOVER' },
                  { id: 'LEAKING_MARGIN', label: '🚨 LEAKING' },
                ].map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setQuadrantFilter(q.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      quadrantFilter === q.id ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {filteredSkus.slice(0, 18).map((sk: any) => (
                <div key={sk.productId} className="rounded-xl bg-slate-950/75 border border-slate-800 p-3 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xl shrink-0">{sk.emoji}</span>
                    <div className="min-w-0">
                      <div className="font-bold text-white truncate">{lang === 'es' ? sk.nameEs : sk.nameEn}</div>
                      <div className="text-[10px] text-slate-400">
                        {sk.sku} • {sk.unitsSold} u • {t('Inv:', 'Inv:')} {formatUsd(sk.inventoryValue)}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-black ${
                        sk.quadrant === 'STAR'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : sk.quadrant === 'LEAKING_MARGIN'
                            ? 'bg-rose-500/25 text-rose-300'
                            : sk.quadrant === 'SLOW_MOVER'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-sky-500/20 text-sky-300'
                      }`}
                    >
                      {sk.quadrant}
                    </span>
                    <div className={`font-black mt-0.5 ${sk.trueNetProfit < 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                      {formatUsd(sk.trueNetProfit)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== 2. TRAFFIC HEATMAP VS STAFFING ==================== */}
      {view === 'traffic' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <div className="text-[11px] font-bold uppercase text-slate-400">{t('Hora Pico Detectada', 'Peak Hour')}</div>
              <div className="text-2xl font-black text-rose-400 mt-1">{data.trafficStaffing.summary.peakHourLabel}</div>
              <div className="text-[11px] text-slate-500">{data.trafficStaffing.summary.peakHourTickets} tickets</div>
            </div>
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <div className="text-[11px] font-bold uppercase text-slate-400">{t('Tarifa Prom. Cajero', 'Avg Cashier Wage')}</div>
              <div className="text-2xl font-black text-white mt-1">{formatUsd(data.trafficStaffing.summary.avgCashierWage)}/hr</div>
              <div className="text-[11px] text-slate-500">Texas FLSA Base</div>
            </div>
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <div className="text-[11px] font-bold uppercase text-slate-400">{t('Horas Registradas', 'Clocked Hours')}</div>
              <div className="text-2xl font-black text-sky-400 mt-1">{data.trafficStaffing.summary.totalWorkedHours}h</div>
              <div className="text-[11px] text-slate-500">{t('Checador de personal', 'Employee time clock')}</div>
            </div>
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <div className="text-[11px] font-bold uppercase text-slate-400">{t('Costo Nómina Real', 'Actual Labor Spend')}</div>
              <div className="text-2xl font-black text-amber-400 mt-1">{formatUsd(data.trafficStaffing.summary.totalLaborSpend)}</div>
              <div className="text-[11px] text-slate-500">{t('Incluye 1.5x horas extra', 'Includes 1.5x OT')}</div>
            </div>
          </div>

          {/* Heatmap Grid */}
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-300">
              {t('Mapa de Calor: Demanda por Día y Hora (08:00 – 21:00)', 'Demand Heatmap by Day & Hour (08:00 – 21:00)')}
            </h3>
            <div className="overflow-x-auto pb-2">
              <div className="min-w-[680px] space-y-1.5">
                <div className="grid grid-cols-[52px_repeat(14,minmax(0,1fr))] gap-1 text-[10px] text-slate-400 font-bold">
                  <div className="px-1">{t('Día', 'Day')}</div>
                  {data.trafficStaffing.hours.map((h: number) => (
                    <div key={h} className="text-center">{String(h).padStart(2, '0')}h</div>
                  ))}
                </div>
                {data.trafficStaffing.heatmapRows.map((row: any) => (
                  <div key={row.dow} className="grid grid-cols-[52px_repeat(14,minmax(0,1fr))] gap-1 items-center">
                    <div className="text-xs font-black text-slate-300 px-1">
                      {lang === 'es' ? row.dayEs : row.dayEn}
                    </div>
                    {row.cells.map((cell: any) => (
                      <div
                        key={cell.hour}
                        title={`${row.dayEs} ${cell.hour}:00 — ${cell.tickets} tickets (${formatUsd(cell.revenue)})`}
                        className={`rounded-lg border py-1.5 text-center text-[11px] ${heatColor(cell.intensity)}`}
                      >
                        {cell.tickets > 0 ? cell.tickets : '·'}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Staffing Recommendation by Hour */}
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-300">
              {t('Recomendación Inteligente de Apertura de Cajas (3 POS + 2 Autocobro)', 'Smart Lane Opening Schedule (3 POS + 2 Self-Checkout)')}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {data.trafficStaffing.staffingSchedule.map((slot: any) => (
                <div
                  key={slot.hour}
                  className={`rounded-xl border p-3 text-xs space-y-1.5 ${
                    slot.status === 'PEAK'
                      ? 'bg-rose-950/25 border-rose-500/40'
                      : slot.status === 'MODERATE'
                        ? 'bg-amber-950/20 border-amber-500/35'
                        : 'bg-slate-950/75 border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-black text-white">{slot.label}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-black ${
                        slot.status === 'PEAK'
                          ? 'bg-rose-500 text-white'
                          : slot.status === 'MODERATE'
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {slot.status}
                    </span>
                  </div>
                  <div className="text-slate-300">
                    <strong>{slot.recommendedRegisters}</strong> POS + <strong>{slot.recommendedSco}</strong> SCO
                  </div>
                  <div className="text-[11px] text-slate-400 flex justify-between">
                    <span>{slot.tickets} tks ({formatUsd(slot.revenue)})</span>
                    <span className="text-emerald-400 font-bold">{formatUsd(slot.estHourlyLaborCost)}/h</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== 3. LOSS PREVENTION & ANTI-FRAUD RADAR ==================== */}
      {view === 'fraud' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <div className="text-[11px] font-bold uppercase text-slate-400">{t('Personal Riesgo Alto', 'High-Risk Profiles')}</div>
              <div className="text-2xl font-black text-rose-400 mt-1">{data.lossPrevention.summary.highRiskStaff}</div>
            </div>
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <div className="text-[11px] font-bold uppercase text-slate-400">{t('Overrides Manager', 'Manager Overrides')}</div>
              <div className="text-2xl font-black text-amber-400 mt-1">{data.lossPrevention.summary.totalOverrides}</div>
              <div className="text-[11px] text-slate-500">{formatUsd(data.lossPrevention.summary.totalOverrideUsd)}</div>
            </div>
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <div className="text-[11px] font-bold uppercase text-slate-400">{t('Variación Arqueos', 'Cash Drawer Variance')}</div>
              <div className="text-2xl font-black text-sky-400 mt-1">
                {formatUsd(data.lossPrevention.summary.totalCashVarianceUsd)}
              </div>
            </div>
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <div className="text-[11px] font-bold uppercase text-slate-400">{t('Sospecha de Robo', 'Suspected Theft')}</div>
              <div className="text-2xl font-black text-rose-400 mt-1">
                {formatUsd(data.lossPrevention.summary.theftShrinkageUsd)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Risk Score by Staff */}
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-300">
                {t('Score de Riesgo por Cajero / Operador', 'Risk Score by Cashier / Operator')}
              </h3>
              <div className="space-y-2">
                {data.lossPrevention.cashierRiskProfiles.map((c: any) => (
                  <div key={c.userId} className="rounded-xl bg-slate-950/75 border border-slate-800 p-3 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="font-black text-white">{c.name}</span>
                        <span className="ml-2 text-[10px] text-slate-400 uppercase">{c.role}</span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-lg font-black text-[10px] ${
                          c.riskLevel === 'HIGH'
                            ? 'bg-rose-500/25 text-rose-300'
                            : c.riskLevel === 'MEDIUM'
                              ? 'bg-amber-500/25 text-amber-300'
                              : 'bg-emerald-500/20 text-emerald-300'
                        }`}
                      >
                        SCORE {c.riskScore}/100 • {c.riskLevel}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-3 text-[11px] text-slate-400">
                      <span>{t('Ventas:', 'Sales:')} <strong className="text-white">{c.salesCount}</strong></span>
                      <span>Voids: <strong className="text-rose-300">{c.voidedSales + c.voidedItems}</strong> ({c.voidRatePct}%)</span>
                      <span>Overrides: <strong className="text-amber-300">{c.approvalsRequested}</strong> ({formatUsd(c.overrideAmountUsd)})</span>
                      <span>{t('Arqueo ±:', 'Drawer ±:')} <strong className="text-sky-300">{formatUsd(c.cashVarianceUsd)}</strong></span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Flagged Audit Events */}
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-300">
                {t('Eventos Críticos Auditados (Overrides, Cajón y Faltantes)', 'Flagged Audit Events (Overrides, Drawer Opens & Shortages)')}
              </h3>
              <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                {data.lossPrevention.flaggedEvents.map((ev: any) => (
                  <div key={ev.id} className="rounded-xl bg-slate-950/75 border border-slate-800 p-2.5 text-xs flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 font-mono text-[10px] font-bold">
                          {ev.type}
                        </span>
                        <span className="font-bold text-white">{ev.actor}</span>
                        <span className="text-[10px] text-slate-400">({ev.terminal})</span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{ev.reason}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-black text-amber-300">{formatUsd(ev.amountImpact)}</div>
                      <div className="text-[10px] text-slate-500">{new Date(ev.createdAt).toLocaleDateString()}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== 4. MARKET BASKET ANALYSIS ==================== */}
      {view === 'basket' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-white">
                {t('Análisis de Canasta (Market Basket — Qué se Compra Junto)', 'Market Basket Analysis — Frequently Bought Together')}
              </h3>
              <p className="text-xs text-slate-400">
                {data.marketBasket.totalBasketsAnalyzed}{' '}
                {t('canastas multi-producto analizadas (POS + Online).', 'multi-item baskets analyzed (POS + Online).')}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {data.marketBasket.pairs.map((p: any) => (
              <div key={p.pairKey} className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-2xl">{p.productA.emoji}</span>
                    <span className="text-slate-500 font-black">+</span>
                    <span className="text-2xl">{p.productB.emoji}</span>
                    <div className="min-w-0">
                      <div className="font-black text-white truncate">
                        {lang === 'es' ? p.productA.nameEs : p.productA.nameEn}
                      </div>
                      <div className="font-bold text-indigo-300 truncate">
                        + {lang === 'es' ? p.productB.nameEs : p.productB.nameEn}
                      </div>
                    </div>
                  </div>
                  <span className="px-2 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 font-black text-[11px] shrink-0">
                    Lift {p.lift}×
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-950/75 border border-slate-800 p-2.5 text-center">
                  <div>
                    <div className="text-[10px] text-slate-400">{t('Juntos', 'Co-Bought')}</div>
                    <div className="font-black text-white">{p.coOccurrences}×</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">{t('Confianza', 'Confidence')}</div>
                    <div className="font-black text-amber-300">{p.confidencePct}%</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">{t('Combo (-10%)', 'Combo (-10%)')}</div>
                    <div className="font-black text-emerald-400">{formatUsd(p.suggestedBundlePrice)}</div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-400">
                    📍 {lang === 'es' ? p.placementTipEs : p.placementTipEn}
                  </span>
                  {!readOnly && (
                    <button
                      type="button"
                      disabled={busyKey === `combo-${p.pairKey}`}
                      onClick={() => handleCreateCombo(p)}
                      className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black text-[11px] flex items-center gap-1 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {t('Crear Oferta Combo', 'Launch Combo Deal')}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ==================== 5. SUPPLIER SCORECARD ==================== */}
      {view === 'suppliers' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <div className="text-[11px] font-bold uppercase text-slate-400">{t('Score Promedio', 'Avg Supplier Score')}</div>
              <div className="text-2xl font-black text-emerald-400 mt-1">{data.supplierScorecard.summary.avgScore}/100</div>
            </div>
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <div className="text-[11px] font-bold uppercase text-slate-400">{t('Proveedores Evaluados', 'Evaluated Suppliers')}</div>
              <div className="text-2xl font-black text-white mt-1">{data.supplierScorecard.summary.supplierCount}</div>
            </div>
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <div className="text-[11px] font-bold uppercase text-slate-400">{t('RMAs Recuperados', 'Recovered RMAs')}</div>
              <div className="text-2xl font-black text-sky-400 mt-1">
                {formatUsd(data.supplierScorecard.summary.totalRecoveredRmaUsd)}
              </div>
            </div>
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <div className="text-[11px] font-bold uppercase text-slate-400">{t('RMAs Por Cobrar', 'Pending RMA Credits')}</div>
              <div className="text-2xl font-black text-amber-400 mt-1">
                {formatUsd(data.supplierScorecard.summary.totalPendingRmaUsd)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {data.supplierScorecard.suppliers.map((s: any) => (
              <div key={s.supplierId} className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">{s.code}</span>
                      <span className="font-black text-white text-sm">{s.name}</span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {s.category} • {s.paymentTerms} • Lead {s.leadTimeDays}d
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`px-2.5 py-1 rounded-xl font-black text-xs ${
                        s.grade === 'A'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : s.grade === 'B'
                            ? 'bg-sky-500/20 text-sky-300'
                            : 'bg-rose-500/25 text-rose-300'
                      }`}
                    >
                      Grade {s.grade} ({s.score})
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-xl bg-slate-950/75 border border-slate-800 p-2.5">
                  <div>
                    <div className="text-[10px] text-slate-400">{t('Exact. Andén', 'Dock Acc.')}</div>
                    <div className="font-black text-emerald-400">{s.dockAccuracyPct}%</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">{t('Puntualidad', 'On-Time')}</div>
                    <div className="font-black text-sky-400">{s.onTimePct}%</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">{t('Tasa Defectos', 'Defect Rate')}</div>
                    <div className={`font-black ${s.defectRatePct > 5 ? 'text-rose-400' : 'text-white'}`}>{s.defectRatePct}%</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">{t('Compras PO', 'PO Spend')}</div>
                    <div className="font-black text-amber-300">{formatUsd(s.totalSpend)}</div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-300">💡 {lang === 'es' ? s.recommendationEs : s.recommendationEn}</span>
                  {s.overdueBillsCount > 0 && (
                    <span className="text-rose-400 font-bold flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5" /> {s.overdueBillsCount} {t('facturas vencidas', 'overdue bills')}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ==================== 6. CUSTOMER RFM & PROMO ROI ==================== */}
      {view === 'rfm' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <div className="text-[11px] font-bold uppercase text-slate-400">{t('Clientes Registrados', 'Registered Customers')}</div>
              <div className="text-2xl font-black text-white mt-1">{data.rfmPromoRoi.summary.totalRegistered}</div>
            </div>
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <div className="text-[11px] font-bold uppercase text-slate-400">VIP Champions</div>
              <div className="text-2xl font-black text-emerald-400 mt-1">{data.rfmPromoRoi.summary.vipCount}</div>
            </div>
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <div className="text-[11px] font-bold uppercase text-slate-400">{t('En Riesgo / Inactivos', 'At Risk / Hibernating')}</div>
              <div className="text-2xl font-black text-rose-400 mt-1">{data.rfmPromoRoi.summary.atRiskCount}</div>
            </div>
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <div className="text-[11px] font-bold uppercase text-slate-400">{t('Valor de Vida (LTV)', 'Total Member LTV')}</div>
              <div className="text-2xl font-black text-amber-400 mt-1">{formatUsd(data.rfmPromoRoi.summary.totalLtv)}</div>
            </div>
          </div>

          {/* Customer RFM Cards */}
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-300">
              {t('Segmentación RFM (Recencia, Frecuencia, Monto) + Reactivación 1-Clic', 'Customer RFM Segmentation + 1-Click Reactivation')}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {data.rfmPromoRoi.customers.map((c: any) => (
                <div key={c.userId} className="rounded-xl bg-slate-950/75 border border-slate-800 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-black text-white">{c.name}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-black ${
                          c.segment === 'VIP_CHAMPION'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : c.segment === 'LOYAL_ACTIVE'
                              ? 'bg-sky-500/20 text-sky-300'
                              : 'bg-rose-500/25 text-rose-300'
                        }`}
                      >
                        {c.segment}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {c.email} • {c.loyaltyTier} ({c.loyaltyPoints} pts)
                    </div>
                    <div className="text-[11px] text-slate-300 mt-1">
                      R: <strong>{c.recencyDays}d</strong> • F: <strong>{c.frequency}×</strong> • M:{' '}
                      <strong className="text-emerald-400">{formatUsd(c.monetaryLtv)}</strong>
                    </div>
                  </div>
                  {!readOnly && (
                    <button
                      type="button"
                      disabled={busyKey === `react-${c.userId}`}
                      onClick={() => handleReactivate(c.userId, c.name)}
                      className="px-3 py-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-50 text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      {t('Enviar Cupón -15%', 'Email -15% Coupon')}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Promo & Coupon ROI */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-2.5">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-300">
                {t('ROI Real de Campañas y Ofertas Semanales', 'Weekly Ad & Offer Campaign ROI')}
              </h3>
              {data.rfmPromoRoi.promoRoi.map((p: any) => (
                <div key={p.id} className="rounded-xl bg-slate-950/75 border border-slate-800 p-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[9px] font-black mr-1.5">
                      {p.badgeText}
                    </span>
                    <span className="font-bold text-white">{lang === 'es' ? p.titleEs : p.titleEn}</span>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {t('Venta:', 'Rev:')} {formatUsd(p.promoRevenue)} • {t('Costo Desc.:', 'Disc Cost:')} {formatUsd(p.discountCost)}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className={`font-black ${p.roiPct >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      ROI {p.roiPct}%
                    </div>
                    <div className="text-[10px] text-slate-400">{formatUsd(p.netContribution)} net</div>
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-2.5">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-300">
                {t('Tasa de Redención de Cupones Digitales', 'Digital Coupon Redemption Rate')}
              </h3>
              {data.rfmPromoRoi.couponPerformance.map((cp: any) => (
                <div key={cp.id} className="rounded-xl bg-slate-950/75 border border-slate-800 p-2.5 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-mono font-black text-indigo-300 mr-2">{cp.code}</span>
                    <span className="text-white font-bold">{lang === 'es' ? cp.titleEs : cp.titleEn}</span>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-black text-emerald-400">{cp.redemptionRatePct}%</div>
                    <div className="text-[10px] text-slate-400">
                      {cp.usedCount}/{cp.clippedCount} {t('canjeados', 'used')}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== 7. OMNICHANNEL, STANDS & TEXAS TAX / SNAP ==================== */}
      {view === 'omni' && (
        <div className="space-y-4">
          {/* Omnichannel Profitability */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {data.omnichannelTax.channels.map((ch: any) => (
              <div key={ch.key} className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-2 text-xs">
                <div className="font-black text-white">{lang === 'es' ? ch.labelEs : ch.labelEn}</div>
                <div className="text-2xl font-black text-emerald-400">{formatUsd(ch.revenue)}</div>
                <div className="space-y-1 text-[11px] text-slate-400 border-t border-slate-800 pt-2">
                  <div className="flex justify-between">
                    <span>{t('Pedidos / Tickets:', 'Orders / Tickets:')}</span>
                    <strong className="text-white">{ch.orders}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>{t('Ticket Promedio:', 'Avg Ticket:')}</span>
                    <strong className="text-sky-300">{formatUsd(ch.avgTicket)}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>{t('Costo Operativo Est.:', 'Est. Ops Cost:')}</span>
                    <strong className="text-rose-300">-{formatUsd(ch.estOpsCost)}</strong>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-slate-800/70">
                    <span>{t('Contribución Neta:', 'Net Contribution:')}</span>
                    <strong className={ch.netContribution >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                      {formatUsd(ch.netContribution)} ({ch.netMarginPct}%)
                    </strong>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Texas Sales Tax & EBT/SNAP Filing Summary */}
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3 text-xs">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-300">
                🇺🇸 {t('Resumen Fiscal Texas (Sales Tax 8.25% vs. EBT/SNAP y Wallets)', 'Texas Sales Tax (8.25%) vs. EBT/SNAP & Digital Wallets Summary')}
              </h3>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3">
                  <div className="text-[10px] text-slate-400">{t('Ventas Gravables (8.25%)', 'Taxable Sales (8.25%)')}</div>
                  <div className="text-lg font-black text-white">{formatUsd(data.omnichannelTax.texasTaxSummary.taxableSalesNet)}</div>
                </div>
                <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3">
                  <div className="text-[10px] text-slate-400">{t('Alimentos Exentos (0%)', 'Tax-Exempt Groceries (0%)')}</div>
                  <div className="text-lg font-black text-emerald-400">{formatUsd(data.omnichannelTax.texasTaxSummary.taxExemptGroceryNet)}</div>
                </div>
                <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3">
                  <div className="text-[10px] text-slate-400">{t('Sales Tax Recaudado', 'Sales Tax Collected')}</div>
                  <div className="text-lg font-black text-amber-400">{formatUsd(data.omnichannelTax.texasTaxSummary.totalSalesTaxCollected)}</div>
                </div>
                <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3">
                  <div className="text-[10px] text-slate-400">EBT / SNAP {t('Cobrado', 'Tendered')}</div>
                  <div className="text-lg font-black text-sky-400">{formatUsd(data.omnichannelTax.texasTaxSummary.snapPaymentsTotal)}</div>
                </div>
                <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3">
                  <div className="text-[10px] text-slate-400">Apple / Google Pay / PayPal</div>
                  <div className="text-lg font-black text-indigo-300">{formatUsd(data.omnichannelTax.texasTaxSummary.digitalWalletTotal)}</div>
                </div>
                <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3">
                  <div className="text-[10px] text-slate-400">{t('Ventas a MSI (0% APR)', '0% APR Installments')}</div>
                  <div className="text-lg font-black text-violet-300">{formatUsd(data.omnichannelTax.texasTaxSummary.msiPaymentsTotal)}</div>
                </div>
              </div>
              <div className="text-[11px] text-slate-400">
                {t('Online SLA:', 'Online SLA:')} {data.omnichannelTax.onlineSla.deliveredCount}/
                {data.omnichannelTax.onlineSla.totalOnlineOrders} {t('entregados', 'delivered')} •{' '}
                {t('Sustituciones:', 'Substitutions:')} {data.omnichannelTax.onlineSla.substitutionRatePct}% •{' '}
                {t('Facturas emitidas:', 'Invoices:')} {data.omnichannelTax.texasTaxSummary.invoicesIssued}
              </div>
            </div>

            {/* Stands Rental ROI */}
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-300">
                  {t('Ingresos por Renta de Stands / Cabeceras', 'Stand & Endcap Rental Income ROI')}
                </h3>
                <span className="font-black text-emerald-400">
                  {formatUsd(data.omnichannelTax.stands.totalMonthlyRent)}/mo ({formatUsd(data.omnichannelTax.stands.annualizedRent)}/yr)
                </span>
              </div>
              <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
                {data.omnichannelTax.stands.items.map((st: any) => (
                  <div key={st.id} className="rounded-xl bg-slate-950/75 border border-slate-800 p-2.5 flex items-center justify-between gap-2">
                    <div>
                      <span className="font-mono text-[10px] text-amber-300 mr-1.5">{st.code}</span>
                      <span className="font-bold text-white">{lang === 'es' ? st.nameEs : st.nameEn}</span>
                      <div className="text-[10px] text-slate-400">
                        {st.rentedByBrand || t('Uso interno tienda', 'Store own use')} • {t('Llenado:', 'Fill:')} {st.fillLevelPct}%
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-black text-emerald-400">{formatUsd(st.monthlyRentUsd)}/mo</div>
                      <div className="text-[10px] text-slate-500">{st.deptCode}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
