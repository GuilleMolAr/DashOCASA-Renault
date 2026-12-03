import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Hourglass,
  Search,
  SlidersHorizontal,
  TrendingDown,
} from 'lucide-react';
import {
  formatDurationCompact,
  formatIsoDateShort,
  formatShortDateTime,
} from '../lib/analytics';
import type {
  CycleImprovementSummary,
  OrderType,
  UniqueLineSummary,
} from '../types/logistics';

interface CycleAnalysisViewProps {
  analysis: CycleImprovementSummary;
  lines: UniqueLineSummary[];
  targetStartHours: number;
  onChangeTargetStartHours: (hours: number) => void;
  openReferenceClock: 'snapshot' | 'now';
  onChangeOpenReferenceClock: (clock: 'snapshot' | 'now') => void;
  onInspectOrder: (ordVtas: string) => void;
  onInspectLine: (lineId: string) => void;
}

type CycleDetailFilter =
  | 'ALL'
  | 'HAD_ERROR'
  | 'ERROR_RESOLVED'
  | 'ERROR_PENDING'
  | 'DELAYED_START'
  | 'FINALIZED'
  | 'OPEN';

const TARGET_PRESETS = [12, 24, 48, 72] as const;

export function CycleAnalysisView({
  analysis,
  lines,
  targetStartHours,
  onChangeTargetStartHours,
  openReferenceClock,
  onChangeOpenReferenceClock,
  onInspectOrder,
  onInspectLine,
}: CycleAnalysisViewProps) {
  const [breakdownMode, setBreakdownMode] = useState<'tipo' | 'clase'>('tipo');
  const [detailMode, setDetailMode] = useState<'orders' | 'lines'>('orders');
  const [detailFilter, setDetailFilter] = useState<CycleDetailFilter>('ALL');
  const [tipoFilter, setTipoFilter] = useState<OrderType | 'ALL'>('ALL');
  const [claseFilter, setClaseFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(120);

  const uniqueClasses = useMemo(() => {
    const s = new Set<string>();
    for (const o of analysis.orders) {
      if (o.claseOrdVtas) s.add(o.claseOrdVtas);
    }
    return Array.from(s).sort();
  }, [analysis.orders]);

  const targetMs = Math.max(1, targetStartHours) * 3_600_000;

  const filteredOrders = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return analysis.orders.filter((o) => {
      if (tipoFilter !== 'ALL' && o.tipo !== tipoFilter) return false;
      if (claseFilter !== 'ALL' && o.claseOrdVtas !== claseFilter) return false;

      if (detailFilter === 'HAD_ERROR' && !o.hadError) return false;
      if (detailFilter === 'ERROR_RESOLVED' && (!o.hadError || !o.errorResolved))
        return false;
      if (detailFilter === 'ERROR_PENDING' && (!o.hadError || o.errorResolved))
        return false;
      if (detailFilter === 'DELAYED_START') {
        const delayed =
          o.orderToWorkStartMs !== null
            ? o.orderToWorkStartMs > targetMs
            : !o.workStarted &&
              o.openElapsedFromOrderMs !== null &&
              o.openElapsedFromOrderMs > targetMs;
        if (!delayed) return false;
      }
      if (detailFilter === 'FINALIZED' && !o.isConfirmed) return false;
      if (detailFilter === 'OPEN' && o.isConfirmed) return false;

      if (!q) return true;
      if (o.ordVtas.toLowerCase().includes(q)) return true;
      if (o.solicitante.toLowerCase().includes(q)) return true;
      if (o.claseOrdVtas.toLowerCase().includes(q)) return true;
      if (o.firstErrorMessage?.toLowerCase().includes(q)) return true;
      return false;
    });
  }, [analysis.orders, tipoFilter, claseFilter, detailFilter, searchTerm, targetMs]);

  const filteredLines = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return lines
      .filter((l) => {
        const r = l.latestRow;
        if (tipoFilter !== 'ALL' && r.tipo !== tipoFilter) return false;
        if (claseFilter !== 'ALL' && r.claseOrdVtas !== claseFilter) return false;

        if (detailFilter === 'HAD_ERROR' && !l.hadError) return false;
        if (
          detailFilter === 'ERROR_RESOLVED' &&
          (!l.hadError || !l.errorResolved)
        )
          return false;
        if (detailFilter === 'ERROR_PENDING' && (!l.hadError || l.errorResolved))
          return false;
        if (detailFilter === 'DELAYED_START') {
          const delayed =
            l.orderToWorkStartMs !== null
              ? l.orderToWorkStartMs > targetMs
              : !l.workStarted &&
                l.orderOpenElapsedMs !== null &&
                l.orderOpenElapsedMs > targetMs;
          if (!delayed) return false;
        }
        if (detailFilter === 'FINALIZED' && !l.isFinalized) return false;
        if (detailFilter === 'OPEN' && l.isFinalized) return false;

        if (!q) return true;
        if (l.lineId.toLowerCase().includes(q)) return true;
        if (r.ordVtas.toLowerCase().includes(q)) return true;
        if (r.numOT.toLowerCase().includes(q)) return true;
        if (r.material.toLowerCase().includes(q)) return true;
        if (r.solicitante.toLowerCase().includes(q)) return true;
        if (l.firstErrorMessage?.toLowerCase().includes(q)) return true;
        return false;
      })
      .sort((a, b) => {
        const sa =
          a.orderToWorkStartMs !== null
            ? Math.max(0, a.orderToWorkStartMs - targetMs)
            : !a.workStarted && a.orderOpenElapsedMs !== null
            ? Math.max(0, a.orderOpenElapsedMs - targetMs)
            : 0;
        const sb =
          b.orderToWorkStartMs !== null
            ? Math.max(0, b.orderToWorkStartMs - targetMs)
            : !b.workStarted && b.orderOpenElapsedMs !== null
            ? Math.max(0, b.orderOpenElapsedMs - targetMs)
            : 0;
        if (sb !== sa) return sb - sa;
        return (
          (b.orderToCloseMs ?? b.orderOpenElapsedMs ?? 0) -
          (a.orderToCloseMs ?? a.orderOpenElapsedMs ?? 0)
        );
      });
  }, [lines, tipoFilter, claseFilter, detailFilter, searchTerm, targetMs]);

  const actualTotalMs = analysis.avgOrderToCloseMs ?? 0;
  const actualPreWorkMs = analysis.avgOrderToWorkStartMs ?? 0;
  const actualExecMs = analysis.avgWorkToCloseMs ?? 0;
  const simBarBaseMs = Math.max(actualTotalMs, actualPreWorkMs + actualExecMs, 1);

  const actualPrePct = Math.min(100, (actualPreWorkMs / simBarBaseMs) * 100);
  const actualExecPct = Math.min(
    100 - actualPrePct,
    (actualExecMs / simBarBaseMs) * 100
  );

  const projectedPreWorkMs =
    analysis.avgOrderToWorkStartMs !== null
      ? Math.min(analysis.avgOrderToWorkStartMs, targetMs)
      : targetMs;
  const projectedTotalMs =
    analysis.avgProjectedTotalMs ?? projectedPreWorkMs + actualExecMs;
  const projectedPrePct = Math.min(100, (projectedPreWorkMs / simBarBaseMs) * 100);
  const projectedExecPct = Math.min(
    100 - projectedPrePct,
    (actualExecMs / simBarBaseMs) * 100
  );

  const errorExtraDelayMs =
    analysis.avgOrderToCloseWithErrorMs !== null &&
    analysis.avgOrderToCloseWithoutErrorMs !== null
      ? analysis.avgOrderToCloseWithErrorMs - analysis.avgOrderToCloseWithoutErrorMs
      : null;

  const breakdownRows =
    breakdownMode === 'tipo' ? analysis.byTipo : analysis.byClase;

  const handleExportCsv = () => {
    const esc = (v: string | number | null | undefined) => {
      const s = v === null || v === undefined ? '' : String(v);
      return `"${s.replace(/"/g, '""')}"`;
    };
    const toHours = (ms: number | null) =>
      ms !== null ? (ms / 3_600_000).toFixed(2) : '';

    if (detailMode === 'orders') {
      const headers = [
        'Ord.Vtas.',
        'Tipo',
        'Centro',
        'Clase Ord.Vtas.',
        'Solicitante',
        'Fecha Ord.Vtas.',
        'Posiciones',
        'Pos. Finalizadas',
        'Confirmado',
        'Tuvo Error OT',
        'Error Resuelto',
        'Mensaje Error',
        'Duración Error (h)',
        'Fecha Ord.Vtas. a Corrección Error (h)',
        'Trabajo Iniciado',
        'Inicio de Trabajo',
        'Fecha Ord.Vtas. a Inicio Trabajo (h)',
        'Creación OT a Inicio Trabajo (h)',
        'Ejecución Depósito (h)',
        'Ciclo Total desde Fecha Ord.Vtas. (h)',
        'Abierto desde Fecha Ord.Vtas. (h)',
        `Ciclo Proyectado Meta ${targetStartHours}h (h)`,
        'Ahorro Potencial (h)',
      ];
      const csvRows = filteredOrders.map((o) =>
        [
          o.ordVtas,
          o.tipo,
          o.centro || '',
          o.claseOrdVtas,
          o.solicitante,
          o.fechaOrdVtas || '',
          o.totalLines,
          o.finalizedLines,
          o.isConfirmed ? 'SI' : 'NO',
          o.hadError ? 'SI' : 'NO',
          o.hadError ? (o.errorResolved ? 'SI' : 'PENDIENTE') : 'NO_APLICA',
          o.firstErrorMessage || '',
          toHours(o.errorDurationMs),
          toHours(o.orderToErrorResolvedMs),
          o.workStarted ? 'SI' : 'NO',
          o.workStartedIso ? formatShortDateTime(o.workStartedIso) : '',
          toHours(o.orderToWorkStartMs),
          toHours(o.otToWorkStartMs),
          toHours(o.workToCloseMs),
          toHours(o.orderToCloseMs),
          toHours(o.openElapsedFromOrderMs),
          toHours(o.projectedTotalMs),
          o.potentialSavingsMs > 0
            ? (o.potentialSavingsMs / 3_600_000).toFixed(2)
            : '0',
        ]
          .map(esc)
          .join(';')
      );
      const blob = new Blob(
        ['\uFEFF' + [headers.map(esc).join(';'), ...csvRows].join('\n')],
        { type: 'text/csv;charset=utf-8;' }
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `OCASA_Ciclo_Pedidos_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }

    const headers = [
      'line_id',
      'Ord.Vtas.',
      'Pos.Ord.Vtas.',
      'Num. OT',
      'Tipo',
      'Clase Ord.Vtas.',
      'Fecha Ord.Vtas.',
      'Tuvo Error OT',
      'Error Resuelto',
      'Mensaje Error',
      'Duración Error (h)',
      'Fecha Ord.Vtas. a Corrección Error (h)',
      'Inicio Trabajo',
      'Origen Detección Trabajo',
      'Fecha Ord.Vtas. a Inicio Trabajo (h)',
      'Ejecución Depósito (h)',
      'Ciclo Total desde Fecha Ord.Vtas. (h)',
      'Abierta desde Fecha Ord.Vtas. (h)',
      'Ahorro Potencial (h)',
    ];
    const csvRows = filteredLines.map((l) => {
      const r = l.latestRow;
      const savingsMs =
        l.orderToWorkStartMs !== null && l.isFinalized
          ? Math.max(0, l.orderToWorkStartMs - targetMs)
          : !l.workStarted && l.orderOpenElapsedMs !== null
          ? Math.max(0, l.orderOpenElapsedMs - targetMs)
          : 0;
      return [
        l.lineId,
        r.ordVtas,
        r.posOrdVtas,
        r.numOT,
        r.tipo,
        r.claseOrdVtas,
        l.orderDateIso || '',
        l.hadError ? 'SI' : 'NO',
        l.hadError ? (l.errorResolved ? 'SI' : 'PENDIENTE') : 'NO_APLICA',
        l.firstErrorMessage || '',
        toHours(l.errorDurationMs),
        toHours(l.orderToErrorResolvedMs),
        l.workStartedIso ? formatShortDateTime(l.workStartedIso) : '',
        l.workStartSource,
        toHours(l.orderToWorkStartMs),
        toHours(l.workToCloseMs),
        toHours(l.orderToCloseMs),
        toHours(l.orderOpenElapsedMs),
        savingsMs > 0 ? (savingsMs / 3_600_000).toFixed(2) : '0',
      ]
        .map(esc)
        .join(';');
    });
    const blob = new Blob(
      ['\uFEFF' + [headers.map(esc).join(';'), ...csvRows].join('\n')],
      { type: 'text/csv;charset=utf-8;' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `OCASA_Ciclo_Lineas_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* 4-Card Cycle & Improvement KPI Strip */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-md border border-[#DDE2E7] bg-white p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-[#5A6877]">
            <span>Ciclo Total (Fecha Ord.Vtas. → Cierre)</span>
            <Clock className="h-4 w-4 text-[#0099A8]" />
          </div>
          <div className="font-mono-tabular mt-1.5 text-2xl font-bold text-[#1A232C]">
            {formatDurationCompact(analysis.avgOrderToCloseMs)}
          </div>
          <div className="mt-1 text-xs text-[#5A6877]">
            Mediana:{' '}
            <strong className="font-mono-tabular text-[#1A232C]">
              {formatDurationCompact(analysis.medianOrderToCloseMs)}
            </strong>{' '}
            ·{' '}
            <span className="font-mono-tabular">
              {analysis.confirmedWithOrderDateCount}
            </span>{' '}
            conf. /{' '}
            <span className="font-mono-tabular">
              {analysis.openWithOrderDateCount}
            </span>{' '}
            abiertos
          </div>
        </div>

        <div className="rounded-md border border-[#DDE2E7] bg-white p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-[#5A6877]">
            <span>Espera Previa al Inicio de Trabajo</span>
            <Hourglass className="h-4 w-4 text-[#FFAB40]" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono-tabular text-2xl font-bold text-[#1A232C]">
              {formatDurationCompact(analysis.avgOrderToWorkStartMs)}
            </span>
            {analysis.preWorkSharePct !== null && (
              <span className="font-mono-tabular text-xs font-semibold text-[#B45309]">
                {analysis.preWorkSharePct}% del ciclo
              </span>
            )}
          </div>
          <div className="mt-1 text-xs text-[#5A6877]">
            Ejecución depósito:{' '}
            <strong className="font-mono-tabular text-[#056572]">
              {formatDurationCompact(analysis.avgWorkToCloseMs)}
            </strong>
            {analysis.avgOtToWorkStartMs !== null && (
              <span>
                {' '}
                · Desde OT:{' '}
                <strong className="font-mono-tabular text-[#1A232C]">
                  {formatDurationCompact(analysis.avgOtToWorkStartMs)}
                </strong>
              </span>
            )}
          </div>
        </div>

        <div className="rounded-md border border-[#DDE2E7] bg-white p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-[#5A6877]">
            <span>Demora por Errores al Emitir OT</span>
            <AlertTriangle className="h-4 w-4 text-[#B45309]" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono-tabular text-2xl font-bold text-[#1A232C]">
              {analysis.errorOrderCount}
            </span>
            <span className="text-xs text-[#5A6877]">
              pedidos ({analysis.errorResolvedCount} res. /{' '}
              <strong className="text-[#DC2626]">
                {analysis.errorPendingCount} pend.
              </strong>
              )
            </span>
          </div>
          <div className="mt-1 text-xs text-[#5A6877]">
            Hasta corrección:{' '}
            <strong className="font-mono-tabular text-[#1A232C]">
              {formatDurationCompact(analysis.avgOrderToErrorResolvedMs)}
            </strong>{' '}
            (error activo:{' '}
            <span className="font-mono-tabular">
              {formatDurationCompact(analysis.avgErrorDurationMs)}
            </span>
            )
          </div>
        </div>

        <div className="rounded-md border border-[#DDE2E7] bg-white p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-[#5A6877]">
            <span>Ahorro Trabajándolo Antes (≤ {targetStartHours}h)</span>
            <TrendingDown className="h-4 w-4 text-[#8FBF4C]" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono-tabular text-2xl font-bold text-[#4D7C0F]">
              -{analysis.totalRecoverableHours.toLocaleString('es-AR')} h
            </span>
            {analysis.leadTimeReductionPct !== null && (
              <span className="font-mono-tabular text-xs font-semibold text-[#4D7C0F]">
                -{analysis.leadTimeReductionPct}% Lead Time
              </span>
            )}
          </div>
          <div className="mt-1 text-xs text-[#5A6877]">
            <strong className="font-mono-tabular text-[#1A232C]">
              {analysis.delayedStartOrderCount}
            </strong>{' '}
            pedidos superaron {targetStartHours}h antes de trabajarse
            {analysis.delayedStartPct !== null
              ? ` (${analysis.delayedStartPct}%)`
              : ''}
          </div>
        </div>
      </section>

      {/* What-If Simulator + Cycle Breakdown + Error Comparison */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="rounded-md border border-[#DDE2E7] bg-white p-5 xl:col-span-7 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EFEFEF] pb-3">
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-[#1A232C]">
                <SlidersHorizontal className="h-4 w-4 text-[#0099A8]" />
                <h2>Simulación de Mejora: Impacto de Trabajar el Pedido Antes</h2>
              </div>
              <p className="mt-0.5 text-xs text-[#5A6877]">
                Compara el ciclo real actual contra iniciar picking/OT dentro de la
                meta elegida desde <strong>Fecha Ord.Vtas.</strong>, manteniendo el
                tiempo real de ejecución en depósito.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[#5A6877]">
                Meta inicio:
              </span>
              <div className="flex items-center rounded-md border border-[#DDE2E7] bg-[#EFEFEF] p-0.5">
                {TARGET_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onChangeTargetStartHours(preset)}
                    className={`font-mono-tabular rounded px-2 py-1 text-xs font-semibold transition-colors ${
                      targetStartHours === preset
                        ? 'bg-[#0099A8] text-white'
                        : 'text-[#5A6877] hover:text-[#1A232C]'
                    }`}
                  >
                    {preset}h
                  </button>
                ))}
              </div>
              <input
                type="number"
                min={1}
                max={720}
                aria-label="Meta personalizada en horas"
                value={targetStartHours}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (Number.isFinite(n) && n >= 1) {
                    onChangeTargetStartHours(Math.min(720, Math.round(n)));
                  }
                }}
                className="font-mono-tabular w-16 rounded-md border border-[#DDE2E7] bg-white px-2 py-1 text-xs font-semibold text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
              />
              <span className="text-xs text-[#5A6877]">h</span>
            </div>
          </div>

          {analysis.confirmedWithOrderDateCount === 0 &&
          analysis.avgOrderToWorkStartMs === null ? (
            <div className="rounded-md border border-dashed border-[#DDE2E7] p-6 text-center text-xs text-[#5A6877]">
              Se necesitan múltiples snapshots con <strong>Fecha Ord.Vtas.</strong>{' '}
              y avance de picking/bulto para medir las etapas completas del ciclo.
            </div>
          ) : (
            <div className="space-y-4">
              {/* Bar 1: Actual */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#1A232C]">
                    Ciclo Real Actual (Promedio)
                  </span>
                  <span className="font-mono-tabular font-bold text-[#1A232C]">
                    {formatDurationCompact(analysis.avgOrderToCloseMs)}
                  </span>
                </div>
                <div className="flex h-7 w-full overflow-hidden rounded border border-[#DDE2E7] bg-[#F8FAFB]">
                  <div
                    style={{ width: `${Math.max(actualPrePct, 0)}%` }}
                    className="flex items-center justify-center bg-[#FFAB40] px-2 text-[11px] font-bold text-[#1A232C] transition-all"
                    title={`Espera previa al trabajo: ${formatDurationCompact(
                      analysis.avgOrderToWorkStartMs
                    )}`}
                  >
                    {actualPrePct >= 16
                      ? `Espera ${analysis.preWorkSharePct ?? ''}%`
                      : ''}
                  </div>
                  <div
                    style={{ width: `${Math.max(actualExecPct, 0)}%` }}
                    className="flex items-center justify-center bg-[#0099A8] px-2 text-[11px] font-bold text-white transition-all"
                    title={`Ejecución en depósito hasta bulto cerrado: ${formatDurationCompact(
                      analysis.avgWorkToCloseMs
                    )}`}
                  >
                    {actualExecPct >= 16
                      ? `Depósito ${analysis.executionSharePct ?? ''}%`
                      : ''}
                  </div>
                </div>
                <div className="flex flex-wrap gap-4 text-[11px] text-[#5A6877]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#FFAB40]" />
                    Espera previa (Ord.Vtas. → Trabajo):{' '}
                    <strong className="font-mono-tabular text-[#1A232C]">
                      {formatDurationCompact(analysis.avgOrderToWorkStartMs)}
                    </strong>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#0099A8]" />
                    Ejecución depósito (Trabajo → Cierre):{' '}
                    <strong className="font-mono-tabular text-[#1A232C]">
                      {formatDurationCompact(analysis.avgWorkToCloseMs)}
                    </strong>
                  </span>
                </div>
              </div>

              {/* Bar 2: Projected */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#056572]">
                    Ciclo Proyectado (Iniciando Trabajo ≤ {targetStartHours}h)
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tabular font-bold text-[#4D7C0F]">
                      {formatDurationCompact(projectedTotalMs)}
                    </span>
                    {analysis.leadTimeReductionPct !== null && (
                      <span className="inline-flex items-center gap-0.5 font-mono-tabular text-xs font-bold text-[#4D7C0F]">
                        <ArrowDownRight className="h-3.5 w-3.5" />-
                        {analysis.leadTimeReductionPct}%
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex h-7 w-full overflow-hidden rounded border border-[#DDE2E7] bg-[#F8FAFB]">
                  <div
                    style={{ width: `${Math.max(projectedPrePct, 0)}%` }}
                    className="flex items-center justify-center bg-[#8FBF4C] px-2 text-[11px] font-bold text-[#1A232C] transition-all"
                  >
                    {projectedPrePct >= 14 ? `≤${targetStartHours}h` : ''}
                  </div>
                  <div
                    style={{ width: `${Math.max(projectedExecPct, 0)}%` }}
                    className="flex items-center justify-center bg-[#0099A8] px-2 text-[11px] font-bold text-white transition-all"
                  >
                    {projectedExecPct >= 16 ? 'Ejecución depósito' : ''}
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#8FBF4C]/50 bg-[#F8FAFB] px-3 py-2 text-xs">
                  <span className="text-[#1A232C]">
                    Reducción promedio en pedidos demorados ({'>'}
                    {targetStartHours}h):{' '}
                    <strong className="font-mono-tabular text-[#4D7C0F]">
                      {formatDurationCompact(analysis.avgSavingsPerDelayedOrderMs)}
                    </strong>{' '}
                    por pedido
                  </span>
                  <span className="font-mono-tabular font-semibold text-[#056572]">
                    Total recuperable: {analysis.totalRecoverableHours.toLocaleString('es-AR')} h
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Error Impact Comparison Card */}
        <div className="rounded-md border border-[#DDE2E7] bg-white p-5 xl:col-span-5 flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center gap-2 text-sm font-bold text-[#1A232C]">
              <AlertTriangle className="h-4 w-4 text-[#B45309]" />
              <h2>Evidencia: Impacto de &quot;Error al emitir OT&quot;</h2>
            </div>
            <p className="mt-0.5 text-xs text-[#5A6877]">
              Cuánto se frena el pedido desde su <strong>Fecha Ord.Vtas.</strong>{' '}
              cuando arrastra un error de emisión frente a los que fluyen sin error.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-md border border-[#FFAB40]/70 bg-[#FFFBF2] p-3.5">
              <div className="text-[11px] font-semibold text-[#B45309]">
                Pedidos CON Error OT
              </div>
              <div className="font-mono-tabular mt-1 text-lg font-bold text-[#1A232C]">
                {formatDurationCompact(analysis.avgOrderToCloseWithErrorMs)}
              </div>
              <div className="mt-1 text-[11px] text-[#5A6877]">
                Lead Time total promedio ({analysis.errorOrderCount} detectados)
              </div>
            </div>

            <div className="rounded-md border border-[#8FBF4C]/60 bg-[#F8FBF4] p-3.5">
              <div className="text-[11px] font-semibold text-[#4D7C0F]">
                Pedidos SIN Error OT
              </div>
              <div className="font-mono-tabular mt-1 text-lg font-bold text-[#1A232C]">
                {formatDurationCompact(analysis.avgOrderToCloseWithoutErrorMs)}
              </div>
              <div className="mt-1 text-[11px] text-[#5A6877]">
                Lead Time total promedio sin bloqueos
              </div>
            </div>
          </div>

          <div className="space-y-2 border-t border-[#EFEFEF] pt-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#5A6877]">
                Demora desde Fecha Ord.Vtas. hasta corregir error:
              </span>
              <strong className="font-mono-tabular text-[#1A232C]">
                {formatDurationCompact(analysis.avgOrderToErrorResolvedMs)}
              </strong>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#5A6877]">
                Permanencia activa del error entre snapshots:
              </span>
              <strong className="font-mono-tabular text-[#B45309]">
                {formatDurationCompact(analysis.avgErrorDurationMs)}
              </strong>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#5A6877]">
                Penalidad adicional en Lead Time por error OT:
              </span>
              <strong
                className={`font-mono-tabular ${
                  errorExtraDelayMs !== null && errorExtraDelayMs > 0
                    ? 'text-[#DC2626]'
                    : 'text-[#1A232C]'
                }`}
              >
                {errorExtraDelayMs !== null
                  ? `${errorExtraDelayMs >= 0 ? '+' : '-'}${formatDurationCompact(
                      Math.abs(errorExtraDelayMs)
                    )}`
                  : '—'}
              </strong>
            </div>
          </div>
        </div>
      </section>

      {/* Breakdown by Tipo & Clase Ord.Vtas. */}
      <section className="rounded-md border border-[#DDE2E7] bg-white p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#1A232C]">
              Tiempos y Oportunidad de Mejora por Segmento
            </h2>
            <p className="text-xs text-[#5A6877]">
              Identificá en qué tipo de operación o clase SAP se concentra la espera
              previa antes del inicio de picking.
            </p>
          </div>

          <div className="flex items-center rounded-md border border-[#DDE2E7] bg-[#EFEFEF] p-0.5">
            <button
              type="button"
              onClick={() => setBreakdownMode('tipo')}
              className={`rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
                breakdownMode === 'tipo'
                  ? 'bg-[#0099A8] text-white'
                  : 'text-[#5A6877] hover:text-[#1A232C]'
              }`}
            >
              Por Tipo (LOCAL / GARANTIA / EXPO)
            </button>
            <button
              type="button"
              onClick={() => setBreakdownMode('clase')}
              className={`rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
                breakdownMode === 'clase'
                  ? 'bg-[#0099A8] text-white'
                  : 'text-[#5A6877] hover:text-[#1A232C]'
              }`}
            >
              Por Clase Ord.Vtas.
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#DDE2E7] bg-[#F8FAFB] text-[#5A6877]">
                <th className="py-2.5 pl-3 pr-2 font-semibold">
                  {breakdownMode === 'tipo' ? 'Tipo Operación' : 'Clase Ord.Vtas.'}
                </th>
                <th className="py-2.5 px-2 text-right font-semibold">Pedidos</th>
                <th className="py-2.5 px-2 text-right font-semibold">
                  Confirmados
                </th>
                <th className="py-2.5 px-2 text-right font-semibold">
                  Con Error OT
                </th>
                <th className="py-2.5 px-2 text-right font-semibold">
                  Espera Previa Prom.
                </th>
                <th className="py-2.5 px-2 text-right font-semibold">
                  Ejecución Depósito
                </th>
                <th className="py-2.5 px-2 text-right font-semibold">
                  Ciclo Total Real
                </th>
                <th className="py-2.5 px-2 text-right font-semibold">
                  Proyectado (≤{targetStartHours}h)
                </th>
                <th className="py-2.5 pl-2 pr-3 text-right font-semibold">
                  Ahorro Prom.
                </th>
              </tr>
            </thead>
            <tbody>
              {breakdownRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-6 text-center text-[#5A6877]">
                    No hay segmentos cargados en el período seleccionado.
                  </td>
                </tr>
              ) : (
                breakdownRows.map((row) => (
                  <tr
                    key={row.key}
                    className="border-b border-[#EFEFEF] hover:bg-[#F8FAFB]"
                  >
                    <td className="font-mono-tabular py-2.5 pl-3 pr-2 font-bold text-[#056572]">
                      {row.label}
                    </td>
                    <td className="font-mono-tabular py-2.5 px-2 text-right text-[#1A232C]">
                      {row.orderCount.toLocaleString('es-AR')}
                    </td>
                    <td className="font-mono-tabular py-2.5 px-2 text-right text-[#1A232C]">
                      {row.confirmedCount.toLocaleString('es-AR')}
                    </td>
                    <td className="font-mono-tabular py-2.5 px-2 text-right">
                      {row.errorOrderCount > 0 ? (
                        <span className="font-semibold text-[#B45309]">
                          {row.errorOrderCount}
                        </span>
                      ) : (
                        <span className="text-[#5A6877]">0</span>
                      )}
                    </td>
                    <td className="font-mono-tabular py-2.5 px-2 text-right font-semibold text-[#B45309]">
                      {formatDurationCompact(row.avgOrderToWorkStartMs)}
                    </td>
                    <td className="font-mono-tabular py-2.5 px-2 text-right text-[#056572]">
                      {formatDurationCompact(row.avgWorkToCloseMs)}
                    </td>
                    <td className="font-mono-tabular py-2.5 px-2 text-right font-semibold text-[#1A232C]">
                      {formatDurationCompact(row.avgOrderToCloseMs)}
                    </td>
                    <td className="font-mono-tabular py-2.5 px-2 text-right text-[#4D7C0F]">
                      {formatDurationCompact(row.avgProjectedTotalMs)}
                    </td>
                    <td className="font-mono-tabular py-2.5 pl-2 pr-3 text-right font-bold text-[#4D7C0F]">
                      {row.avgSavingsMs !== null && row.avgSavingsMs > 0
                        ? `-${formatDurationCompact(row.avgSavingsMs)}`
                        : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Detailed Order / Line Lifecycle Table */}
      <section className="rounded-md border border-[#DDE2E7] bg-white">
        <div className="border-b border-[#DDE2E7] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center rounded-md border border-[#DDE2E7] bg-[#EFEFEF] p-0.5">
              <button
                type="button"
                onClick={() => {
                  setDetailMode('orders');
                  setVisibleLimit(120);
                }}
                className={`rounded px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  detailMode === 'orders'
                    ? 'bg-[#0099A8] text-white'
                    : 'text-[#5A6877] hover:text-[#1A232C]'
                }`}
              >
                Por Pedido Ord.Vtas. ({analysis.orders.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setDetailMode('lines');
                  setVisibleLimit(120);
                }}
                className={`rounded px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  detailMode === 'lines'
                    ? 'bg-[#0099A8] text-white'
                    : 'text-[#5A6877] hover:text-[#1A232C]'
                }`}
              >
                Por Línea Única ({lines.length})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-1.5 text-xs text-[#5A6877]">
                <span>Medir abiertas hasta:</span>
                <select
                  aria-label="Referencia para órdenes abiertas"
                  value={openReferenceClock}
                  onChange={(e) =>
                    onChangeOpenReferenceClock(
                      e.target.value as 'snapshot' | 'now'
                    )
                  }
                  className="rounded-md border border-[#DDE2E7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
                >
                  <option value="snapshot">Último snapshot cargado</option>
                  <option value="now">Fecha y hora actual (HOY)</option>
                </select>
              </div>

              <button
                type="button"
                onClick={handleExportCsv}
                disabled={
                  detailMode === 'orders'
                    ? filteredOrders.length === 0
                    : filteredLines.length === 0
                }
                className="inline-flex items-center gap-1.5 rounded-md border border-[#DDE2E7] bg-white px-3 py-1.5 text-xs font-semibold text-[#056572] transition-colors hover:bg-[#EFEFEF] disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Exportar CSV</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5A6877]" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setVisibleLimit(120);
                }}
                placeholder="Buscar por Ord.Vtas., line_id, Num. OT, Solicitante, Material o Error..."
                className="w-full rounded-md border border-[#DDE2E7] bg-white py-2 pl-9 pr-3 text-xs text-[#1A232C] placeholder:text-[#5A6877] focus:border-[#0099A8] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filtrar por tipo"
                value={tipoFilter}
                onChange={(e) =>
                  setTipoFilter(e.target.value as OrderType | 'ALL')
                }
                className="rounded-md border border-[#DDE2E7] bg-white px-2.5 py-2 text-xs font-medium text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
              >
                <option value="ALL">Tipo: Todos</option>
                <option value="LOCAL">LOCAL</option>
                <option value="EXPORTACION">EXPORTACION</option>
                <option value="GARANTIA">GARANTIA</option>
              </select>

              <select
                aria-label="Filtrar por clase"
                value={claseFilter}
                onChange={(e) => setClaseFilter(e.target.value)}
                className="rounded-md border border-[#DDE2E7] bg-white px-2.5 py-2 text-xs font-medium text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
              >
                <option value="ALL">Clase: Todas</option>
                {uniqueClasses.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar por estado de ciclo y error"
                value={detailFilter}
                onChange={(e) =>
                  setDetailFilter(e.target.value as CycleDetailFilter)
                }
                className="rounded-md border border-[#DDE2E7] bg-white px-2.5 py-2 text-xs font-medium text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
              >
                <option value="ALL">Estado: Todos</option>
                <option value="DELAYED_START">
                  Demorados antes de trabajar (&gt;{targetStartHours}h)
                </option>
                <option value="HAD_ERROR">Con Error al emitir OT</option>
                <option value="ERROR_RESOLVED">Solo Error Resuelto</option>
                <option value="ERROR_PENDING">Error OT aún pendiente</option>
                <option value="FINALIZED">Ciclo finalizado</option>
                <option value="OPEN">Abiertos / en curso</option>
              </select>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          {detailMode === 'orders' ? (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#DDE2E7] bg-[#F8FAFB] text-[#5A6877]">
                  <th className="py-2.5 pl-4 pr-2 font-semibold">
                    Pedido / Tipo · Clase
                  </th>
                  <th className="py-2.5 px-2 font-semibold">Fecha Ord.Vtas.</th>
                  <th className="py-2.5 px-2 font-semibold">
                    Error OT (Corrección)
                  </th>
                  <th className="py-2.5 px-2 text-right font-semibold">
                    Espera Previa
                  </th>
                  <th className="py-2.5 px-2 text-right font-semibold">
                    Depósito
                  </th>
                  <th className="py-2.5 px-2 font-semibold">
                    Ciclo / Proporción
                  </th>
                  <th className="py-2.5 px-2 text-right font-semibold">
                    Ahorro (≤{targetStartHours}h)
                  </th>
                  <th className="py-2.5 pl-2 pr-4 text-right font-semibold">
                    Detalle
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="py-10 text-center text-sm text-[#5A6877]"
                    >
                      No hay pedidos que coincidan con los filtros seleccionados.
                    </td>
                  </tr>
                ) : (
                  filteredOrders.slice(0, visibleLimit).map((ord) => {
                    const preMs = ord.orderToWorkStartMs ?? 0;
                    const execMs = ord.workToCloseMs ?? 0;
                    const barTotal = Math.max(preMs + execMs, 1);
                    const preW = ord.workStarted
                      ? Math.round((preMs / barTotal) * 100)
                      : 100;
                    const execW = ord.workStarted ? 100 - preW : 0;
                    return (
                      <tr
                        key={ord.ordVtas}
                        className="border-b border-[#EFEFEF] hover:bg-[#F8FAFB]"
                      >
                        <td className="py-2.5 pl-4 pr-2 max-w-[220px]">
                          <div className="font-mono-tabular font-bold text-[#056572]">
                            {ord.ordVtas}{' '}
                            <span className="font-normal text-[#5A6877]">
                              ({ord.finalizedLines}/{ord.totalLines})
                            </span>
                          </div>
                          <div className="truncate text-[11px] text-[#5A6877]">
                            {ord.tipo} · {ord.claseOrdVtas} ·{' '}
                            {ord.solicitante || '—'}
                          </div>
                        </td>
                        <td className="font-mono-tabular py-2.5 px-2 whitespace-nowrap text-[#1A232C]">
                          {formatIsoDateShort(ord.fechaOrdVtas)}
                        </td>
                        <td className="py-2.5 px-2 max-w-[200px]">
                          {!ord.hadError ? (
                            <span className="text-[#5A6877]">Sin error</span>
                          ) : ord.errorResolved ? (
                            <div>
                              <span className="font-semibold text-[#4D7C0F]">
                                Corregido en{' '}
                                <span className="font-mono-tabular">
                                  {formatDurationCompact(
                                    ord.orderToErrorResolvedMs
                                  )}
                                </span>
                              </span>
                              <div className="truncate text-[10px] text-[#5A6877]">
                                Activo{' '}
                                {formatDurationCompact(ord.errorDurationMs)} ·{' '}
                                {ord.firstErrorMessage}
                              </div>
                            </div>
                          ) : (
                            <div>
                              <span className="font-semibold text-[#DC2626]">
                                Error pendiente
                              </span>
                              <div className="truncate text-[10px] text-[#5A6877]">
                                {ord.firstErrorMessage}
                              </div>
                            </div>
                          )}
                        </td>
                        <td className="font-mono-tabular py-2.5 px-2 text-right whitespace-nowrap">
                          {ord.orderToWorkStartMs !== null ? (
                            <span
                              className={
                                ord.orderToWorkStartMs > targetMs
                                  ? 'font-semibold text-[#B45309]'
                                  : 'text-[#1A232C]'
                              }
                            >
                              {formatDurationCompact(ord.orderToWorkStartMs)}
                            </span>
                          ) : (
                            <span className="text-[#5A6877]">Sin inicio</span>
                          )}
                        </td>
                        <td className="font-mono-tabular py-2.5 px-2 text-right whitespace-nowrap text-[#056572]">
                          {formatDurationCompact(ord.workToCloseMs)}
                        </td>
                        <td className="py-2.5 px-2 min-w-[155px]">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span
                              className={`font-mono-tabular font-semibold ${
                                ord.isConfirmed
                                  ? 'text-[#4D7C0F]'
                                  : 'text-[#B45309]'
                              }`}
                            >
                              {ord.isConfirmed
                                ? formatDurationCompact(ord.orderToCloseMs)
                                : `Abierto ${formatDurationCompact(
                                    ord.openElapsedFromOrderMs
                                  )}`}
                            </span>
                            {ord.isConfirmed && (
                              <CheckCircle2 className="h-3.5 w-3.5 text-[#8FBF4C]" />
                            )}
                          </div>
                          <div className="mt-1 flex h-1.5 w-full overflow-hidden rounded-sm bg-[#EFEFEF]">
                            <div
                              style={{ width: `${preW}%` }}
                              className="bg-[#FFAB40]"
                            />
                            <div
                              style={{ width: `${execW}%` }}
                              className="bg-[#0099A8]"
                            />
                          </div>
                        </td>
                        <td className="font-mono-tabular py-2.5 px-2 text-right whitespace-nowrap">
                          {ord.potentialSavingsMs > 0 ? (
                            <span className="font-bold text-[#4D7C0F]">
                              -{formatDurationCompact(ord.potentialSavingsMs)}
                            </span>
                          ) : (
                            <span className="text-[#5A6877]">En meta</span>
                          )}
                        </td>
                        <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onInspectOrder(ord.ordVtas)}
                            className="inline-flex items-center gap-1 rounded border border-[#DDE2E7] px-2 py-1 text-[11px] font-semibold text-[#056572] hover:bg-[#0099A8]/5"
                          >
                            <span>Trazar</span>
                            <ExternalLink className="h-3 w-3" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#DDE2E7] bg-[#F8FAFB] text-[#5A6877]">
                  <th className="py-2.5 pl-4 pr-2 font-semibold">
                    line_id / Material
                  </th>
                  <th className="py-2.5 px-2 font-semibold">Fecha Ord.Vtas.</th>
                  <th className="py-2.5 px-2 font-semibold">Error OT</th>
                  <th className="py-2.5 px-2 text-right font-semibold">
                    Espera Previa
                  </th>
                  <th className="py-2.5 px-2 text-right font-semibold">
                    Depósito
                  </th>
                  <th className="py-2.5 px-2 text-right font-semibold">
                    Ciclo Total
                  </th>
                  <th className="py-2.5 px-2 text-right font-semibold">
                    Ahorro (≤{targetStartHours}h)
                  </th>
                  <th className="py-2.5 pl-2 pr-4 text-right font-semibold">
                    Detalle
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredLines.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="py-10 text-center text-sm text-[#5A6877]"
                    >
                      No hay líneas únicas que coincidan con los filtros.
                    </td>
                  </tr>
                ) : (
                  filteredLines.slice(0, visibleLimit).map((line) => {
                    const r = line.latestRow;
                    const savingsMs =
                      line.orderToWorkStartMs !== null && line.isFinalized
                        ? Math.max(0, line.orderToWorkStartMs - targetMs)
                        : !line.workStarted && line.orderOpenElapsedMs !== null
                        ? Math.max(0, line.orderOpenElapsedMs - targetMs)
                        : 0;
                    return (
                      <tr
                        key={line.lineId}
                        className="border-b border-[#EFEFEF] hover:bg-[#F8FAFB]"
                      >
                        <td className="py-2.5 pl-4 pr-2 max-w-[230px]">
                          <div
                            className="font-mono-tabular truncate font-semibold text-[#056572]"
                            title={line.lineId}
                          >
                            {line.lineId}
                          </div>
                          <div className="truncate text-[11px] text-[#5A6877]">
                            {r.tipo} · {r.claseOrdVtas} · {r.material}
                          </div>
                        </td>
                        <td className="font-mono-tabular py-2.5 px-2 whitespace-nowrap text-[#1A232C]">
                          {formatIsoDateShort(line.orderDateIso)}
                        </td>
                        <td className="py-2.5 px-2 max-w-[190px]">
                          {!line.hadError ? (
                            <span className="text-[#5A6877]">Sin error</span>
                          ) : line.errorResolved ? (
                            <span className="font-semibold text-[#4D7C0F]">
                              Resuelto en{' '}
                              <span className="font-mono-tabular">
                                {formatDurationCompact(
                                  line.orderToErrorResolvedMs
                                )}
                              </span>
                            </span>
                          ) : (
                            <span className="font-semibold text-[#DC2626]">
                              Pendiente: {line.firstErrorMessage}
                            </span>
                          )}
                        </td>
                        <td className="font-mono-tabular py-2.5 px-2 text-right whitespace-nowrap">
                          {line.orderToWorkStartMs !== null ? (
                            <span
                              className={
                                line.orderToWorkStartMs > targetMs
                                  ? 'font-semibold text-[#B45309]'
                                  : 'text-[#1A232C]'
                              }
                            >
                              {formatDurationCompact(line.orderToWorkStartMs)}
                            </span>
                          ) : (
                            <span className="text-[#5A6877]">Sin inicio</span>
                          )}
                        </td>
                        <td className="font-mono-tabular py-2.5 px-2 text-right whitespace-nowrap text-[#056572]">
                          {formatDurationCompact(line.workToCloseMs)}
                        </td>
                        <td className="font-mono-tabular py-2.5 px-2 text-right whitespace-nowrap font-semibold">
                          {line.isFinalized ? (
                            <span className="text-[#4D7C0F]">
                              {formatDurationCompact(line.orderToCloseMs)}
                            </span>
                          ) : (
                            <span className="text-[#B45309]">
                              {formatDurationCompact(line.orderOpenElapsedMs)}
                            </span>
                          )}
                        </td>
                        <td className="font-mono-tabular py-2.5 px-2 text-right whitespace-nowrap">
                          {savingsMs > 0 ? (
                            <span className="font-bold text-[#4D7C0F]">
                              -{formatDurationCompact(savingsMs)}
                            </span>
                          ) : (
                            <span className="text-[#5A6877]">En meta</span>
                          )}
                        </td>
                        <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onInspectLine(line.lineId)}
                            className="inline-flex items-center gap-1 rounded border border-[#DDE2E7] px-2 py-1 text-[11px] font-semibold text-[#056572] hover:bg-[#0099A8]/5"
                          >
                            <span>Línea</span>
                            <ExternalLink className="h-3 w-3" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}
        </div>

        {(detailMode === 'orders' ? filteredOrders.length : filteredLines.length) >
          visibleLimit && (
          <div className="flex items-center justify-between border-t border-[#DDE2E7] px-4 py-2.5 text-xs text-[#5A6877]">
            <span>
              Mostrando {visibleLimit} de{' '}
              {(detailMode === 'orders'
                ? filteredOrders.length
                : filteredLines.length
              ).toLocaleString('es-AR')}{' '}
              registros
            </span>
            <button
              type="button"
              onClick={() => setVisibleLimit((v) => v + 150)}
              className="font-semibold text-[#056572] hover:text-[#0099A8]"
            >
              Cargar 150 más
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
