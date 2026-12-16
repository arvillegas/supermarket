import { useEffect, useState } from 'react';
import { ClipboardList, Play, CheckCircle2, AlertTriangle, RefreshCw } from 'lucide-react';
import { formatUsd, round2 } from '@supermercado/shared';
import { apiGet, apiPost } from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import { useAuth } from '../../lib/auth';

const DEPT_OPTIONS = [
  { code: 'DAIRY', labelEs: 'Lácteos (DAIRY)', labelEn: 'Dairy (DAIRY)' },
  { code: 'DELI', labelEs: 'Salchichonería (DELI)', labelEn: 'Deli & Prepared (DELI)' },
  { code: 'PRODUCE', labelEs: 'Frutas y Verduras (PRODUCE)', labelEn: 'Fresh Produce (PRODUCE)' },
  { code: 'BAKERY', labelEs: 'Panadería (BAKERY)', labelEn: 'Artisan Bakery (BAKERY)' },
  { code: 'GROCERY', labelEs: 'Abarrotes (GROCERY)', labelEn: 'Grocery & Pantry (GROCERY)' },
  { code: 'BEVERAGES', labelEs: 'Bebidas y Alcohol (BEVERAGES)', labelEn: 'Beverages & Craft Beer (BEVERAGES)' },
  { code: 'APPAREL', labelEs: 'Ropa (APPAREL)', labelEn: 'Apparel & Basics (APPAREL)' },
  { code: 'TOYS', labelEs: 'Juguetes (TOYS)', labelEn: 'Toys & Games (TOYS)' },
  { code: 'HOUSEHOLD', labelEs: 'Hogar y Limpieza (HOUSEHOLD)', labelEn: 'Household & Cleaning (HOUSEHOLD)' },
  { code: 'ALL', labelEs: 'Toda la Tienda (ALL)', labelEn: 'Full Store Count (ALL)' },
];

