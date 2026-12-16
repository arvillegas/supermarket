import { useEffect, useState } from 'react';
import {
  BarChart3,
  Download,
  TrendingUp,
  TrendingDown,
  DollarSign,
  Receipt,
  CreditCard,
  Users,
  Flame,
  Snowflake,
  Sparkles,
  CalendarClock,
  AlertTriangle,
} from 'lucide-react';
import { formatUsd } from '@supermercado/shared';
import { apiGet, apiPost } from '../../lib/api';
import { useI18n } from '../../lib/i18n';

export function SalesReportsPanel({ readOnly = false }: { readOnly?: boolean }) {
  const { lang, t } = useI18n();
  const [range, setRange] = useState<'day' | 'week' | 'month'>('month');
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [promoMsg, setPromoMsg] = useState<string | null>(null);

  const loadReport = (r = range) => {
    setLoading(true);
    apiGet(`/reports/sales?range=${r}`)
      .then(setReport)
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadReport(range);
  }, [range]);

  const handleApplySlowMoverPromo = async (productId: string, name: string) => {
    await apiPost(`/products/${productId}/clearance`, { discountPct: 20 });
    setPromoMsg(
      t(
        `🏷️ Promo -20% activada en "${name}" para acelerar rotación en cajas, kioscos y tienda online.`,
        `🏷️ -20% Promo activated on "${name}" across POS, Kiosks, and Online Shop to boost sell-through.`,
      ),
    );
    setTimeout(() => setPromoMsg(null), 5000);
    loadReport(range);
  };

  const exportCsv = () => {
    if (!report) return;
    const rows = [
      ['SECTION', 'CODE/SKU', 'NAME', 'REVENUE USD', 'PROFIT USD', 'UNITS / PROJ 30D', 'NOTES'],
      ...report.byDepartment.map((d: any) => [
        'DEPARTMENT',
        d.code,
        lang === 'es' ? d.nameEs : d.nameEn,
        d.revenue.toFixed(2),
        d.profit.toFixed(2),
        d.units,
        `${d.marginPct}% margin | ${d.sharePct}% share`,
      ]),
      ...report.topProducts.map((p: any) => [
        'BEST_SELLER',
        p.sku,
        lang === 'es' ? p.nameEs : p.nameEn,
        p.revenue.toFixed(2),
        p.profit.toFixed(2),
        p.units,
        `Velocity ${p.dailyVelocity}/day`,
      ]),
      ...report.leastSoldProducts.map((p: any) => [
        'SLOW_MOVER',
        p.sku,
        lang === 'es' ? p.nameEs : p.nameEn,
        p.revenue.toFixed(2),
        p.profit.toFixed(2),
        p.units,
        `Stock ${p.totalStock} (${formatUsd(p.stockValueUsd)} tied up)`,
      ]),
      [
        'FORECAST',
        'NEXT_7_DAYS',
        'Projected 7-Day Sales',
        report.forecast.projectedNext7Days.toFixed(2),
        '',
        '',
        `Trend ${report.forecast.trendPct}%`,
      ],
      [
        'FORECAST',
        'NEXT_30_DAYS',
        'Projected 30-Day Sales',
        report.forecast.projectedNext30Days.toFixed(2),
        report.forecast.projectedNext30Profit.toFixed(2),
        '',
        `Daily Avg 7d: ${formatUsd(report.forecast.dailyAvgLast7)}`,
      ],
    ];
    const csv = rows.map((r) => r.map((c: any) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `freshmarket-analytics-${range}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const maxDeptRev = Math.max(1, ...(report?.byDepartment?.map((d: any) => d.revenue) || [1]));
  const maxTimelineRev = Math.max(1, ...(report?.timeline?.map((x: any) => x.revenue) || [1]));
  const maxForecastRev = Math.max(
    1,
    ...(report?.forecast?.dailyForecast?.map((x: any) => x.highEstimate) || [1]),
  );

  return (
    <div className="space-y-5">
      {/* Range Selector & Export */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-black text-white flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-emerald-400" />
            {t('Reportes de Ventas, Proyecciones y Rotación de Productos', 'Sales Reports, Forecast & Product Velocity')}
          </h2>
          <p className="text-xs text-slate-400">
            {t(
              'Ventas por departamento (día/semana/mes), proyecciones a 7 y 30 días, productos más vendidos y menos vendidos.',
              'Sales by department (day/week/month), 7 & 30-day revenue forecast, best sellers, and slow-moving products.',
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl bg-slate-950 p-1 border border-slate-800">
            {(
              [
                { id: 'day', label: t('Hoy (Día)', 'Today (Day)') },
                { id: 'week', label: t('7 Días (Semana)', '7 Days (Week)') },
                { id: 'month', label: t('30 Días (Mes)', '30 Days (Month)') },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                onClick={() => setRange(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  range === opt.id ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            onClick={exportCsv}
            disabled={!report}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" /> CSV
          </button>
        </div>
      </div>

      {promoMsg && (
        <div className="rounded-xl bg-amber-500/15 border border-amber-500/40 px-4 py-2.5 text-xs font-semibold text-amber-200">
          {promoMsg}
        </div>
      )}

      {loading || !report ? (
        <div className="p-10 text-center text-xs text-slate-400">Loading sales analytics...</div>
      ) : (
        <>
          {/* Executive KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <div className="text-[11px] text-slate-400 flex items-center gap-1">
                <DollarSign className="w-3.5 h-3.5 text-emerald-400" /> {t('Ventas Totales', 'Gross Revenue')}
              </div>
              <div className="text-xl font-black text-emerald-400 mt-1">{formatUsd(report.summary.totalRevenue)}</div>
              <div className="text-[10px] text-slate-500">Tax: {formatUsd(report.summary.totalTax)}</div>
            </div>
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <div className="text-[11px] text-slate-400 flex items-center gap-1">
                <TrendingUp className="w-3.5 h-3.5 text-sky-400" /> {t('Ganancia Bruta', 'Gross Profit')}
              </div>
              <div className="text-xl font-black text-white mt-1">{formatUsd(report.summary.grossProfit)}</div>
              <div className="text-[10px] text-sky-300 font-bold">Margin: {report.summary.grossMarginPct}%</div>
            </div>
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <div className="text-[11px] text-slate-400 flex items-center gap-1">
                <Receipt className="w-3.5 h-3.5 text-amber-400" /> {t('Tickets', 'Receipts')}
              </div>
              <div className="text-xl font-black text-white mt-1">{report.summary.ticketCount}</div>
              <div className="text-[10px] text-slate-400">Avg: {formatUsd(report.summary.avgTicket)}</div>
            </div>
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <div className="text-[11px] text-slate-400">{t('Unidades / lb Vendidas', 'Units / lb Sold')}</div>
              <div className="text-xl font-black text-white mt-1">{report.summary.totalUnits}</div>
              <div className="text-[10px] text-slate-500">{t('Todos los deptos', 'All departments')}</div>
            </div>
            <div className="col-span-2 lg:col-span-1 rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <div className="text-[11px] text-slate-400">{t('Depto Líder', 'Top Department')}</div>
              <div className="text-base font-black text-amber-300 mt-1 truncate">
                {report.byDepartment[0]
                  ? lang === 'es'
                    ? report.byDepartment[0].nameEs
                    : report.byDepartment[0].nameEn
                  : '—'}
              </div>
              <div className="text-[10px] text-slate-400">
                {report.byDepartment[0] ? `${formatUsd(report.byDepartment[0].revenue)} (${report.byDepartment[0].sharePct}%)` : ''}
              </div>
            </div>
          </div>

          {/* SALES PROJECTIONS & FORECAST ENGINE */}
          {report.forecast && (
            <div className="rounded-2xl bg-gradient-to-br from-indigo-950/50 via-slate-900 to-slate-900 border border-indigo-500/40 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-black text-white flex items-center gap-2">
                    <CalendarClock className="w-4 h-4 text-indigo-400" />
                    {t('Análisis de Proyecciones de Ventas (Modelo Tendencia + Estacionalidad Fin de Semana)', 'Sales Forecast & Projections (Trend + Weekend Uplift Model)')}
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {t(
                      'Calculado con promedio móvil ponderado (7d vs 30d) y ajuste de tráfico de fin de semana (+15%).',
                      'Calculated from weighted 7d/30d moving average with weekend grocery traffic adjustment (+15%).',
                    )}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-black ${
                    report.forecast.trendPct >= 0
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                  }`}
                >
                  {report.forecast.trendPct >= 0 ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                  {t('Tendencia Semanal', 'Weekly Trend')}: {report.forecast.trendPct >= 0 ? '+' : ''}
                  {report.forecast.trendPct}%
                </span>
              </div>

              {/* Forecast KPI Row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl bg-slate-950/80 border border-indigo-500/30 p-3.5">
                  <div className="text-[11px] text-indigo-300 font-semibold">
                    {t('Proyección Próximos 7 Días', 'Projected Next 7 Days')}
                  </div>
                  <div className="text-2xl font-black text-white mt-0.5">
                    {formatUsd(report.forecast.projectedNext7Days)}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {t('Prom. diario reciente', 'Recent 7d daily avg')}: {formatUsd(report.forecast.dailyAvgLast7)}/day
                  </div>
                </div>

                <div className="rounded-xl bg-slate-950/80 border border-indigo-500/30 p-3.5">
                  <div className="text-[11px] text-indigo-300 font-semibold">
                    {t('Proyección Próximos 30 Días', 'Projected Next 30 Days')}
                  </div>
                  <div className="text-2xl font-black text-emerald-400 mt-0.5">
                    {formatUsd(report.forecast.projectedNext30Days)}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {t('Base diaria 30d', '30d baseline')}: {formatUsd(report.forecast.dailyAvg30)}/day
                  </div>
                </div>

                <div className="rounded-xl bg-slate-950/80 border border-indigo-500/30 p-3.5">
                  <div className="text-[11px] text-indigo-300 font-semibold">
                    {t('Utilidad Bruta Proyectada (30d)', 'Projected 30-Day Gross Profit')}
                  </div>
                  <div className="text-2xl font-black text-sky-300 mt-0.5">
                    {formatUsd(report.forecast.projectedNext30Profit)}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {t('Basado en margen real del mes', 'Based on trailing 30d gross margin')}
                  </div>
                </div>
              </div>

              {/* Next 7 Days Forecast Bar Chart + Stockout Risk */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-7 rounded-xl bg-slate-950/70 border border-slate-800 p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-white">{t('Pronóstico Diario (Próximos 7 Días)', '7-Day Daily Revenue Forecast')}</span>
                    <span className="text-[10px] text-indigo-300">🟣 {t('Fin de semana (+15%)', 'Weekend peak (+15%)')}</span>
                  </div>
                  <div className="grid grid-cols-7 gap-2 pt-3 items-end h-36">
                    {report.forecast.dailyForecast.map((day: any) => {
                      const hPct = Math.max(18, Math.round((day.projectedRevenue / maxForecastRev) * 100));
                      return (
                        <div key={day.dateLabel} className="flex flex-col items-center gap-1 h-full justify-end">
                          <span className="text-[10px] font-bold text-slate-200 font-mono">
                            ${Math.round(day.projectedRevenue)}
                          </span>
                          <div className="w-full h-24 flex items-end">
                            <div
                              className={`w-full rounded-t-lg transition-all ${
                                day.isWeekend
                                  ? 'bg-gradient-to-t from-indigo-600 to-fuchsia-400'
                                  : 'bg-gradient-to-t from-sky-600 to-cyan-400'
                              }`}
                              style={{ height: `${hPct}%` }}
                              title={`${day.dateLabel}: ${formatUsd(day.projectedRevenue)} (Range ${formatUsd(day.lowEstimate)} - ${formatUsd(day.highEstimate)})`}
                            />
                          </div>
                          <span className="text-[9px] text-slate-400 font-mono text-center leading-tight">
                            {day.dateLabel}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Projected Stockout Risks based on current sales velocity */}
                <div className="lg:col-span-5 rounded-xl bg-slate-950/70 border border-slate-800 p-4 space-y-2.5">
                  <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" />
                    {t('Riesgo de Agotamiento (Días de Inventario)', 'Projected Stockout Risk (Days of Supply)')}
                  </div>
                  {report.forecast.stockoutRisks.length === 0 ? (
                    <div className="text-xs text-slate-400 py-4 text-center">
                      {t('Todos los productos rápidos tienen >14 días de inventario.', 'All fast-moving SKUs have >14 days of supply.')}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {report.forecast.stockoutRisks.map((p: any) => (
                        <div key={p.id} className="flex items-center justify-between text-xs bg-slate-900 rounded-lg px-3 py-2 border border-slate-800">
                          <div className="min-w-0 pr-2">
                            <div className="font-bold text-white truncate">
                              {p.emoji} {lang === 'es' ? p.nameEs : p.nameEn}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {p.dailyVelocity}/day • Stock: {p.totalStock}
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                              p.daysOfSupply <= 5
                                ? 'bg-rose-500/20 text-rose-300'
                                : 'bg-amber-500/20 text-amber-300'
                            }`}
                          >
                            {p.daysOfSupply}d left
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* BEST SELLERS vs LEAST SOLD PRODUCTS */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Most Sold / Best Sellers */}
            <div className="rounded-2xl bg-slate-900 border border-emerald-500/30 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-white flex items-center gap-2">
                  <Flame className="w-4 h-4 text-emerald-400" />
                  {t('Productos Más Vendidos (Top 8)', 'Best-Selling Products (Top 8)')}
                </h3>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 font-bold">
                  {t('Mayor Rotación', 'High Velocity')}
                </span>
              </div>
              <div className="space-y-2">
                {report.topProducts.map((p: any, idx: number) => (
                  <div
                    key={p.id}
                    className="rounded-xl bg-slate-950 border border-slate-800 p-3 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-black flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <span className="text-lg shrink-0">{p.emoji}</span>
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">{lang === 'es' ? p.nameEs : p.nameEn}</div>
                        <div className="text-[10px] text-slate-400">
                          {lang === 'es' ? p.deptNameEs : p.deptNameEn} • {p.units} u/lb ({p.dailyVelocity}/day)
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-black text-emerald-400">{formatUsd(p.revenue)}</div>
                      <div className="text-[10px] text-sky-300">+{formatUsd(p.profit)} profit</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Least Sold / Slow Movers */}
            <div className="rounded-2xl bg-slate-900 border border-amber-500/30 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-white flex items-center gap-2">
                  <Snowflake className="w-4 h-4 text-sky-400" />
                  {t('Productos Menos Vendidos (Baja Rotación)', 'Least-Sold / Slow-Moving Products')}
                </h3>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 font-bold">
                  {t('Oportunidad Promo', 'Promo Opportunity')}
                </span>
              </div>
              <div className="space-y-2">
                {report.leastSoldProducts.map((p: any) => (
                  <div
                    key={p.id}
                    className="rounded-xl bg-slate-950 border border-slate-800 p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span className="text-lg shrink-0">{p.emoji}</span>
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">{lang === 'es' ? p.nameEs : p.nameEn}</div>
                        <div className="text-[10px] text-slate-400">
                          {t('Vendido', 'Sold')}: <strong className={p.units === 0 ? 'text-rose-400' : 'text-amber-300'}>{p.units} u/lb</strong> ({formatUsd(p.revenue)}) • Stock: {p.totalStock} ({formatUsd(p.stockValueUsd)})
                        </div>
                      </div>
                    </div>

                    {p.promoType === 'CLEARANCE' ? (
                      <span className="px-2 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 text-[10px] font-bold shrink-0">
                        ✓ Promo Activa
                      </span>
                    ) : !readOnly ? (
                      <button
                        onClick={() => handleApplySlowMoverPromo(p.id, p.nameEn)}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-500/40 text-amber-200 text-[10px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3" /> {t('Promo -20%', '-20% Promo')}
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Historical Trend Bar Chart */}
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">
              {range === 'day'
                ? t('Tendencia Histórica de Ventas por Hora (Hoy)', 'Hourly Sales Trend (Today)')
                : range === 'week'
                  ? t('Tendencia Histórica Diaria (Últimos 7 Días)', 'Daily Sales Trend (Last 7 Days)')
                  : t('Tendencia Histórica Diaria (Últimos 30 Días)', 'Daily Sales Trend (Last 30 Days)')}
            </h3>
            <div className="h-44 flex items-end gap-1.5 overflow-x-auto pb-2 pt-4">
              {report.timeline.map((pt: any) => {
                const hPct = Math.max(8, Math.round((pt.revenue / maxTimelineRev) * 100));
                return (
                  <div key={pt.key} className="flex-1 min-w-[26px] flex flex-col items-center gap-1 group">
                    <div className="text-[9px] text-emerald-300 opacity-0 group-hover:opacity-100 font-mono transition-opacity">
                      ${Math.round(pt.revenue)}
                    </div>
                    <div className="w-full h-28 flex items-end">
                      <div
                        className="w-full rounded-t-md bg-gradient-to-t from-emerald-600 to-teal-400 hover:from-emerald-500 hover:to-teal-300 transition-all"
                        style={{ height: `${hPct}%` }}
                        title={`${pt.label}: ${formatUsd(pt.revenue)} (${pt.tickets} tickets)`}
                      />
                    </div>
                    <span className="text-[9px] text-slate-400 font-mono whitespace-nowrap">{pt.label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Sales By Department Breakdown + Payments + Cashiers */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-8 rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
              <h3 className="text-sm font-bold text-white">
                {t('Desglose por Departamento (Ingresos, Margen y Participación)', 'Sales by Department (Revenue, Margin & Share)')}
              </h3>
              <div className="space-y-3">
                {report.byDepartment.map((d: any) => {
                  const barW = Math.max(2, Math.round((d.revenue / maxDeptRev) * 100));
                  return (
                    <div key={d.departmentId} className="space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: d.color }} />
                          <span className="font-bold text-white">{lang === 'es' ? d.nameEs : d.nameEn}</span>
                          <span className="text-[10px] text-slate-500 font-mono">{d.code}</span>
                        </div>
                        <div className="flex items-center gap-3 text-[11px]">
                          <span className="text-slate-400">{d.units} u/lb</span>
                          <span className="text-sky-300 font-semibold">{d.marginPct}% mgn</span>
                          <span className="font-black text-emerald-400">{formatUsd(d.revenue)}</span>
                          <span className="w-10 text-right text-slate-400 font-mono">{d.sharePct}%</span>
                        </div>
                      </div>
                      <div className="h-2 rounded-full bg-slate-950 overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${barW}%`, backgroundColor: d.color }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-4 space-y-4">
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
                <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4 text-indigo-400" /> {t('Métodos de Pago', 'Payment Breakdown')}
                </h3>
                <div className="space-y-2 text-xs">
                  {report.byPaymentMethod.map((pm: any) => (
                    <div key={pm.method} className="flex justify-between items-center bg-slate-950 rounded-xl px-3 py-2 border border-slate-800">
                      <div>
                        <div className="font-bold text-white">{pm.method}</div>
                        <div className="text-[10px] text-slate-400">{pm.count} tx • {pm.sharePct}%</div>
                      </div>
                      <div className="font-black text-emerald-400">{formatUsd(pm.amount)}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
                <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-amber-400" /> {t('Ventas por Cajero', 'Cashier Performance')}
                </h3>
                <div className="space-y-2 text-xs">
                  {report.byCashier.map((c: any) => (
                    <div key={c.id} className="flex justify-between items-center bg-slate-950 rounded-xl px-3 py-2 border border-slate-800">
                      <div>
                        <div className="font-bold text-white">{c.name}</div>
                        <div className="text-[10px] text-slate-400">{c.tickets} tickets • Avg {formatUsd(c.avgTicket)}</div>
                      </div>
                      <div className="font-black text-amber-300">{formatUsd(c.revenue)}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
