import { useEffect, useState } from 'react';
import {
  Clock,
  DollarSign,
  Play,
  Coffee,
  LogOut,
  FileSpreadsheet,
  Printer,
  CheckCircle2,
  Download,
} from 'lucide-react';
import { formatUsd } from '@supermercado/shared';
import { apiGet, apiPatch, apiPost } from '../../lib/api';
import { useI18n } from '../../lib/i18n';

export function PayrollTimeClockPanel({
  readOnly = false,
  onNotify,
}: {
  readOnly?: boolean;
  onNotify: (msg: string) => void;
}) {
  const { t } = useI18n();
  const [clockData, setClockData] = useState<any>(null);
  const [payrollData, setPayrollData] = useState<any>(null);
  const [pinInput, setPinInput] = useState('');
  const [selectedStub, setSelectedStub] = useState<{ run: any; line: any } | null>(null);
  const [editingRate, setEditingRate] = useState<Record<string, string>>({});

  const loadAll = async () => {
    const [tc, pr] = await Promise.all([apiGet('/timeclock'), apiGet('/payroll/runs')]);
    setClockData(tc);
    setPayrollData(pr);
  };

  useEffect(() => {
    loadAll().catch(console.error);
  }, []);

  const punch = async (action: 'CLOCK_IN' | 'START_BREAK' | 'END_BREAK' | 'CLOCK_OUT', pinOverride?: string) => {
    const pinCode = (pinOverride ?? pinInput).trim();
    if (!pinCode) return;
    try {
      const res = await apiPost('/timeclock/punch', { pinCode, action });
      setPinInput('');
      onNotify(res.message);
      loadAll();
    } catch (err: any) {
      onNotify(`⚠️ ${err.message}`);
    }
  };

  const generatePayroll = async () => {
    const run = await apiPost('/payroll/runs/generate', {});
    onNotify(`💵 Biweekly US Payroll generated: ${run.periodLabel} — Net ${formatUsd(run.totalNet)} (${run.lines.length} employees)!`);
    loadAll();
  };

  const updateRunStatus = async (runId: string, status: 'APPROVED' | 'PAID') => {
    await apiPost(`/payroll/runs/${runId}/status`, { status });
    onNotify(`✅ Payroll run marked ${status}!`);
    loadAll();
  };

  const saveHourlyRate = async (userId: string) => {
    const val = Number(editingRate[userId]);
    if (!val) return;
    await apiPatch(`/payroll/rate/${userId}`, { hourlyRate: val });
    onNotify(`💰 Updated hourly rate to ${formatUsd(val)}/hr.`);
    loadAll();
  };

  const exportPayrollCsv = (run: any) => {
    const rows = [
      ['Employee', 'Role', 'Rate/hr', 'Reg Hrs', 'OT Hrs (1.5x)', 'Gross Pay', 'Fed Tax (12%)', 'Social Sec (6.2%)', 'Medicare (1.45%)', 'TX State (0%)', 'Net Pay'],
      ...run.lines.map((l: any) => [
        l.user.name,
        l.user.role,
        l.hourlyRate.toFixed(2),
        l.regularHours,
        l.overtimeHours,
        l.grossPay.toFixed(2),
        l.federalTax.toFixed(2),
        l.ficaSocialSecurity.toFixed(2),
        l.ficaMedicare.toFixed(2),
        '0.00',
        l.netPay.toFixed(2),
      ]),
    ];
    const csv = rows.map((r) => r.map((c: any) => `"${String(c)}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `freshmarket-payroll-${run.id.slice(-6)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!clockData || !payrollData) {
    return <div className="p-8 text-center text-xs text-slate-400">Loading Time Clock & US Payroll...</div>;
  }

  return (
    <div className="space-y-6">
      {/* SECTION 1: TIME CLOCK (RELOJ CHECADOR) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Live PIN Punch Terminal */}
        {!readOnly && (
          <div className="lg:col-span-4 rounded-2xl bg-slate-900 border border-emerald-500/30 p-5 space-y-3">
            <h2 className="text-sm font-black text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-emerald-400" />
              {t('Reloj Checador de Personal (PIN)', 'Staff Time Clock (PIN Punch)')}
            </h2>
            <p className="text-[11px] text-slate-400">
              {t('Usa el PIN de cualquier empleado (ej. 2222 Sarah, 1111 Carlos, 4444 Diego, 7001 Jorge).', 'Enter any staff PIN (e.g. 2222 Sarah, 1111 Carlos, 4444 Diego, 7001 Jorge).')}
            </p>
            <input
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="Staff PIN (e.g. 2222)"
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-center font-mono text-lg tracking-widest text-white"
            />
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button onClick={() => punch('CLOCK_IN')} className="py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-bold text-white flex items-center justify-center gap-1 cursor-pointer">
                <Play className="w-3.5 h-3.5" /> {t('Entrada', 'Clock In')}
              </button>
              <button onClick={() => punch('CLOCK_OUT')} className="py-2 rounded-xl bg-rose-600 hover:bg-rose-500 font-bold text-white flex items-center justify-center gap-1 cursor-pointer">
                <LogOut className="w-3.5 h-3.5" /> {t('Salida', 'Clock Out')}
              </button>
              <button onClick={() => punch('START_BREAK')} className="py-2 rounded-xl bg-amber-600 hover:bg-amber-500 font-bold text-white flex items-center justify-center gap-1 cursor-pointer">
                <Coffee className="w-3.5 h-3.5" /> {t('Iniciar Comida', 'Start Break')}
              </button>
              <button onClick={() => punch('END_BREAK')} className="py-2 rounded-xl bg-sky-600 hover:bg-sky-500 font-bold text-white flex items-center justify-center gap-1 cursor-pointer">
                <Play className="w-3.5 h-3.5" /> {t('Regresar', 'End Break')}
              </button>
            </div>
          </div>
        )}

        {/* Active On-Shift Board */}
        <div className={`${readOnly ? 'lg:col-span-12' : 'lg:col-span-8'} rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-black text-white">
              {t('Personal en Turno Ahora Mismo', 'Staff Currently On Shift')} ({clockData.activeCount})
            </h2>
            <span className="text-[11px] text-amber-300 font-semibold">
              ☕ {t('En descanso', 'On Break')}: {clockData.onBreakCount}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {clockData.activeEntries.map((e: any) => (
              <div key={e.id} className="rounded-xl bg-slate-950 border border-slate-800 p-3 flex items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-bold text-white">{e.user.name}</div>
                  <div className="text-[10px] text-slate-400">
                    {e.user.role} • In: {new Date(e.clockIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • {formatUsd(e.user.hourlyRate)}/hr
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      e.status === 'ON_BREAK' ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/20 text-emerald-300'
                    }`}
                  >
                    {e.status}
                  </span>
                  {!readOnly && (
                    <button
                      onClick={() => punch('CLOCK_OUT', e.user.pinCode)}
                      className="px-2 py-1 rounded bg-slate-800 hover:bg-rose-600 text-[10px] font-bold text-white cursor-pointer"
                    >
                      Out
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* SECTION 2: US PAYROLL ENGINE (TEXAS) */}
      <div className="rounded-2xl bg-gradient-to-r from-emerald-950/60 via-slate-900 to-slate-900 border border-emerald-500/40 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-black text-white flex items-center gap-2">
              <DollarSign className="w-5 h-5 text-emerald-400" />
              {t('Manejo de Nómina de Empleados (US Payroll — Texas)', 'Employee Payroll Management (US FLSA — Texas)')}
            </h2>
            <p className="text-[11px] text-slate-300 mt-0.5">{payrollData.taxInfo}</p>
          </div>
          {!readOnly && (
            <button
              onClick={generatePayroll}
              className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              {t('Calcular y Generar Nómina Quincenal', 'Run Biweekly Payroll Now')}
            </button>
          )}
        </div>

        {/* Staff Hourly Wage Quick Table */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2">
          {payrollData.staff.map((st: any) => (
            <div key={st.id} className="rounded-xl bg-slate-950/80 border border-slate-800 p-2.5 text-xs space-y-1">
              <div className="font-bold text-white truncate">{st.name}</div>
              <div className="text-[10px] text-slate-400">{st.role}</div>
              <div className="flex items-center gap-1 pt-1">
                <input
                  disabled={readOnly}
                  type="number"
                  step="0.5"
                  value={editingRate[st.id] ?? String(st.hourlyRate)}
                  onChange={(e) => setEditingRate({ ...editingRate, [st.id]: e.target.value })}
                  className="w-16 bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-[11px] text-emerald-300 font-mono"
                />
                <span className="text-[10px] text-slate-500">/hr</span>
                {!readOnly && editingRate[st.id] && Number(editingRate[st.id]) !== st.hourlyRate && (
                  <button
                    onClick={() => saveHourlyRate(st.id)}
                    className="ml-auto px-1.5 py-0.5 rounded bg-emerald-600 text-[10px] font-bold text-white cursor-pointer"
                  >
                    ✓
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Payroll Runs History & Per-Employee Pay Stubs */}
      {payrollData.runs.length === 0 ? (
        <div className="rounded-2xl bg-slate-900 border border-dashed border-slate-700 p-8 text-center text-xs text-slate-400">
          {t(
            'Haz clic en "Calcular y Generar Nómina Quincenal" arriba para procesar automáticamente las horas del Reloj Checador con Overtime 1.5× e impuestos US/FICA.',
            'Click "Run Biweekly Payroll Now" above to automatically compute Time Clock hours, 1.5× FLSA overtime, and US/FICA withholdings.',
          )}
        </div>
      ) : (
        payrollData.runs.map((run: any) => (
          <div key={run.id} className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-black text-white text-base">{run.periodLabel}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                      run.status === 'PAID'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : run.status === 'APPROVED'
                          ? 'bg-sky-500/20 text-sky-300'
                          : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {run.status}
                  </span>
                </div>
                <div className="text-xs text-slate-400 mt-1 flex flex-wrap gap-4">
                  <span>Gross: <strong className="text-white">{formatUsd(run.totalGross)}</strong></span>
                  <span>US Taxes (Fed+FICA): <strong className="text-rose-300">-{formatUsd(run.totalTaxes)}</strong></span>
                  <span>Net Payroll: <strong className="text-emerald-400">{formatUsd(run.totalNet)}</strong></span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => exportPayrollCsv(run)}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-400" /> CSV
                </button>
                {!readOnly && run.status === 'DRAFT' && (
                  <button
                    onClick={() => updateRunStatus(run.id, 'APPROVED')}
                    className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white cursor-pointer"
                  >
                    {t('Aprobar Nómina', 'Approve Payroll')}
                  </button>
                )}
                {!readOnly && run.status !== 'PAID' && (
                  <button
                    onClick={() => updateRunStatus(run.id, 'PAID')}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> {t('Marcar Pagada (ACH)', 'Mark Paid (Direct Deposit)')}
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {run.lines.map((line: any) => (
                <div key={line.id} className="rounded-xl bg-slate-950 border border-slate-800 p-3 text-xs space-y-1.5">
                  <div className="flex justify-between items-start">
                    <div>
                      <div className="font-bold text-white">{line.user.name}</div>
                      <div className="text-[10px] text-slate-400">
                        {line.user.role} • {formatUsd(line.hourlyRate)}/hr
                      </div>
                    </div>
                    <button
                      onClick={() => setSelectedStub({ run, line })}
                      className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-emerald-300 cursor-pointer"
                    >
                      Pay Stub
                    </button>
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-400">
                    <span>Reg: {line.regularHours}h • OT(1.5×): {line.overtimeHours}h</span>
                    <span>Gross: {formatUsd(line.grossPay)}</span>
                  </div>
                  <div className="flex justify-between items-center pt-1 border-t border-slate-800">
                    <span className="text-[10px] text-rose-300">
                      Tax: -{formatUsd(line.federalTax + line.ficaSocialSecurity + line.ficaMedicare)}
                    </span>
                    <span className="font-black text-emerald-400 text-sm">Net: {formatUsd(line.netPay)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))
      )}

      {/* PRINTABLE US PAY STUB MODAL */}
      {selectedStub && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-white text-slate-900 rounded-2xl max-w-md w-full p-6 space-y-4 text-xs shadow-2xl">
            <div className="flex justify-between items-start border-b border-slate-200 pb-3">
              <div>
                <div className="font-black text-base">FRESHMARKET USA LLC — PAY STUB</div>
                <div className="text-slate-500">Austin, TX • {selectedStub.run.periodLabel}</div>
              </div>
              <button onClick={() => setSelectedStub(null)} className="text-slate-400 hover:text-slate-900 cursor-pointer">✕</button>
            </div>
            <div className="space-y-1">
              <div><strong>Employee:</strong> {selectedStub.line.user.name} ({selectedStub.line.user.role})</div>
              <div><strong>Hourly Rate:</strong> {formatUsd(selectedStub.line.hourlyRate)}/hr</div>
            </div>
            <div className="border-t border-b border-slate-200 py-2 space-y-1">
              <div className="flex justify-between"><span>Regular Earnings ({selectedStub.line.regularHours}h)</span><span>{formatUsd(selectedStub.line.regularPay)}</span></div>
              <div className="flex justify-between"><span>Overtime Earnings 1.5× ({selectedStub.line.overtimeHours}h)</span><span>{formatUsd(selectedStub.line.overtimePay)}</span></div>
              <div className="flex justify-between font-bold pt-1"><span>GROSS PAY</span><span>{formatUsd(selectedStub.line.grossPay)}</span></div>
            </div>
            <div className="space-y-1 text-rose-700">
              <div className="flex justify-between"><span>Federal Income Tax (12%)</span><span>-{formatUsd(selectedStub.line.federalTax)}</span></div>
              <div className="flex justify-between"><span>FICA Social Security (6.2%)</span><span>-{formatUsd(selectedStub.line.ficaSocialSecurity)}</span></div>
              <div className="flex justify-between"><span>FICA Medicare (1.45%)</span><span>-{formatUsd(selectedStub.line.ficaMedicare)}</span></div>
              <div className="flex justify-between text-slate-500"><span>Texas State Income Tax (0%)</span><span>$0.00</span></div>
            </div>
            <div className="flex justify-between items-center pt-2 border-t-2 border-slate-900 font-black text-lg text-emerald-700">
              <span>NET PAY (DIRECT DEPOSIT)</span>
              <span>{formatUsd(selectedStub.line.netPay)}</span>
            </div>
            <button onClick={() => window.print()} className="w-full py-2.5 rounded-xl bg-slate-900 text-white font-bold flex items-center justify-center gap-2 cursor-pointer">
              <Printer className="w-4 h-4" /> Print / Save Pay Stub PDF
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
