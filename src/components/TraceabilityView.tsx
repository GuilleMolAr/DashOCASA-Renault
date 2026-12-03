import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  Download,
  History,
  Layers,
  Search,
  X,
} from 'lucide-react';
import {
  computeLineId,
  evaluateDueDate,
  formatDurationCompact,
  formatIsoDateShort,
  formatMoney,
  formatShortDateTime,
  hasValidBulto,
  isCycleFinalized,
  isLineFinalized,
} from '../lib/analytics';
import type {
  DueDateConfig,
  LineIdConfig,
  OrderConfirmationStatus,
  OrderSummary,
  OrderType,
  SapRow,
  UniqueLineAnalysisResult,
} from '../types/logistics';

interface TraceabilityViewProps {
  orders: OrderSummary[];
  allRawRows: SapRow[];
  uniqueLineAnalysis: UniqueLineAnalysisResult;
  lineIdConfig: LineIdConfig;
  dueDateConfig: DueDateConfig;
  openReferenceClock: 'snapshot' | 'now';
  onChangeOpenReferenceClock: (clock: 'snapshot' | 'now') => void;
  selectedOrdVtas: string | null;
  onSelectOrdVtas: (ordVtas: string | null) => void;
  selectedLineId: string | null;
  onSelectLineId: (lineId: string | null) => void;
}

const CONFIRM_LABELS: Record<OrderConfirmationStatus, string> = {
  CONFIRMADO: 'Confirmado (100% bultos)',
  EN_PROCESO: 'En proceso',
  CON_ERROR_OT: 'Con error OT',
  PENDIENTE: 'Pendiente',
};

const STAGE_STEPS = [
  { key: 'CREACION_ASIGNACION', label: '1. Asignación / Reparto' },
  { key: 'ENTREGA_EMITIDA', label: '2. Entrega' },
  { key: 'OT_EMITIDA', label: '3. OT Emitida' },
  { key: 'PICKING_EN_CURSO', label: '4. Picking' },
  { key: 'BULTO_GENERADO', label: '5. Bulto' },
  { key: 'CICLO_FINALIZADO', label: '6. Confirmación Final' },
] as const;

type CycleFilter = 'ALL' | 'FINALIZED' | 'OPEN' | 'WITH_CHANGES' | 'STALLED';
type DueFilter =
  | 'ALL'
  | 'HAS_DUE'
  | 'OVERDUE'
  | 'SOON'
  | 'ON_TIME'
  | 'POSTPONED'
  | 'NO_DUE';