export function CycleCountPanel({
  readOnly,
  onNotify,
}: {
  readOnly?: boolean;
  onNotify?: (msg: string) => void;
}) {
  const { lang, t } = useI18n();
  const { user } = useAuth();
  const [sessions, setSessions] = useState<any[]>([]);
  const [deptCode, setDeptCode] = useState('DAIRY');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draftCounts, setDraftCounts] = useState<Record<string, { floor: string; back: string; notes: string }>>({});
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const list = await apiGet('/cycle-counts');
    setSessions(list);
    const open = list.find((s: any) => s.status === 'IN_PROGRESS');
    if (open) {
      setActiveId(open.id);
      seedDraft(open);
    } else if (!activeId && list[0]) {
      setActiveId(list[0].id);
    }
  };

  const seedDraft = (session: any) => {
    const next: Record<string, { floor: string; back: string; notes: string }> = {};
    for (const line of session.lines || []) {
      next[line.id] = {
        floor: String(line.countedFloor ?? line.expectedFloor),
        back: String(line.countedBack ?? line.expectedBack),
        notes: line.notes || '',
      };
    }
    setDraftCounts(next);
  };

  useEffect(() => {
    load().catch(console.error);
  }, []);

  const handleStart = async () => {
    if (readOnly) return;
    setBusy(true);
    try {
      const created = await apiPost('/cycle-counts/start', {
        departmentCode: deptCode,
        countedBy: user?.name || 'Warehouse Staff',
      });
      await load();
      setActiveId(created.id);
      seedDraft(created);
      onNotify?.(
        `📋 ${created.countNumber} ${t('iniciado para', 'started for')} ${created.aisleScope} (${created.totalItems} SKUs)`,
      );
    } finally {
      setBusy(false);
    }
  };

  const handleReconcile = async (session: any) => {
    if (readOnly) return;
    setBusy(true);
    try {
      const counts = session.lines.map((line: any) => {
        const d = draftCounts[line.id];
        return {
          lineId: line.id,
          countedFloor: d ? Number(d.floor) : line.expectedFloor,
          countedBack: d ? Number(d.back) : line.expectedBack,
          notes: d?.notes || '',
        };
      });
      const reconciled = await apiPost(`/cycle-counts/${session.id}/reconcile`, { counts });
      await load();
      setActiveId(reconciled.id);
      onNotify?.(
        `✅ ${reconciled.countNumber} ${t('conciliado! Variación:', 'reconciled! Variance:')} ${
          reconciled.varianceUnits
        } u (${formatUsd(reconciled.varianceValueUsd)}) — Kardex & Stock actualizados.`,
      );
    } finally {
      setBusy(false);
    }
  };

  const activeSession = sessions.find((s) => s.id === activeId) || sessions[0] || null;
  const openSessions = sessions.filter((s) => s.status === 'IN_PROGRESS');
  const reconciledSessions = sessions.filter((s) => s.status === 'RECONCILED');

  return (
    <div className="space-y-5">
      {/* Start New Cycle Count Header */}
      <div className="rounded-2xl bg-gradient-to-r from-sky-950/50 via-slate-900 to-slate-900 border border-sky-500/35 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-black text-white flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-sky-400" />
            {t(
              'Toma de Inventario Físico Cíclico (Sin Cerrar la Tienda)',
              'Mobile Cycle Count (Physical Inventory Without Closing Store)',
            )}
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">
            {t(
              'Cuenta piso de venta y bodega por departamento/pasillo, detecta diferencias en tiempo real y concilia Kardex + Mermas en 1 clic.',
              'Count sales floor & backroom by department/aisle, spot live variances, and reconcile Kardex + Shrinkage in 1 click.',
            )}
          </p>
        </div>

        {!readOnly && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={deptCode}
              onChange={(e) => setDeptCode(e.target.value)}
              className="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
            >
              {DEPT_OPTIONS.map((d) => (
                <option key={d.code} value={d.code}>
                  {lang === 'es' ? d.labelEs : d.labelEn}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={busy}
              onClick={handleStart}
              className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              {t('Iniciar Conteo', 'Start Count')}
            </button>
          </div>
        )}
      </div>

      {/* Session Selector Pills */}
      {sessions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {sessions.slice(0, 8).map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setActiveId(s.id);
                if (s.status === 'IN_PROGRESS') seedDraft(s);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer border ${
                activeSession?.id === s.id
                  ? 'bg-amber-500 text-slate-950 border-amber-400'
                  : 'bg-slate-900 text-slate-300 border-slate-800 hover:bg-slate-800'
              }`}
            >
              <span className="font-mono">{s.countNumber}</span>
              <span className="opacity-80">({s.departmentCode})</span>
              <span
                className={`px-1.5 py-0.5 rounded text-[9px] font-black ${
                  s.status === 'IN_PROGRESS'
                    ? 'bg-sky-500/25 text-sky-300'
                    : 'bg-emerald-500/25 text-emerald-300'
                }`}
              >
                {s.status}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Active / Selected Cycle Count Worksheet */}
      {activeSession && (
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm font-black text-amber-300">{activeSession.countNumber}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                    activeSession.status === 'IN_PROGRESS'
                      ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                      : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  }`}
                >
                  {activeSession.status}
                </span>
              </div>
              <div className="text-xs text-slate-300 mt-0.5">
                {activeSession.aisleScope} • {activeSession.totalItems} SKUs • {t('Contador:', 'Counter:')}{' '}
                <strong className="text-white">{activeSession.countedBy}</strong>
              </div>
            </div>

            {activeSession.status === 'IN_PROGRESS' && !readOnly ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleReconcile(activeSession)}
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                {t('Conciliar Inventario y Kardex', 'Reconcile Inventory & Kardex')}
              </button>
            ) : (
              <div className="text-right text-xs">
                <div className="text-slate-400">{t('Variación Conciliada', 'Reconciled Variance')}</div>
                <div
                  className={`font-black text-sm ${
                    activeSession.varianceUnits < 0
                      ? 'text-rose-400'
                      : activeSession.varianceUnits > 0
                        ? 'text-emerald-400'
                        : 'text-slate-200'
                  }`}
                >
                  {activeSession.varianceUnits > 0 ? '+' : ''}
                  {activeSession.varianceUnits} u ({formatUsd(activeSession.varianceValueUsd)})
                </div>
              </div>
            )}
          </div>

          {/* Mobile-friendly SKU count cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {activeSession.lines.map((line: any) => {
              const isOpen = activeSession.status === 'IN_PROGRESS' && !readOnly;
              const d = draftCounts[line.id];
              const countedFloor = isOpen ? Number(d?.floor ?? line.expectedFloor) : line.countedFloor;
              const countedBack = isOpen ? Number(d?.back ?? line.expectedBack) : line.countedBack;
              const expectedTotal = round2(line.expectedFloor + line.expectedBack);
              const countedTotal = round2((Number.isFinite(countedFloor) ? countedFloor : 0) + (Number.isFinite(countedBack) ? countedBack : 0));
              const varianceQty = round2(countedTotal - expectedTotal);
              const varianceCost = round2(varianceQty * line.product.cost);

              return (
                <div
                  key={line.id}
                  className={`rounded-xl border p-3 space-y-2.5 text-xs ${
                    varianceQty < 0
                      ? 'bg-rose-950/20 border-rose-500/40'
                      : varianceQty > 0
                        ? 'bg-emerald-950/20 border-emerald-500/40'
                        : 'bg-slate-950/75 border-slate-800'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xl">{line.product.imageEmoji}</span>
                      <div>
                        <div className="font-bold text-white">
                          {lang === 'es' ? line.product.nameEs : line.product.nameEn}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          {line.product.sku} • {t('Esperado:', 'Expected:')} Piso {line.expectedFloor} / Bod.{' '}
                          {line.expectedBack} (Total {expectedTotal})
                        </div>
                      </div>
                    </div>

                    <span
                      className={`px-2 py-0.5 rounded-lg font-black text-[11px] shrink-0 ${
                        varianceQty === 0
                          ? 'bg-slate-800 text-slate-300'
                          : varianceQty < 0
                            ? 'bg-rose-500/25 text-rose-300'
                            : 'bg-emerald-500/25 text-emerald-300'
                      }`}
                    >
                      {varianceQty === 0
                        ? '✓ Exact'
                        : `${varianceQty > 0 ? '+' : ''}${varianceQty} u (${formatUsd(varianceCost)})`}
                    </span>
                  </div>

                  {isOpen ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      <div>
                        <label className="text-[10px] text-slate-400 block mb-0.5">
                          {t('Conteo Piso', 'Counted Floor')}
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.5"
                          value={d?.floor ?? String(line.expectedFloor)}
                          onChange={(e) =>
                            setDraftCounts((prev) => ({
                              ...prev,
                              [line.id]: {
                                floor: e.target.value,
                                back: prev[line.id]?.back ?? String(line.expectedBack),
                                notes: prev[line.id]?.notes ?? '',
                              },
                            }))
                          }
                          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-white font-bold"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-400 block mb-0.5">
                          {t('Conteo Bodega', 'Counted Backroom')}
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.5"
                          value={d?.back ?? String(line.expectedBack)}
                          onChange={(e) =>
                            setDraftCounts((prev) => ({
                              ...prev,
                              [line.id]: {
                                floor: prev[line.id]?.floor ?? String(line.expectedFloor),
                                back: e.target.value,
                                notes: prev[line.id]?.notes ?? '',
                              },
                            }))
                          }
                          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-white font-bold"
                        />
                      </div>
                      <div className="col-span-2 sm:col-span-1">
                        <label className="text-[10px] text-slate-400 block mb-0.5">{t('Nota', 'Note')}</label>
                        <input
                          type="text"
                          placeholder={t('Ej. Faltante anaquel', 'e.g. Shelf shortage')}
                          value={d?.notes ?? ''}
                          onChange={(e) =>
                            setDraftCounts((prev) => ({
                              ...prev,
                              [line.id]: {
                                floor: prev[line.id]?.floor ?? String(line.expectedFloor),
                                back: prev[line.id]?.back ?? String(line.expectedBack),
                                notes: e.target.value,
                              },
                            }))
                          }
                          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-white"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300 pt-1 border-t border-slate-800/70">
                      <span>
                        {t('Contado:', 'Counted:')} <strong>{line.countedFloor}</strong> {t('piso', 'floor')} +{' '}
                        <strong>{line.countedBack}</strong> {t('bodega', 'back')}
                      </span>
                      <span className="text-slate-400 italic">{line.notes}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Reconciled History Summary */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
            <RefreshCw className="w-3.5 h-3.5 text-emerald-400" />
            {t('Historial de Conteos Conciliados', 'Reconciled Cycle Count History')} ({reconciledSessions.length})
          </h3>
          <span className="text-[11px] text-slate-400">
            {openSessions.length} {t('en progreso', 'in progress')}
          </span>
        </div>
        <div className="space-y-2">
          {reconciledSessions.map((s) => (
            <div
              key={s.id}
              onClick={() => setActiveId(s.id)}
              className="rounded-xl bg-slate-950/75 hover:bg-slate-800/70 border border-slate-800 p-3 flex flex-wrap items-center justify-between gap-2 text-xs cursor-pointer"
            >
              <div>
                <span className="font-mono font-black text-amber-300 mr-2">{s.countNumber}</span>
                <span className="font-bold text-white">{s.aisleScope}</span>
                <span className="text-slate-400 ml-2">({s.totalItems} SKUs)</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-slate-400">
                  {s.reconciledAt ? new Date(s.reconciledAt).toLocaleDateString() : ''}
                </span>
                <span
                  className={`font-black flex items-center gap-1 ${
                    s.varianceUnits < 0 ? 'text-rose-400' : 'text-emerald-400'
                  }`}
                >
                  {s.varianceUnits < 0 && <AlertTriangle className="w-3.5 h-3.5" />}
                  {s.varianceUnits > 0 ? '+' : ''}
                  {s.varianceUnits} u ({formatUsd(s.varianceValueUsd)})
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