export function TraceabilityView({
  orders,
  allRawRows,
  uniqueLineAnalysis,
  lineIdConfig,
  dueDateConfig,
  openReferenceClock,
  onChangeOpenReferenceClock,
  selectedOrdVtas,
  onSelectOrdVtas,
  selectedLineId,
  onSelectLineId,
}: TraceabilityViewProps) {
  const uniqueLines = uniqueLineAnalysis.lines;
  const [viewMode, setViewMode] = useState<'lines' | 'orders'>(
    selectedOrdVtas && !selectedLineId ? 'orders' : 'lines'
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [tipoFilter, setTipoFilter] = useState<OrderType | 'ALL'>('ALL');
  const [centroFilter, setCentroFilter] = useState<string>('ALL');
  const [claseFilter, setClaseFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<
    OrderConfirmationStatus | 'ALL'
  >('ALL');
  const [cycleFilter, setCycleFilter] = useState<CycleFilter>('ALL');
  const [dueFilter, setDueFilter] = useState<DueFilter>('ALL');
  const [visibleLimit, setVisibleLimit] = useState<number>(120);
  const [copiedLineId, setCopiedLineId] = useState<string | null>(null);

  useEffect(() => {
    setVisibleLimit(120);
  }, [
    searchTerm,
    tipoFilter,
    centroFilter,
    claseFilter,
    statusFilter,
    cycleFilter,
    dueFilter,
    viewMode,
    uniqueLines.length,
  ]);

  useEffect(() => {
    if (selectedOrdVtas) {
      setViewMode('orders');
    }
  }, [selectedOrdVtas]);

  useEffect(() => {
    if (selectedLineId) {
      setViewMode('lines');
    }
  }, [selectedLineId]);

  const uniqueClasses = useMemo(() => {
    const s = new Set<string>();
    for (const l of uniqueLines) {
      if (l.latestRow.claseOrdVtas) s.add(l.latestRow.claseOrdVtas);
    }
    return Array.from(s).sort();
  }, [uniqueLines]);

  const uniqueCentros = useMemo(() => {
    const s = new Set<string>();
    let hasEmpty = false;
    for (const l of uniqueLines) {
      if (l.latestRow.centro) s.add(l.latestRow.centro);
      else hasEmpty = true;
    }
    const list = Array.from(s).sort();
    if (hasEmpty) list.push('__NONE__');
    return list;
  }, [uniqueLines]);

  const filteredLines = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return uniqueLines.filter((line) => {
      const r = line.latestRow;
      if (tipoFilter !== 'ALL' && r.tipo !== tipoFilter) return false;
      if (claseFilter !== 'ALL' && r.claseOrdVtas !== claseFilter) return false;
      if (centroFilter !== 'ALL') {
        if (centroFilter === '__NONE__' && r.centro) return false;
        if (centroFilter !== '__NONE__' && r.centro !== centroFilter)
          return false;
      }

      if (cycleFilter === 'FINALIZED' && !line.isFinalized) return false;
      if (cycleFilter === 'OPEN' && line.isFinalized) return false;
      if (cycleFilter === 'WITH_CHANGES' && line.totalChangeCount === 0)
        return false;
      if (
        cycleFilter === 'STALLED' &&
        (line.isFinalized || line.snapshotCount < 2)
      ) {
        return false;
      }

      if (dueFilter === 'HAS_DUE' && !line.currentDueDate.applies)
        return false;
      if (dueFilter === 'OVERDUE' && line.currentDueDate.state !== 'vencido')
        return false;
      if (
        dueFilter === 'SOON' &&
        line.currentDueDate.state !== 'proximo_vencer'
      )
        return false;
      if (dueFilter === 'ON_TIME' && line.currentDueDate.state !== 'en_termino')
        return false;
      if (dueFilter === 'POSTPONED' && line.dueDatePostponedCount === 0)
        return false;
      if (dueFilter === 'NO_DUE' && line.currentDueDate.applies) return false;

      if (!q) return true;
      if (line.lineId.toLowerCase().includes(q)) return true;
      if (r.ordVtas.toLowerCase().includes(q)) return true;
      if (r.numOT.toLowerCase().includes(q)) return true;
      if (r.entrega.toLowerCase().includes(q)) return true;
      if (r.nroBulto.toLowerCase().includes(q)) return true;
      if (r.solicitante.toLowerCase().includes(q)) return true;
      if (r.material.toLowerCase().includes(q)) return true;
      if (r.textoBreveMaterial.toLowerCase().includes(q)) return true;
      if (r.descripcionAnalisis.toLowerCase().includes(q)) return true;
      return false;
    });
  }, [
    uniqueLines,
    searchTerm,
    tipoFilter,
    claseFilter,
    centroFilter,
    cycleFilter,
    dueFilter,
  ]);

  const lineStats = useMemo(() => {
    let finalizedCount = 0;
    let openCount = 0;
    let stalledCount = 0;
    let dueAppliesCount = 0;
    let overdueCount = 0;
    let soonCount = 0;
    let postponedCount = 0;
    let cycleSumMs = 0;
    let cycleSamples = 0;
    let openSumMs = 0;
    let openSamples = 0;
    let maxOpenMs = 0;

    for (const l of filteredLines) {
      if (l.isFinalized) {
        finalizedCount++;
        if (l.cycleDurationMs !== null) {
          cycleSumMs += l.cycleDurationMs;
          cycleSamples++;
        }
      } else {
        openCount++;
        if (l.snapshotCount >= 2) stalledCount++;
        if (l.openElapsedMs !== null) {
          openSumMs += l.openElapsedMs;
          openSamples++;
          if (l.openElapsedMs > maxOpenMs) maxOpenMs = l.openElapsedMs;
        }
      }
      if (l.currentDueDate.applies) dueAppliesCount++;
      if (l.currentDueDate.state === 'vencido') overdueCount++;
      if (l.currentDueDate.state === 'proximo_vencer') soonCount++;
      if (l.dueDatePostponedCount > 0) postponedCount++;
    }

    const total = filteredLines.length;
    return {
      total,
      finalizedCount,
      finalizedPct: total > 0 ? Math.round((finalizedCount / total) * 1000) / 10 : 0,
      avgCycleMs: cycleSamples > 0 ? cycleSumMs / cycleSamples : null,
      openCount,
      stalledCount,
      avgOpenMs: openSamples > 0 ? openSumMs / openSamples : null,
      maxOpenMs: openSamples > 0 ? maxOpenMs : null,
      dueAppliesCount,
      overdueCount,
      soonCount,
      postponedCount,
    };
  }, [filteredLines]);

  const selectedLine = useMemo(
    () => uniqueLines.find((l) => l.lineId === selectedLineId) ?? null,
    [uniqueLines, selectedLineId]
  );

  // Orders view filtering
  const filteredOrders = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return orders.filter((ord) => {
      if (tipoFilter !== 'ALL' && ord.tipo !== tipoFilter) return false;
      if (statusFilter !== 'ALL' && ord.confirmationStatus !== statusFilter)
        return false;
      if (claseFilter !== 'ALL' && ord.claseOrdVtas !== claseFilter) return false;
      if (centroFilter !== 'ALL') {
        if (centroFilter === '__NONE__' && ord.centro) return false;
        if (centroFilter !== '__NONE__' && ord.centro !== centroFilter)
          return false;
      }

      if (!q) return true;
      if (ord.ordVtas.toLowerCase().includes(q)) return true;
      if (ord.solicitante.toLowerCase().includes(q)) return true;
      if (ord.entregas.some((e) => e.toLowerCase().includes(q))) return true;
      if (ord.ots.some((ot) => ot.toLowerCase().includes(q))) return true;
      if (ord.bultos.some((b) => b.toLowerCase().includes(q))) return true;
      if (
        ord.lines.some(
          (l) =>
            l.material.toLowerCase().includes(q) ||
            l.textoBreveMaterial.toLowerCase().includes(q) ||
            computeLineId(l, lineIdConfig).lineId.toLowerCase().includes(q)
        )
      ) {
        return true;
      }
      return false;
    });
  }, [orders, searchTerm, tipoFilter, statusFilter, claseFilter, centroFilter, lineIdConfig]);

  const selectedOrder = useMemo(
    () => orders.find((o) => o.ordVtas === selectedOrdVtas) ?? null,
    [orders, selectedOrdVtas]
  );

  const snapshotHistory = useMemo(() => {
    if (!selectedOrder) return [];
    const matchingRows = allRawRows.filter(
      (r) => r.ordVtas === selectedOrder.ordVtas
    );
    const bySnapshot = new Map<
      string,
      {
        snapshotId: string;
        archivo_origen: string;
        timestamp_snapshot: string;
        timestampMs: number;
        rows: SapRow[];
      }
    >();

    for (const r of matchingRows) {
      const existing = bySnapshot.get(r.snapshotId);
      if (existing) {
        existing.rows.push(r);
      } else {
        bySnapshot.set(r.snapshotId, {
          snapshotId: r.snapshotId,
          archivo_origen: r.archivo_origen,
          timestamp_snapshot: r.timestamp_snapshot,
          timestampMs: r.timestampMs,
          rows: [r],
        });
      }
    }

    return Array.from(bySnapshot.values())
      .sort((a, b) => a.timestampMs - b.timestampMs)
      .map((snap) => {
        const finalized = snap.rows.filter(isLineFinalized).length;
        const withBulto = snap.rows.filter((r) => hasValidBulto(r.nroBulto)).length;
        const withOT = snap.rows.filter((r) => r.numOT.trim().length > 0).length;
        const errors = snap.rows.filter((r) => r.errorEmitirOT.trim().length > 0).length;
        return {
          ...snap,
          totalPositions: snap.rows.length,
          finalized,
          withBulto,
          withOT,
          errors,
          isConfirmed: snap.rows.length > 0 && finalized === snap.rows.length,
        };
      });
  }, [selectedOrder, allRawRows]);

  const stageStepIndex = useMemo(() => {
    if (!selectedOrder) return 0;
    const idx = STAGE_STEPS.findIndex(
      (s) => s.key === selectedOrder.currentStage
    );
    return idx === -1 ? 0 : idx;
  }, [selectedOrder]);

  const handleCopyLineId = (id: string) => {
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(id);
      setCopiedLineId(id);
      setTimeout(() => setCopiedLineId(null), 1600);
    }
  };

  const handleExportLinesCsv = () => {
    const headers = [
      'line_id',
      'Ord.Vtas.',
      'Pos.Ord.Vtas.',
      'Entrega',
      'Pos.Entrega',
      'Num. OT',
      'Pos.OT',
      'Tipo',
      'Centro',
      'Clase Ord.Vtas.',
      'Solicitante',
      'Material',
      'Estado OT',
      'Descripción Análisis',
      'Nro. Bulto',
      'Est.Bulto',
      'Primera Aparición',
      'Última Aparición',
      'Cant. Snapshots',
      'Ciclo Completado',
      'Tiempo Ciclo desde 1a Aparición (h)',
      'Tiempo desde Creación OT (h)',
      'Tiempo Abierta Transcurrido (h)',
      'Vencimiento Calculado',
      'Estado Vencimiento',
      'Postergaciones Vencimiento',
    ];

    const esc = (v: string | number | null) => {
      const s = v === null || v === undefined ? '' : String(v);
      return `"${s.replace(/"/g, '""')}"`;
    };

    const rowsCsv = filteredLines.map((l) => {
      const r = l.latestRow;
      return [
        l.lineId,
        r.ordVtas,
        r.posOrdVtas,
        r.entrega,
        r.posEntrega,
        r.numOT,
        r.posOT,
        r.tipo,
        r.centro || '',
        r.claseOrdVtas,
        r.solicitante,
        r.material,
        r.estadoOT,
        r.descripcionAnalisis,
        r.nroBulto,
        r.estBulto,
        formatShortDateTime(l.firstSeenIso),
        formatShortDateTime(l.lastSeenIso),
        l.snapshotCount,
        l.isFinalized ? 'SI' : 'NO',
        l.cycleDurationMs !== null
          ? (l.cycleDurationMs / (1000 * 60 * 60)).toFixed(2)
          : '',
        l.otToCloseMs !== null
          ? (l.otToCloseMs / (1000 * 60 * 60)).toFixed(2)
          : '',
        l.openElapsedMs !== null
          ? (l.openElapsedMs / (1000 * 60 * 60)).toFixed(2)
          : '',
        l.currentDueDate.dueDateIso || '',
        l.currentDueDate.label,
        l.dueDatePostponedCount,
      ]
        .map(esc)
        .join(';');
    });

    const blob = new Blob(['\uFEFF' + [headers.map(esc).join(';'), ...rowsCsv].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `OCASA_Lineas_Unicas_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Mode Switcher + Search & Filter Toolbar */}
      <div className="rounded-md border border-[#DDE2E7] bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFEFEF] pb-3">
          <div className="flex items-center rounded-md border border-[#DDE2E7] bg-[#EFEFEF] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('lines')}
              className={`rounded px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'lines'
                  ? 'bg-[#0099A8] text-white'
                  : 'text-[#5A6877] hover:text-[#1A232C]'
              }`}
            >
              Líneas Únicas (line_id) y Tiempos ({uniqueLines.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('orders')}
              className={`rounded px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'orders'
                  ? 'bg-[#0099A8] text-white'
                  : 'text-[#5A6877] hover:text-[#1A232C]'
              }`}
            >
              Por Pedido Ord.Vtas. ({orders.length})
            </button>
          </div>

          {viewMode === 'lines' && (
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-1.5 text-xs text-[#5A6877]">
                <span>Medir abiertas hasta:</span>
                <select
                  aria-label="Referencia para tiempo abierto"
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
                onClick={handleExportLinesCsv}
                disabled={filteredLines.length === 0}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#DDE2E7] bg-white px-3 py-1.5 text-xs font-semibold text-[#056572] transition-colors hover:bg-[#EFEFEF] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Exportar CSV</span>
              </button>
            </div>
          )}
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
              placeholder="Buscar por line_id, Ord.Vtas., Num. OT, Entrega, Bulto, Material o Solicitante..."
              className="w-full rounded-md border border-[#DDE2E7] bg-white py-2 pl-9 pr-3 text-xs text-[#1A232C] placeholder:text-[#5A6877] focus:border-[#0099A8] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filtrar por Tipo"
              value={tipoFilter}
              onChange={(e) => setTipoFilter(e.target.value as OrderType | 'ALL')}
              className="rounded-md border border-[#DDE2E7] bg-white px-2.5 py-2 text-xs font-medium text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
            >
              <option value="ALL">Tipo: Todos</option>
              <option value="LOCAL">LOCAL</option>
              <option value="EXPORTACION">EXPORTACION</option>
              <option value="GARANTIA">GARANTIA</option>
            </select>

            <select
              aria-label="Filtrar por Centro"
              value={centroFilter}
              onChange={(e) => setCentroFilter(e.target.value)}
              className="rounded-md border border-[#DDE2E7] bg-white px-2.5 py-2 text-xs font-medium text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
            >
              <option value="ALL">Centro: Todos</option>
              {uniqueCentros.map((c) => (
                <option key={c} value={c}>
                  {c === '__NONE__' ? 'Sin centro' : `Centro ${c}`}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar por Clase"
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

            {viewMode === 'lines' ? (
              <>
                <select
                  aria-label="Filtrar por Estado de Ciclo"
                  value={cycleFilter}
                  onChange={(e) =>
                    setCycleFilter(e.target.value as CycleFilter)
                  }
                  className="rounded-md border border-[#DDE2E7] bg-white px-2.5 py-2 text-xs font-medium text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
                >
                  <option value="ALL">Ciclo: Todos</option>
                  <option value="FINALIZED">Ciclo completo (bulto cerrado)</option>
                  <option value="OPEN">Abierta (pendiente de cierre)</option>
                  <option value="WITH_CHANGES">Con cambios entre archivos</option>
                  <option value="STALLED">Estancada (&ge;2 archivos abierta)</option>
                </select>

                <select
                  aria-label="Filtrar por Vencimiento"
                  value={dueFilter}
                  onChange={(e) => setDueFilter(e.target.value as DueFilter)}
                  className="rounded-md border border-[#DDE2E7] bg-white px-2.5 py-2 text-xs font-medium text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
                >
                  <option value="ALL">Vencimiento: Todos</option>
                  <option value="HAS_DUE">Con vencimiento calculado</option>
                  <option value="OVERDUE">Vencidas</option>
                  <option value="SOON">Próximas a vencer / hoy</option>
                  <option value="ON_TIME">En término</option>
                  <option value="POSTPONED">Vencimiento postergado</option>
                  <option value="NO_DUE">Sin vencimiento pendiente</option>
                </select>
              </>
            ) : (
              <select
                aria-label="Filtrar por Estado de Confirmación"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(
                    e.target.value as OrderConfirmationStatus | 'ALL'
                  )
                }
                className="rounded-md border border-[#DDE2E7] bg-white px-2.5 py-2 text-xs font-medium text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
              >
                <option value="ALL">Estado: Todos</option>
                <option value="CONFIRMADO">Confirmado (100% bultos)</option>
                <option value="EN_PROCESO">En proceso</option>
                <option value="CON_ERROR_OT">Con error OT</option>
                <option value="PENDIENTE">Pendiente</option>
              </select>
            )}
          </div>
        </div>
      </div>

      {viewMode === 'lines' ? (
        <>
          {/* 4-Column Unique Lines KPI Strip */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-md border border-[#DDE2E7] bg-white p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-[#5A6877]">
                <span>Líneas Únicas (line_id)</span>
                <Layers className="h-4 w-4 text-[#0099A8]" />
              </div>
              <div className="font-mono-tabular mt-1.5 text-2xl font-bold text-[#1A232C]">
                {lineStats.total.toLocaleString('es-AR')}
              </div>
              <div className="mt-1 text-xs text-[#5A6877]">
                <span className="font-mono-tabular font-semibold text-[#1A232C]">
                  {uniqueLineAnalysis.rawRowCount.toLocaleString('es-AR')}
                </span>{' '}
                filas en{' '}
                <span className="font-mono-tabular font-semibold text-[#1A232C]">
                  {uniqueLineAnalysis.snapshotCount}
                </span>{' '}
                archivos · Clave: {lineIdConfig.columns.join(' · ')}
              </div>
            </div>

            <div className="rounded-md border border-[#DDE2E7] bg-white p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-[#5A6877]">
                <span>Ciclo Completo (Bulto Cerrado)</span>
                <CheckCircle2 className="h-4 w-4 text-[#8FBF4C]" />
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="font-mono-tabular text-2xl font-bold text-[#1A232C]">
                  {lineStats.finalizedCount.toLocaleString('es-AR')}
                </span>
                <span className="font-mono-tabular text-xs font-semibold text-[#4D7C0F]">
                  {lineStats.finalizedPct}%
                </span>
              </div>
              <div className="mt-1 text-xs text-[#5A6877]">
                Ciclo promedio:{' '}
                <strong className="font-mono-tabular text-[#1A232C]">
                  {formatDurationCompact(lineStats.avgCycleMs)}
                </strong>
              </div>
            </div>

            <div className="rounded-md border border-[#DDE2E7] bg-white p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-[#5A6877]">
                <span>Abiertas / Tiempo Transcurrido</span>
                <Clock className="h-4 w-4 text-[#056572]" />
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="font-mono-tabular text-2xl font-bold text-[#1A232C]">
                  {lineStats.openCount.toLocaleString('es-AR')}
                </span>
                <span className="text-xs text-[#5A6877]">
                  ·{' '}
                  <strong className="font-mono-tabular text-[#B45309]">
                    {lineStats.stalledCount}
                  </strong>{' '}
                  en &ge;2 cortes
                </span>
              </div>
              <div className="mt-1 text-xs text-[#5A6877]">
                Prom:{' '}
                <strong className="font-mono-tabular text-[#1A232C]">
                  {formatDurationCompact(lineStats.avgOpenMs)}
                </strong>{' '}
                · Máx:{' '}
                <strong className="font-mono-tabular text-[#1A232C]">
                  {formatDurationCompact(lineStats.maxOpenMs)}
                </strong>
              </div>
            </div>

            <div className="rounded-md border border-[#DDE2E7] bg-white p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-[#5A6877]">
                <span>Vencimientos Pendientes</span>
                <CalendarClock className="h-4 w-4 text-[#FFAB40]" />
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="font-mono-tabular text-2xl font-bold text-[#1A232C]">
                  {lineStats.dueAppliesCount.toLocaleString('es-AR')}
                </span>
                <span className="text-xs text-[#5A6877]">
                  ·{' '}
                  <strong className="font-mono-tabular text-[#DC2626]">
                    {lineStats.overdueCount} venc.
                  </strong>{' '}
                  ·{' '}
                  <strong className="font-mono-tabular text-[#B45309]">
                    {lineStats.soonCount} próx.
                  </strong>
                </span>
              </div>
              <div className="mt-1 text-xs text-[#5A6877]">
                Postergadas entre archivos:{' '}
                <strong className="font-mono-tabular text-[#1A232C]">
                  {lineStats.postponedCount}
                </strong>
              </div>
            </div>
          </section>

          {uniqueLineAnalysis.intraSnapshotCollisions > 0 && (
            <div className="flex items-start gap-2.5 rounded-md border border-[#FFAB40]/70 bg-white px-4 py-2.5 text-xs text-[#1A232C]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" />
              <div>
                Se detectaron{' '}
                <strong className="font-mono-tabular">
                  {uniqueLineAnalysis.intraSnapshotCollisions.toLocaleString('es-AR')}
                </strong>{' '}
                filas que comparten el mismo{' '}
                <span className="font-mono-tabular font-semibold">line_id</span>{' '}
                dentro de un mismo archivo (por ejemplo, varios bultos sobre la
                misma OT); se conservó el estado más avanzado de cada corte. Si
                necesitás contar cada fila por separado, agregá{' '}
                <strong>Nro. Bulto</strong> o <strong>Material</strong> en{' '}
                <strong>Parámetros → line_id</strong>.
              </div>
            </div>
          )}

          {/* Unique Lines Master-Detail */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <div
              className={`rounded-md border border-[#DDE2E7] bg-white ${
                selectedLine ? 'xl:col-span-6' : 'xl:col-span-12'
              }`}
            >
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#DDE2E7] bg-[#F8FAFB] text-[#5A6877]">
                      <th className="py-2.5 pl-4 pr-2 font-semibold">
                        line_id / Pedido
                      </th>
                      <th className="py-2.5 px-2 font-semibold">
                        Tipo · Centro · Clase
                      </th>
                      {!selectedLine && (
                        <th className="py-2.5 px-2 font-semibold">
                          Estado / Clasif.
                        </th>
                      )}
                      <th className="py-2.5 px-2 text-right font-semibold">
                        Cortes
                      </th>
                      <th className="py-2.5 px-2 text-right font-semibold">
                        Ciclo / Transcurrido
                      </th>
                      <th className="py-2.5 px-2 font-semibold">
                        Vencimiento
                      </th>
                      <th className="py-2.5 pl-2 pr-4 font-semibold">Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLines.length === 0 ? (
                      <tr>
                        <td
                          colSpan={selectedLine ? 6 : 7}
                          className="py-10 text-center text-sm text-[#5A6877]"
                        >
                          No se encontraron líneas únicas con los filtros aplicados.
                        </td>
                      </tr>
                    ) : (
                      filteredLines.slice(0, visibleLimit).map((line) => {
                        const r = line.latestRow;
                        const isSelected = line.lineId === selectedLineId;
                        return (
                          <tr
                            key={line.lineId}
                            onClick={() => onSelectLineId(line.lineId)}
                            className={`cursor-pointer border-b border-[#EFEFEF] transition-colors ${
                              isSelected
                                ? 'bg-[#0099A8]/10'
                                : 'hover:bg-[#F8FAFB]'
                            }`}
                          >
                            <td className="py-2.5 pl-4 pr-2 max-w-[230px]">
                              <div className="font-mono-tabular flex items-center gap-1 truncate font-semibold text-[#056572]">
                                <span className="truncate" title={line.lineId}>
                                  {line.lineId}
                                </span>
                                <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60" />
                              </div>
                              <div className="truncate text-[11px] text-[#5A6877]">
                                {r.material} · {r.solicitante || '—'}
                              </div>
                            </td>
                            <td className="py-2.5 px-2 text-[#1A232C] whitespace-nowrap">
                              {r.tipo}
                              {r.centro ? ` · ${r.centro}` : ''} ·{' '}
                              <span className="font-mono-tabular font-semibold">
                                {r.claseOrdVtas}
                              </span>
                            </td>
                            {!selectedLine && (
                              <td className="max-w-[170px] truncate py-2.5 px-2 text-[#5A6877]">
                                {r.descripcionAnalisis || r.estadoOT || '—'}
                              </td>
                            )}
                            <td className="font-mono-tabular py-2.5 px-2 text-right whitespace-nowrap text-[#1A232C]">
                              <div>{line.snapshotCount} arch.</div>
                              {line.totalChangeCount > 0 && (
                                <div className="text-[10px] text-[#056572]">
                                  {line.totalChangeCount} cambios
                                </div>
                              )}
                            </td>
                            <td className="font-mono-tabular py-2.5 px-2 text-right whitespace-nowrap">
                              {line.isFinalized ? (
                                <span className="font-semibold text-[#4D7C0F]">
                                  {formatDurationCompact(line.cycleDurationMs)}
                                </span>
                              ) : (
                                <span
                                  className={
                                    line.snapshotCount >= 2
                                      ? 'font-semibold text-[#B45309]'
                                      : 'text-[#1A232C]'
                                  }
                                >
                                  {formatDurationCompact(line.openElapsedMs)}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-2 whitespace-nowrap">
                              <div
                                className={
                                  line.currentDueDate.state === 'vencido'
                                    ? 'font-semibold text-[#DC2626]'
                                    : line.currentDueDate.state ===
                                      'proximo_vencer'
                                    ? 'font-semibold text-[#B45309]'
                                    : line.currentDueDate.state === 'en_termino'
                                    ? 'text-[#056572]'
                                    : 'text-[#5A6877]'
                                }
                              >
                                {line.currentDueDate.label}
                              </div>
                              {line.dueDatePostponedCount > 0 && (
                                <div className="text-[10px] font-semibold text-[#B45309]">
                                  Postergado {line.dueDatePostponedCount}x
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 pl-2 pr-4 whitespace-nowrap">
                              {line.isFinalized ? (
                                <span className="inline-flex items-center gap-1 font-semibold text-[#4D7C0F]">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Finalizado
                                </span>
                              ) : r.errorEmitirOT.trim() ? (
                                <span className="inline-flex items-center gap-1 font-semibold text-[#B45309]">
                                  <AlertTriangle className="h-3.5 w-3.5" />
                                  Error OT
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 font-semibold text-[#0099A8]">
                                  <Clock className="h-3.5 w-3.5" />
                                  En curso
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {filteredLines.length > visibleLimit && (
                <div className="flex items-center justify-between border-t border-[#DDE2E7] px-4 py-2.5 text-xs text-[#5A6877]">
                  <span>
                    Mostrando {visibleLimit} de{' '}
                    {filteredLines.length.toLocaleString('es-AR')} líneas únicas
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
            </div>

            {/* Unique Line Inspector */}
            {selectedLine && (
              <div className="space-y-4 rounded-md border border-[#DDE2E7] bg-white p-5 xl:col-span-6">
                <div className="flex items-start justify-between gap-3 border-b border-[#DDE2E7] pb-4">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#056572]">
                      Línea Única · {selectedLine.latestRow.tipo}
                      {selectedLine.latestRow.centro
                        ? ` · Centro ${selectedLine.latestRow.centro}`
                        : ''}{' '}
                      · Clase {selectedLine.latestRow.claseOrdVtas}
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <h2 className="font-mono-tabular truncate text-base font-bold text-[#1A232C]">
                        {selectedLine.lineId}
                      </h2>
                      <button
                        type="button"
                        onClick={() => handleCopyLineId(selectedLine.lineId)}
                        className="rounded border border-[#DDE2E7] p-1 text-[#5A6877] hover:bg-[#EFEFEF]"
                        title="Copiar line_id"
                        aria-label="Copiar line_id"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      {copiedLineId === selectedLine.lineId && (
                        <span className="text-[11px] font-semibold text-[#4D7C0F]">
                          Copiado
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-xs text-[#5A6877]">
                      Solicitante:{' '}
                      <strong className="text-[#1A232C]">
                        {selectedLine.latestRow.solicitante || '—'}
                      </strong>{' '}
                      · Material:{' '}
                      <span className="font-mono-tabular text-[#1A232C]">
                        {selectedLine.latestRow.material}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectOrdVtas(selectedLine.latestRow.ordVtas);
                        setViewMode('orders');
                      }}
                      className="rounded-md border border-[#0099A8] px-2.5 py-1.5 text-xs font-semibold text-[#056572] hover:bg-[#0099A8]/5 whitespace-nowrap"
                    >
                      Ver Pedido {selectedLine.latestRow.ordVtas}
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectLineId(null)}
                      className="rounded-md border border-[#DDE2E7] p-1.5 text-[#5A6877] hover:bg-[#EFEFEF]"
                      aria-label="Cerrar detalle de línea"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Concatenated line_id components */}
                <div>
                  <div className="text-xs font-semibold text-[#1A232C]">
                    Composición de la clave line_id
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {selectedLine.keyParts.map((part) => (
                      <div
                        key={part.column}
                        className="rounded border border-[#DDE2E7] bg-[#F8FAFB] px-2.5 py-1.5 text-[11px]"
                      >
                        <div className="text-[#5A6877]">{part.column}</div>
                        <div className="font-mono-tabular truncate font-semibold text-[#1A232C]">
                          {part.normalized}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Lifecycle & Cycle Time Summary */}
                <div className="space-y-3 border-t border-[#DDE2E7] pt-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <div className="text-[11px] font-semibold text-[#5A6877]">
                        Primera aparición (first_seen)
                      </div>
                      <div className="font-mono-tabular mt-0.5 text-xs font-semibold text-[#1A232C]">
                        {formatShortDateTime(selectedLine.firstSeenIso)}
                      </div>
                      <div className="font-mono-tabular truncate text-[10px] text-[#5A6877]">
                        {selectedLine.firstSeenFile}
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] font-semibold text-[#5A6877]">
                        Última aparición (last_seen)
                      </div>
                      <div className="font-mono-tabular mt-0.5 text-xs font-semibold text-[#1A232C]">
                        {formatShortDateTime(selectedLine.lastSeenIso)}
                      </div>
                      <div className="font-mono-tabular truncate text-[10px] text-[#5A6877]">
                        {selectedLine.lastSeenFile}
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] font-semibold text-[#5A6877]">
                        {selectedLine.isFinalized
                          ? 'Tiempo hasta ciclo completo'
                          : 'Tiempo transcurrido abierta'}
                      </div>
                      <div
                        className={`font-mono-tabular mt-0.5 text-sm font-bold ${
                          selectedLine.isFinalized
                            ? 'text-[#4D7C0F]'
                            : 'text-[#B45309]'
                        }`}
                      >
                        {selectedLine.isFinalized
                          ? formatDurationCompact(selectedLine.cycleDurationMs)
                          : formatDurationCompact(selectedLine.openElapsedMs)}
                      </div>
                      <div className="text-[10px] text-[#5A6877]">
                        {selectedLine.otToCloseMs !== null && (
                          <span>
                            Desde creación OT:{' '}
                            <strong className="font-mono-tabular text-[#1A232C]">
                              {formatDurationCompact(selectedLine.otToCloseMs)}
                            </strong>{' '}
                            ·{' '}
                          </span>
                        )}
                        Orden {selectedLine.latestRow.ordVtas}:{' '}
                        {selectedLine.orderProgressLabel} pos. finalizadas
                        {selectedLine.intraSnapshotCount > 0 &&
                          ` · Consolidado en ${selectedLine.intraSnapshotCount} archivo(s) con múltiples filas`}
                      </div>
                    </div>
                  </div>

                  {/* Order Date -> Error Correction -> Work Start -> Close Milestones */}
                  <div className="grid grid-cols-1 gap-2 rounded-md border border-[#DDE2E7] bg-[#F8FAFB] p-3 text-[11px] sm:grid-cols-3">
                    <div>
                      <div className="font-semibold text-[#5A6877]">
                        Fecha Ord.Vtas. (SAP)
                      </div>
                      <div className="font-mono-tabular mt-0.5 font-semibold text-[#1A232C]">
                        {formatIsoDateShort(selectedLine.orderDateIso)}
                      </div>
                      <div className="text-[10px] text-[#5A6877]">
                        {selectedLine.isFinalized
                          ? `Ciclo total desde Ord.Vtas.: ${formatDurationCompact(
                              selectedLine.orderToCloseMs
                            )}`
                          : `Abierta desde Ord.Vtas.: ${formatDurationCompact(
                              selectedLine.orderOpenElapsedMs
                            )}`}
                      </div>
                    </div>

                    <div>
                      <div className="font-semibold text-[#5A6877]">
                        Inicio de trabajo
                      </div>
                      <div className="font-mono-tabular mt-0.5 font-semibold text-[#056572]">
                        {selectedLine.workStarted && selectedLine.workStartedIso
                          ? formatShortDateTime(selectedLine.workStartedIso)
                          : 'Aún no iniciado'}
                      </div>
                      <div className="text-[10px] text-[#5A6877]">
                        {selectedLine.workStarted ? (
                          <>
                            Espera previa:{' '}
                            <strong className="font-mono-tabular text-[#1A232C]">
                              {formatDurationCompact(
                                selectedLine.orderToWorkStartMs
                              )}
                            </strong>
                            {selectedLine.workToCloseMs !== null && (
                              <>
                                {' '}
                                · Depósito:{' '}
                                <strong className="font-mono-tabular text-[#4D7C0F]">
                                  {formatDurationCompact(
                                    selectedLine.workToCloseMs
                                  )}
                                </strong>
                              </>
                            )}{' '}
                            (
                            {selectedLine.workStartSource === 'picking_bulto'
                              ? 'Picking/Bulto'
                              : 'OT Trabajada'}
                            )
                          </>
                        ) : (
                          'Sin picking, bulto ni OT trabajada'
                        )}
                      </div>
                    </div>

                    <div>
                      <div className="font-semibold text-[#5A6877]">
                        Error al emitir OT
                      </div>
                      {!selectedLine.hadError ? (
                        <div className="mt-0.5 text-[#5A6877]">
                          Sin errores registrados
                        </div>
                      ) : selectedLine.errorResolved ? (
                        <>
                          <div className="mt-0.5 font-semibold text-[#4D7C0F]">
                            Corregido (en{' '}
                            <span className="font-mono-tabular">
                              {formatDurationCompact(
                                selectedLine.orderToErrorResolvedMs
                              )}
                            </span>{' '}
                            desde Ord.Vtas.)
                          </div>
                          <div className="truncate text-[10px] text-[#5A6877]">
                            Duración error:{' '}
                            {formatDurationCompact(selectedLine.errorDurationMs)}{' '}
                            · {selectedLine.firstErrorMessage}
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="mt-0.5 font-semibold text-[#DC2626]">
                            Pendiente de resolución
                          </div>
                          <div className="truncate text-[10px] text-[#5A6877]">
                            {selectedLine.firstErrorMessage}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Due Date Rule Explanation */}
                <div className="border-t border-[#DDE2E7] pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#1A232C]">
                      Evaluación de Fecha de Vencimiento
                    </span>
                    <span
                      className={`text-xs font-semibold ${
                        selectedLine.currentDueDate.state === 'vencido'
                          ? 'text-[#DC2626]'
                          : selectedLine.currentDueDate.state ===
                            'proximo_vencer'
                          ? 'text-[#B45309]'
                          : selectedLine.currentDueDate.state === 'en_termino'
                          ? 'text-[#4D7C0F]'
                          : 'text-[#5A6877]'
                      }`}
                    >
                      {selectedLine.currentDueDate.label}
                    </span>
                  </div>
                  <div className="mt-1.5 text-[11px] leading-relaxed text-[#5A6877]">
                    {selectedLine.currentDueDate.applies ? (
                      <>
                        Activado por estado{' '}
                        <strong className="text-[#1A232C]">
                          {selectedLine.currentDueDate.matchedStatus}
                        </strong>{' '}
                        · Regla{' '}
                        <strong className="font-mono-tabular text-[#1A232C]">
                          {selectedLine.currentDueDate.ruleApplied}
                        </strong>{' '}
                        · Fecha base:{' '}
                        <span className="font-mono-tabular text-[#1A232C]">
                          {formatIsoDateShort(
                            selectedLine.currentDueDate.baseDateIso
                          )}
                        </span>{' '}
                        · Base + días:{' '}
                        <span className="font-mono-tabular text-[#1A232C]">
                          {formatIsoDateShort(
                            selectedLine.currentDueDate.rawDueDateIso
                          )}
                        </span>{' '}
                        · Tope (
                        {dueDateConfig.floorMode === 'today'
                          ? 'HOY'
                          : 'Snapshot'}
                        ):{' '}
                        <span className="font-mono-tabular text-[#1A232C]">
                          {formatIsoDateShort(
                            selectedLine.currentDueDate.floorDateIso
                          )}
                        </span>
                        {selectedLine.currentDueDate.wasFloored &&
                          ' · Se aplicó tope mínimo MAX()'}
                        {selectedLine.dueDatePostponedCount > 0 &&
                          ` · Postergado ${selectedLine.dueDatePostponedCount} vez/veces entre snapshots`}
                      </>
                    ) : (
                      <>
                        Estado/clasificación actual (
                        <strong className="text-[#1A232C]">
                          {selectedLine.latestRow.descripcionAnalisis ||
                            selectedLine.latestRow.estadoOT ||
                            'Sin estado'}
                        </strong>
                        ): no corresponde a{' '}
                        {dueDateConfig.triggerStatuses.join(' / ')}; queda sin
                        vencimiento pendiente.
                      </>
                    )}
                  </div>
                </div>

                {/* Chronological Snapshot-by-Snapshot Diff Timeline */}
                <div className="border-t border-[#DDE2E7] pt-3">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#1A232C]">
                    <History className="h-3.5 w-3.5 text-[#0099A8]" />
                    <span>
                      Recorrido entre Snapshots ({selectedLine.history.length})
                    </span>
                  </div>

                  <div className="mt-2.5 max-h-[380px] space-y-2.5 overflow-y-auto pr-1">
                    {selectedLine.history.map((entry, idx) => (
                      <div
                        key={entry.snapshotId}
                        className="rounded-md border border-[#DDE2E7] bg-[#F8FAFB] p-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <span className="font-mono-tabular font-semibold text-[#056572]">
                              #{idx + 1} ·{' '}
                              {formatShortDateTime(entry.timestamp_snapshot)}
                            </span>
                            <div className="font-mono-tabular truncate text-[11px] text-[#5A6877]">
                              {entry.archivo_origen}
                            </div>
                          </div>
                          <div className="text-right text-[11px]">
                            <span
                              className={
                                entry.isFinalized
                                  ? 'font-semibold text-[#4D7C0F]'
                                  : 'font-semibold text-[#0099A8]'
                              }
                            >
                              {entry.isFinalized
                                ? 'Ciclo Finalizado'
                                : entry.row.descripcionAnalisis ||
                                  entry.row.estadoOT ||
                                  'En proceso'}
                            </span>
                            {entry.dueDate.dueDateIso && (
                              <div className="font-mono-tabular text-[#5A6877]">
                                Venc.:{' '}
                                {formatIsoDateShort(entry.dueDate.dueDateIso)}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="font-mono-tabular mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#5A6877]">
                          <span>
                            OT:{' '}
                            <strong className="text-[#1A232C]">
                              {entry.row.estadoOT || '—'}
                            </strong>
                          </span>
                          <span>
                            Ent.:{' '}
                            <strong className="text-[#1A232C]">
                              {entry.row.estadoEnt || '—'}
                            </strong>
                          </span>
                          <span>
                            Picking:{' '}
                            <strong className="text-[#1A232C]">
                              {entry.row.cantPicking}
                            </strong>
                          </span>
                          <span>
                            Bulto:{' '}
                            <strong className="text-[#1A232C]">
                              {entry.row.nroBulto || '—'}
                            </strong>
                          </span>
                          <span>
                            Est.Bulto:{' '}
                            <strong className="text-[#1A232C]">
                              {entry.row.estBulto || '—'}
                            </strong>
                          </span>
                        </div>

                        {entry.changes.length > 0 && (
                          <div className="mt-2 space-y-1 border-t border-[#DDE2E7] pt-2">
                            {entry.changes.map((chg, cIdx) => (
                              <div
                                key={`${chg.field}-${cIdx}`}
                                className={`flex flex-wrap items-center gap-1.5 text-[11px] ${
                                  chg.kind === 'due_postponed'
                                    ? 'font-semibold text-[#B45309]'
                                    : chg.kind === 'progress'
                                    ? 'font-semibold text-[#4D7C0F]'
                                    : chg.kind === 'alert'
                                    ? 'font-semibold text-[#DC2626]'
                                    : 'text-[#1A232C]'
                                }`}
                              >
                                <span>{chg.field}:</span>
                                <span className="font-mono-tabular text-[#5A6877]">
                                  {chg.from}
                                </span>
                                <ArrowRight className="h-3 w-3 shrink-0" />
                                <span className="font-mono-tabular">
                                  {chg.to}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </>
      ) : (
        /* Order-level Master-Detail (Preserved & Enhanced with line_id + cycle link) */
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div
            className={`rounded-md border border-[#DDE2E7] bg-white ${
              selectedOrder ? 'xl:col-span-6' : 'xl:col-span-12'
            }`}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#DDE2E7] bg-[#F8FAFB] text-[#5A6877]">
                    <th className="py-2.5 pl-4 pr-2 font-semibold">Ord.Vtas.</th>
                    <th className="py-2.5 px-2 font-semibold">Tipo / Clase</th>
                    <th className="py-2.5 px-2 font-semibold">Solicitante</th>
                    <th className="py-2.5 px-2 text-right font-semibold">
                      Posiciones
                    </th>
                    {!selectedOrder && (
                      <>
                        <th className="py-2.5 px-2 font-semibold">Entregas / OTs</th>
                        <th className="py-2.5 px-2 font-semibold">Bultos</th>
                      </>
                    )}
                    <th className="py-2.5 px-2 text-right font-semibold">Valor</th>
                    <th className="py-2.5 pl-2 pr-4 font-semibold">Confirmación</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOrders.length === 0 ? (
                    <tr>
                      <td
                        colSpan={selectedOrder ? 6 : 8}
                        className="py-10 text-center text-sm text-[#5A6877]"
                      >
                        No se encontraron órdenes con los criterios aplicados.
                      </td>
                    </tr>
                  ) : (
                    filteredOrders.slice(0, visibleLimit).map((ord) => {
                      const isSelected = ord.ordVtas === selectedOrdVtas;
                      return (
                        <tr
                          key={ord.ordVtas}
                          onClick={() => onSelectOrdVtas(ord.ordVtas)}
                          className={`cursor-pointer border-b border-[#EFEFEF] transition-colors ${
                            isSelected
                              ? 'bg-[#0099A8]/10'
                              : 'hover:bg-[#F8FAFB]'
                          }`}
                        >
                          <td className="font-mono-tabular py-2.5 pl-4 pr-2 font-semibold text-[#056572]">
                            <div className="flex items-center gap-1">
                              <span>{ord.ordVtas}</span>
                              <ChevronRight className="h-3.5 w-3.5 opacity-60" />
                            </div>
                          </td>
                          <td className="py-2.5 px-2 text-[#1A232C] whitespace-nowrap">
                            {ord.tipo} · {ord.claseOrdVtas}
                          </td>
                          <td className="max-w-[180px] truncate py-2.5 px-2 text-[#1A232C]">
                            {ord.solicitante || '—'}
                          </td>
                          <td className="font-mono-tabular py-2.5 px-2 text-right text-[#1A232C] whitespace-nowrap">
                            {ord.finalizedPositions}/{ord.totalPositions}
                          </td>
                          {!selectedOrder && (
                            <>
                              <td className="font-mono-tabular max-w-[160px] truncate py-2.5 px-2 text-[#5A6877]">
                                {ord.entregas.join(', ') || '—'} /{' '}
                                {ord.ots.join(', ') || '—'}
                              </td>
                              <td className="font-mono-tabular max-w-[130px] truncate py-2.5 px-2 text-[#5A6877]">
                                {ord.bultos.join(', ') || 'Sin bulto'}
                              </td>
                            </>
                          )}
                          <td className="font-mono-tabular py-2.5 px-2 text-right text-[#1A232C] whitespace-nowrap">
                            {formatMoney(ord.totalValueOT, ord.currency)}
                          </td>
                          <td className="py-2.5 pl-2 pr-4 whitespace-nowrap">
                            {ord.confirmationStatus === 'CONFIRMADO' ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-[#4D7C0F]">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Confirmado
                              </span>
                            ) : ord.confirmationStatus === 'CON_ERROR_OT' ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-[#B45309]">
                                <AlertTriangle className="h-3.5 w-3.5" />
                                Error OT
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 font-semibold text-[#0099A8]">
                                <Clock className="h-3.5 w-3.5" />
                                {CONFIRM_LABELS[ord.confirmationStatus]}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {selectedOrder && (
            <div className="space-y-4 rounded-md border border-[#DDE2E7] bg-white p-5 xl:col-span-6">
              <div className="flex items-start justify-between gap-4 border-b border-[#DDE2E7] pb-4">
                <div>
                  <div className="text-xs font-semibold text-[#056572]">
                    Trazabilidad de Pedido · {selectedOrder.tipo} ·{' '}
                    {selectedOrder.claseOrdVtas}
                  </div>
                  <h2 className="font-mono-tabular mt-0.5 text-lg font-bold text-[#1A232C]">
                    Ord.Vtas. {selectedOrder.ordVtas}
                  </h2>
                  <div className="mt-1 text-xs text-[#5A6877]">
                    Solicitante:{' '}
                    <strong className="text-[#1A232C]">
                      {selectedOrder.solicitante || '—'}
                    </strong>{' '}
                    · Fecha pedido:{' '}
                    <span className="font-mono-tabular">
                      {selectedOrder.fechaOrdVtas || '—'}
                    </span>{' '}
                    · Reparto:{' '}
                    <span className="font-mono-tabular">
                      {selectedOrder.fechaReparto || '—'}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectOrdVtas(null)}
                  className="rounded-md border border-[#DDE2E7] p-1.5 text-[#5A6877] hover:bg-[#EFEFEF]"
                  aria-label="Cerrar detalle de trazabilidad"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div>
                <div className="text-xs font-semibold text-[#1A232C]">
                  Avance de Etapas (mínimo común de posiciones)
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {STAGE_STEPS.map((step, idx) => {
                    const completed = idx <= stageStepIndex;
                    const isCurrent = idx === stageStepIndex;
                    return (
                      <div
                        key={step.key}
                        className={`rounded-md border px-2.5 py-2 text-xs ${
                          completed
                            ? isCurrent
                              ? 'border-[#0099A8] bg-[#0099A8]/10 font-semibold text-[#056572]'
                              : 'border-[#8FBF4C]/60 bg-[#8FBF4C]/10 text-[#3F6212]'
                            : 'border-[#DDE2E7] bg-[#F8FAFB] text-[#5A6877]'
                        }`}
                      >
                        {step.label}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-bold text-[#1A232C]">
                    Posiciones del Pedido ({selectedOrder.finalizedPositions}/
                    {selectedOrder.totalPositions} finalizadas)
                  </span>
                  <span className="text-[#5A6877]">
                    Clic en line_id para ver recorrido completo
                  </span>
                </div>
                <div className="overflow-x-auto rounded-md border border-[#DDE2E7]">
                  <table className="w-full text-left text-[11px]">
                    <thead>
                      <tr className="border-b border-[#DDE2E7] bg-[#F8FAFB] text-[#5A6877]">
                        <th className="py-2 px-2.5 font-semibold">Pos. / line_id</th>
                        <th className="py-2 px-2.5 font-semibold">Material</th>
                        <th className="py-2 px-2.5 text-right font-semibold">
                          Asig / Pick
                        </th>
                        <th className="py-2 px-2.5 font-semibold">Entrega / OT</th>
                        <th className="py-2 px-2.5 font-semibold">Bulto y Estado</th>
                        <th className="py-2 px-2.5 font-semibold">Vencimiento</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedOrder.lines.map((line) => {
                        const finalized = isLineFinalized(line);
                        const dueEval = evaluateDueDate(line, dueDateConfig);
                        const { lineId } = computeLineId(line, lineIdConfig);
                        return (
                          <tr
                            key={line.rowKey}
                            className="border-b border-[#EFEFEF] last:border-b-0"
                          >
                            <td className="py-2 px-2.5">
                              <div className="font-mono-tabular font-semibold text-[#1A232C]">
                                Pos. {line.posOrdVtas}
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectLineId(lineId);
                                  setViewMode('lines');
                                }}
                                className="font-mono-tabular max-w-[140px] truncate text-[10px] font-semibold text-[#0099A8] hover:underline"
                                title={lineId}
                              >
                                {lineId}
                              </button>
                            </td>
                            <td className="py-2 px-2.5">
                              <div className="font-mono-tabular font-semibold text-[#1A232C]">
                                {line.material}
                              </div>
                              <div className="max-w-[150px] truncate text-[#5A6877]">
                                {line.textoBreveMaterial}
                              </div>
                            </td>
                            <td className="font-mono-tabular py-2 px-2.5 text-right text-[#1A232C]">
                              {line.cantAsig} / {line.cantPicking}
                            </td>
                            <td className="font-mono-tabular py-2 px-2.5 text-[#5A6877]">
                              <div>Ent: {line.entrega || '—'}</div>
                              <div>OT: {line.numOT || 'Sin OT'}</div>
                              {line.errorEmitirOT && (
                                <div className="font-sans font-semibold text-[#B45309]">
                                  {line.errorEmitirOT}
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-2.5">
                              <div className="font-mono-tabular font-semibold text-[#1A232C]">
                                {hasValidBulto(line.nroBulto)
                                  ? line.nroBulto
                                  : 'Sin bulto'}
                              </div>
                              <div
                                className={
                                  finalized
                                    ? 'font-semibold text-[#4D7C0F]'
                                    : isCycleFinalized(line.estBulto)
                                    ? 'text-[#056572]'
                                    : 'text-[#5A6877]'
                                }
                              >
                                {line.estBulto || 'Pendiente'}
                              </div>
                            </td>
                            <td
                              className={`py-2 px-2.5 ${
                                dueEval.state === 'vencido'
                                  ? 'font-semibold text-[#DC2626]'
                                  : dueEval.state === 'proximo_vencer'
                                  ? 'font-semibold text-[#B45309]'
                                  : 'text-[#5A6877]'
                              }`}
                            >
                              {dueEval.label}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#1A232C]">
                  <History className="h-3.5 w-3.5 text-[#0099A8]" />
                  <span>
                    Evolución entre Snapshots del Pedido ({snapshotHistory.length})
                  </span>
                </div>
                <div className="mt-2 space-y-2">
                  {snapshotHistory.map((snap) => (
                    <div
                      key={snap.snapshotId}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#DDE2E7] bg-[#F8FAFB] px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-mono-tabular truncate font-semibold text-[#1A232C]">
                          {snap.archivo_origen}
                        </div>
                        <div className="text-[11px] text-[#5A6877]">
                          Corte: {formatShortDateTime(snap.timestamp_snapshot)}
                        </div>
                      </div>
                      <div className="font-mono-tabular flex items-center gap-3 text-[11px]">
                        <span>
                          OTs: <strong>{snap.withOT}/{snap.totalPositions}</strong>
                        </span>
                        <span>
                          Bultos:{' '}
                          <strong>{snap.withBulto}/{snap.totalPositions}</strong>
                        </span>
                        <span
                          className={
                            snap.isConfirmed
                              ? 'font-sans font-semibold text-[#4D7C0F]'
                              : 'font-sans font-semibold text-[#0099A8]'
                          }
                        >
                          {snap.isConfirmed
                            ? 'Confirmado'
                            : `${snap.finalized}/${snap.totalPositions} fin.`}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
