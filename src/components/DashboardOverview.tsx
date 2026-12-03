import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Layers,
  PackageCheck,
} from 'lucide-react';
import {
  buildMonthlyFluctuation,
  deriveLineStage,
  formatDurationCompact,
  formatMoney,
  isLineFinalized,
} from '../lib/analytics';
import type {
  HighValueOTItem,
  OrderSummary,
  OrderType,
  SapRow,
  UniqueLineAnalysisResult,
} from '../types/logistics';

interface DashboardOverviewProps {
  rows: SapRow[];
  orders: OrderSummary[];
  uniqueLineAnalysis: UniqueLineAnalysisResult;
  highValueAlerts: HighValueOTItem[];
  onNavigateToHighValue: () => void;
  onNavigateToLines: () => void;
  onSelectOrderForTraceability: (ordVtas: string) => void;
}

const TIPO_COLORS: Record<OrderType, string> = {
  LOCAL: '#0099A8',
  EXPORTACION: '#056572',
  GARANTIA: '#8FBF4C',
  DESCONOCIDO: '#94A3B8',
};

const TIPO_LABELS: Record<OrderType, string> = {
  LOCAL: 'Local',
  EXPORTACION: 'Exportación',
  GARANTIA: 'Garantía',
  DESCONOCIDO: 'Otro',
};

export function DashboardOverview({
  rows,
  orders,
  uniqueLineAnalysis,
  highValueAlerts,
  onNavigateToHighValue,
  onNavigateToLines,
  onSelectOrderForTraceability,
}: DashboardOverviewProps) {
  const uniqueLines = uniqueLineAnalysis.lines;
  const [chartTipoFilter, setChartTipoFilter] = useState<OrderType | 'ALL'>('ALL');
  const [chartClaseFilter, setChartClaseFilter] = useState<string>('ALL');
  const [chartMetric, setChartMetric] = useState<'orders' | 'lines'>('orders');
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);

  const uniqueClasses = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) {
      if (r.claseOrdVtas) set.add(r.claseOrdVtas);
    }
    return Array.from(set).sort();
  }, [rows]);

  const kpis = useMemo(() => {
    const totalOrders = orders.length;
    const confirmedOrders = orders.filter(
      (o) => o.confirmationStatus === 'CONFIRMADO'
    ).length;
    const inProgressOrders = orders.filter(
      (o) => o.confirmationStatus === 'EN_PROCESO'
    ).length;
    const errorOrders = orders.filter(
      (o) => o.confirmationStatus === 'CON_ERROR_OT'
    ).length;
    const pendingOrders = orders.filter(
      (o) => o.confirmationStatus === 'PENDIENTE'
    ).length;

    const totalLines = rows.length;
    const finalizedLines = rows.filter(isLineFinalized).length;
    const otErrorLines = rows.filter((r) => r.errorEmitirOT.trim().length > 0).length;

    const confirmRate =
      totalOrders > 0 ? Math.round((confirmedOrders / totalOrders) * 1000) / 10 : 0;
    const lineConfirmRate =
      totalLines > 0 ? Math.round((finalizedLines / totalLines) * 1000) / 10 : 0;

    return {
      totalOrders,
      confirmedOrders,
      inProgressOrders,
      errorOrders,
      pendingOrders,
      totalLines,
      finalizedLines,
      otErrorLines,
      confirmRate,
      lineConfirmRate,
    };
  }, [orders, rows]);

  const stageCounts = useMemo(() => {
    const counts = {
      CREACION_ASIGNACION: 0,
      ENTREGA_EMITIDA: 0,
      OT_EMITIDA: 0,
      PICKING_EN_CURSO: 0,
      BULTO_GENERADO: 0,
      CICLO_FINALIZADO: 0,
    };
    for (const row of rows) {
      counts[deriveLineStage(row)]++;
    }
    return [
      {
        key: 'CREACION_ASIGNACION',
        label: '1. Asignación / Reparto',
        count: counts.CREACION_ASIGNACION,
        color: '#94A3B8',
      },
      {
        key: 'ENTREGA_EMITIDA',
        label: '2. Entrega Emitida',
        count: counts.ENTREGA_EMITIDA,
        color: '#64748B',
      },
      {
        key: 'OT_EMITIDA',
        label: '3. OT Emitida',
        count: counts.OT_EMITIDA,
        color: '#056572',
      },
      {
        key: 'PICKING_EN_CURSO',
        label: '4. En Picking',
        count: counts.PICKING_EN_CURSO,
        color: '#0099A8',
      },
      {
        key: 'BULTO_GENERADO',
        label: '5. Bulto sin cierre',
        count: counts.BULTO_GENERADO,
        color: '#FFAB40',
      },
      {
        key: 'CICLO_FINALIZADO',
        label: '6. Ciclo control Finalizado',
        count: counts.CICLO_FINALIZADO,
        color: '#8FBF4C',
      },
    ];
  }, [rows]);

  const monthlySeries = useMemo(
    () => buildMonthlyFluctuation(rows, chartTipoFilter, chartClaseFilter),
    [rows, chartTipoFilter, chartClaseFilter]
  );

  const maxMonthlyValue = useMemo(() => {
    let max = 1;
    for (const m of monthlySeries) {
      const val = chartMetric === 'orders' ? m.ordersTotal : m.linesTotal;
      if (val > max) max = val;
    }
    return max;
  }, [monthlySeries, chartMetric]);

  const hoveredPoint = useMemo(
    () => monthlySeries.find((m) => m.monthKey === hoveredMonth) ?? null,
    [monthlySeries, hoveredMonth]
  );

  const highValueRiskTotal = useMemo(
    () => highValueAlerts.reduce((acc, item) => acc + item.referenceAmount, 0),
    [highValueAlerts]
  );

  const riskCurrency = highValueAlerts[0]?.currency || 'ARS';

  const lineCycleOverview = useMemo(() => {
    let finalized = 0;
    let cycleSum = 0;
    let cycleCount = 0;
    let open = 0;
    let openSum = 0;
    let openCount = 0;
    let dueActive = 0;
    let overdue = 0;
    let soon = 0;
    let postponed = 0;

    for (const l of uniqueLines) {
      if (l.isFinalized) {
        finalized++;
        if (l.cycleDurationMs !== null) {
          cycleSum += l.cycleDurationMs;
          cycleCount++;
        }
      } else {
        open++;
        if (l.openElapsedMs !== null) {
          openSum += l.openElapsedMs;
          openCount++;
        }
      }
      if (l.currentDueDate.applies) dueActive++;
      if (l.currentDueDate.state === 'vencido') overdue++;
      if (l.currentDueDate.state === 'proximo_vencer') soon++;
      if (l.dueDatePostponedCount > 0) postponed++;
    }

    return {
      total: uniqueLines.length,
      finalized,
      avgCycleMs: cycleCount > 0 ? cycleSum / cycleCount : null,
      open,
      avgOpenMs: openCount > 0 ? openSum / openCount : null,
      dueActive,
      overdue,
      soon,
      postponed,
    };
  }, [uniqueLines]);

  return (
    <div className="space-y-6">
      {/* 4-column KPI strip */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-md border border-[#DDE2E7] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#5A6877]">
            <span>Pedidos Únicos (Ord.Vtas.)</span>
            <Layers className="h-4 w-4 text-[#0099A8]" />
          </div>
          <div className="font-mono-tabular mt-2 text-3xl font-bold text-[#1A232C]">
            {kpis.totalOrders.toLocaleString('es-AR')}
          </div>
          <div className="mt-1.5 text-xs text-[#5A6877]">
            <span className="font-mono-tabular font-semibold text-[#1A232C]">
              {kpis.totalLines.toLocaleString('es-AR')}
            </span>{' '}
            posiciones / líneas consolidadas
          </div>
        </div>

        <div className="rounded-md border border-[#DDE2E7] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#5A6877]">
            <span>Confirmación Final de Pedidos</span>
            <PackageCheck className="h-4 w-4 text-[#8FBF4C]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2.5">
            <span className="font-mono-tabular text-3xl font-bold text-[#1A232C]">
              {kpis.confirmedOrders.toLocaleString('es-AR')}
            </span>
            <span className="font-mono-tabular text-sm font-semibold text-[#4D7C0F]">
              {kpis.confirmRate}%
            </span>
          </div>
          <div className="mt-1.5 text-xs text-[#5A6877]">
            100% posiciones con Nro. Bulto y Ciclo control Finalizado
          </div>
        </div>

        <div className="rounded-md border border-[#DDE2E7] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#5A6877]">
            <span>En Proceso / Con Error OT</span>
            <Clock className="h-4 w-4 text-[#056572]" />
          </div>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="font-mono-tabular text-3xl font-bold text-[#1A232C]">
              {kpis.inProgressOrders.toLocaleString('es-AR')}
            </span>
            <span className="text-xs text-[#5A6877]">
              ·{' '}
              <span className="font-mono-tabular font-semibold text-[#B45309]">
                {kpis.errorOrders}
              </span>{' '}
              con error OT
            </span>
          </div>
          <div className="mt-1.5 text-xs text-[#5A6877]">
            <span className="font-mono-tabular font-semibold text-[#1A232C]">
              {kpis.finalizedLines}/{kpis.totalLines}
            </span>{' '}
            líneas finalizadas ({kpis.lineConfirmRate}%)
          </div>
        </div>

        <button
          type="button"
          onClick={onNavigateToHighValue}
          className="rounded-md border border-[#DDE2E7] bg-white p-5 text-left transition-colors hover:border-[#0099A8]"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-[#5A6877]">
            <span>OTs Alto Valor en Alerta</span>
            <AlertTriangle className="h-4 w-4 text-[#FFAB40]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2.5">
            <span className="font-mono-tabular text-3xl font-bold text-[#1A232C]">
              {highValueAlerts.length.toLocaleString('es-AR')}
            </span>
            <span className="text-xs font-semibold text-[#0099A8]">
              Ver detalle →
            </span>
          </div>
          <div className="font-mono-tabular mt-1.5 truncate text-xs text-[#5A6877]">
            Valor expuesto: {formatMoney(highValueRiskTotal, riskCurrency)}
          </div>
        </button>
      </section>

      {/* Confirmation distribution + Stage pipeline */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-md border border-[#DDE2E7] bg-white p-5 lg:col-span-5">
          <h2 className="text-sm font-bold text-[#1A232C]">
            Estado de Confirmación por Pedido
          </h2>
          <p className="mt-0.5 text-xs text-[#5A6877]">
            Un pedido solo cuenta como confirmado cuando todas sus posiciones tienen
            bulto y cierre finalizado.
          </p>

          <div className="mt-5 space-y-3.5">
            {[
              {
                label: 'Confirmado (100% bulto finalizado)',
                count: kpis.confirmedOrders,
                color: '#8FBF4C',
              },
              {
                label: 'En Proceso operativo',
                count: kpis.inProgressOrders,
                color: '#0099A8',
              },
              {
                label: 'Con Error al emitir OT',
                count: kpis.errorOrders,
                color: '#FFAB40',
              },
              {
                label: 'Pendiente inicial',
                count: kpis.pendingOrders,
                color: '#94A3B8',
              },
            ].map((item) => {
              const pct =
                kpis.totalOrders > 0
                  ? Math.round((item.count / kpis.totalOrders) * 100)
                  : 0;
              return (
                <div key={item.label}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#1A232C]">{item.label}</span>
                    <span className="font-mono-tabular text-[#5A6877]">
                      <strong className="text-[#1A232C]">{item.count}</strong> ({pct}
                      %)
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-sm bg-[#EFEFEF]">
                    <div
                      className="h-full transition-all duration-300"
                      style={{ width: `${pct}%`, backgroundColor: item.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-md border border-[#DDE2E7] bg-white p-5 lg:col-span-7">
          <h2 className="text-sm font-bold text-[#1A232C]">
            Embudo de Trazabilidad por Posición / Línea
          </h2>
          <p className="mt-0.5 text-xs text-[#5A6877]">
            Distribución actual de las{' '}
            <span className="font-mono-tabular font-semibold text-[#1A232C]">
              {kpis.totalLines}
            </span>{' '}
            líneas según su etapa más avanzada en SAP.
          </p>

          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {stageCounts.map((stage) => {
              const pct =
                kpis.totalLines > 0
                  ? Math.round((stage.count / kpis.totalLines) * 100)
                  : 0;
              return (
                <div
                  key={stage.key}
                  className="flex flex-col justify-between rounded-md border border-[#DDE2E7] p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#1A232C]">
                      {stage.label}
                    </span>
                    <span className="font-mono-tabular text-sm font-bold text-[#1A232C]">
                      {stage.count}
                    </span>
                  </div>
                  <div className="mt-2.5 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-[#EFEFEF]">
                      <div
                        className="h-full"
                        style={{ width: `${pct}%`, backgroundColor: stage.color }}
                      />
                    </div>
                    <span className="font-mono-tabular w-9 text-right text-[11px] text-[#5A6877]">
                      {pct}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Unique Lines Cycle Time & Due Date Summary */}
      <section className="rounded-md border border-[#DDE2E7] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFEFEF] pb-3">
          <div>
            <h2 className="text-sm font-bold text-[#1A232C]">
              Ciclo de Líneas Únicas (line_id) y Vencimientos Activos
            </h2>
            <p className="mt-0.5 text-xs text-[#5A6877]">
              {uniqueLineAnalysis.snapshotCount} snapshots ·{' '}
              <span className="font-mono-tabular font-semibold text-[#1A232C]">
                {uniqueLineAnalysis.rawRowCount.toLocaleString('es-AR')}
              </span>{' '}
              filas analizadas →{' '}
              <span className="font-mono-tabular font-semibold text-[#1A232C]">
                {uniqueLines.length.toLocaleString('es-AR')}
              </span>{' '}
              líneas únicas (line_id) desde primera aparición hasta cierre de bulto.
            </p>
          </div>
          <button
            type="button"
            onClick={onNavigateToLines}
            className="text-xs font-semibold text-[#0099A8] hover:text-[#056572] whitespace-nowrap"
          >
            Explorar líneas únicas →
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <div className="text-xs font-semibold text-[#5A6877]">
              Líneas únicas detectadas
            </div>
            <div className="font-mono-tabular mt-1 text-xl font-bold text-[#1A232C]">
              {lineCycleOverview.total.toLocaleString('es-AR')}
            </div>
            <div className="mt-0.5 text-xs text-[#5A6877]">
              <strong className="font-mono-tabular text-[#4D7C0F]">
                {lineCycleOverview.finalized}
              </strong>{' '}
              con ciclo completo ·{' '}
              <strong className="font-mono-tabular text-[#0099A8]">
                {lineCycleOverview.open}
              </strong>{' '}
              abiertas
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-[#5A6877]">
              Tiempos promedio entre snapshots
            </div>
            <div className="font-mono-tabular mt-1 text-xl font-bold text-[#056572]">
              {formatDurationCompact(lineCycleOverview.avgCycleMs)}
            </div>
            <div className="mt-0.5 text-xs text-[#5A6877]">
              Cierre promedio · Abiertas:{' '}
              <strong className="font-mono-tabular text-[#1A232C]">
                {formatDurationCompact(lineCycleOverview.avgOpenMs)}
              </strong>
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-[#5A6877]">
              Vencimientos (OT NO TRABAJADAS / PARA EMITIR OT)
            </div>
            <div className="mt-1 flex items-baseline gap-2.5">
              <span className="font-mono-tabular text-xl font-bold text-[#1A232C]">
                {lineCycleOverview.dueActive.toLocaleString('es-AR')}
              </span>
              <span className="text-xs text-[#5A6877]">
                <strong className="font-mono-tabular text-[#DC2626]">
                  {lineCycleOverview.overdue} vencidas
                </strong>{' '}
                ·{' '}
                <strong className="font-mono-tabular text-[#B45309]">
                  {lineCycleOverview.soon} próximas
                </strong>
              </span>
            </div>
            <div className="mt-0.5 text-xs text-[#5A6877]">
              Postergadas entre snapshots:{' '}
              <strong className="font-mono-tabular text-[#1A232C]">
                {lineCycleOverview.postponed}
              </strong>
            </div>
          </div>
        </div>
      </section>

      {/* Monthly Fluctuation Section */}
      <section className="rounded-md border border-[#DDE2E7] bg-white p-5">
        <div className="flex flex-col gap-4 border-b border-[#DDE2E7] pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-sm font-bold text-[#1A232C]">
              Fluctuación Mensual de Pedidos y Líneas
            </h2>
            <p className="mt-0.5 text-xs text-[#5A6877]">
              Evolución mensual según Fecha Ord.Vtas., desglosada por tipo de orden
              y clase de orden de venta.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Metric segmented toggle */}
            <div className="flex items-center rounded-md border border-[#DDE2E7] bg-[#EFEFEF] p-0.5">
              <button
                type="button"
                onClick={() => setChartMetric('orders')}
                className={`rounded px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  chartMetric === 'orders'
                    ? 'bg-white text-[#056572]'
                    : 'text-[#5A6877] hover:text-[#1A232C]'
                }`}
              >
                Órdenes de Venta
              </button>
              <button
                type="button"
                onClick={() => setChartMetric('lines')}
                className={`rounded px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  chartMetric === 'lines'
                    ? 'bg-white text-[#056572]'
                    : 'text-[#5A6877] hover:text-[#1A232C]'
                }`}
              >
                Líneas / Posiciones
              </button>
            </div>

            {/* Tipo filter */}
            <div className="flex items-center rounded-md border border-[#DDE2E7] bg-[#EFEFEF] p-0.5">
              {(['ALL', 'LOCAL', 'EXPORTACION', 'GARANTIA'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setChartTipoFilter(t)}
                  className={`rounded px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    chartTipoFilter === t
                      ? 'bg-[#0099A8] text-white'
                      : 'text-[#5A6877] hover:text-[#1A232C]'
                  }`}
                >
                  {t === 'ALL' ? 'Todos' : TIPO_LABELS[t]}
                </button>
              ))}
            </div>

            {/* Clase Ord.Vtas. filter */}
            <select
              aria-label="Filtrar por Clase Ord.Vtas."
              value={chartClaseFilter}
              onChange={(e) => setChartClaseFilter(e.target.value)}
              className="rounded-md border border-[#DDE2E7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
            >
              <option value="ALL">Todas las clases</option>
              {uniqueClasses.map((cl) => (
                <option key={cl} value={cl}>
                  Clase: {cl}
                </option>
              ))}
            </select>
          </div>
        </div>

        {monthlySeries.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#5A6877]">
            No hay registros mensuales para la combinación de filtros seleccionada.
          </div>
        ) : (
          <div className="mt-5">
            {/* Legend + Hover detail */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-4">
                {(['LOCAL', 'EXPORTACION', 'GARANTIA'] as const).map((t) => (
                  <div key={t} className="flex items-center gap-1.5">
                    <span
                      className="inline-block h-3 w-3 rounded-sm"
                      style={{ backgroundColor: TIPO_COLORS[t] }}
                    />
                    <span className="font-medium text-[#1A232C]">
                      {TIPO_LABELS[t]}
                    </span>
                  </div>
                ))}
              </div>

              <div className="font-mono-tabular text-xs text-[#5A6877]">
                {hoveredPoint ? (
                  <span>
                    <strong className="text-[#1A232C]">
                      {hoveredPoint.monthLabel}
                    </strong>{' '}
                    · Local:{' '}
                    {chartMetric === 'orders'
                      ? hoveredPoint.byTipo.LOCAL.orders
                      : hoveredPoint.byTipo.LOCAL.lines}{' '}
                    · Exportación:{' '}
                    {chartMetric === 'orders'
                      ? hoveredPoint.byTipo.EXPORTACION.orders
                      : hoveredPoint.byTipo.EXPORTACION.lines}{' '}
                    · Garantía:{' '}
                    {chartMetric === 'orders'
                      ? hoveredPoint.byTipo.GARANTIA.orders
                      : hoveredPoint.byTipo.GARANTIA.lines}{' '}
                    · Confirmados: {hoveredPoint.confirmedOrders}/
                    {hoveredPoint.ordersTotal}
                  </span>
                ) : (
                  <span>Pasá el cursor sobre un mes para ver el desglose</span>
                )}
              </div>
            </div>

            {/* Interactive SVG Stacked Bar Chart */}
            <div className="w-full overflow-x-auto">
              <div className="min-w-[480px]">
                <svg
                  viewBox={`0 0 ${Math.max(520, monthlySeries.length * 110)} 230`}
                  className="h-56 w-full"
                  role="img"
                  aria-label="Gráfico de fluctuación mensual por tipo de orden"
                >
                  {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                    const y = 20 + (1 - ratio) * 165;
                    const labelVal = Math.round(maxMonthlyValue * ratio);
                    return (
                      <g key={ratio}>
                        <line
                          x1={42}
                          x2={Math.max(500, monthlySeries.length * 110 - 16)}
                          y1={y}
                          y2={y}
                          stroke="#E8ECEF"
                          strokeWidth={1}
                        />
                        <text
                          x={34}
                          y={y + 4}
                          textAnchor="end"
                          fill="#5A6877"
                          fontSize="10"
                          fontFamily="IBM Plex Mono, monospace"
                        >
                          {labelVal}
                        </text>
                      </g>
                    );
                  })}

                  {monthlySeries.map((point, index) => {
                    const chartWidth = Math.max(520, monthlySeries.length * 110);
                    const usableWidth = chartWidth - 64;
                    const slotWidth = usableWidth / monthlySeries.length;
                    const barWidth = Math.min(48, slotWidth * 0.52);
                    const x = 48 + index * slotWidth + (slotWidth - barWidth) / 2;
                    const baseY = 185;
                    const maxBarHeight = 165;

                    const valLocal =
                      chartMetric === 'orders'
                        ? point.byTipo.LOCAL.orders
                        : point.byTipo.LOCAL.lines;
                    const valExp =
                      chartMetric === 'orders'
                        ? point.byTipo.EXPORTACION.orders
                        : point.byTipo.EXPORTACION.lines;
                    const valGar =
                      chartMetric === 'orders'
                        ? point.byTipo.GARANTIA.orders
                        : point.byTipo.GARANTIA.lines;
                    const valOther =
                      chartMetric === 'orders'
                        ? point.byTipo.DESCONOCIDO.orders
                        : point.byTipo.DESCONOCIDO.lines;

                    const segments = [
                      { key: 'LOCAL', val: valLocal, color: TIPO_COLORS.LOCAL },
                      {
                        key: 'EXPORTACION',
                        val: valExp,
                        color: TIPO_COLORS.EXPORTACION,
                      },
                      {
                        key: 'GARANTIA',
                        val: valGar,
                        color: TIPO_COLORS.GARANTIA,
                      },
                      {
                        key: 'DESCONOCIDO',
                        val: valOther,
                        color: TIPO_COLORS.DESCONOCIDO,
                      },
                    ];

                    let currentY = baseY;
                    const totalVal =
                      chartMetric === 'orders' ? point.ordersTotal : point.linesTotal;
                    const isHovered = hoveredMonth === point.monthKey;

                    return (
                      <g
                        key={point.monthKey}
                        onMouseEnter={() => setHoveredMonth(point.monthKey)}
                        onMouseLeave={() => setHoveredMonth(null)}
                        className="cursor-pointer"
                      >
                        <rect
                          x={x - 8}
                          y={14}
                          width={barWidth + 16}
                          height={196}
                          fill={isHovered ? '#F4F8F9' : 'transparent'}
                          rx={4}
                        />
                        {segments.map((seg) => {
                          if (seg.val <= 0) return null;
                          const h = (seg.val / maxMonthlyValue) * maxBarHeight;
                          currentY -= h;
                          return (
                            <rect
                              key={seg.key}
                              x={x}
                              y={currentY}
                              width={barWidth}
                              height={Math.max(2, h)}
                              fill={seg.color}
                            />
                          );
                        })}

                        <text
                          x={x + barWidth / 2}
                          y={Math.max(14, currentY - 6)}
                          textAnchor="middle"
                          fill="#1A232C"
                          fontSize="11"
                          fontWeight="600"
                          fontFamily="IBM Plex Mono, monospace"
                        >
                          {totalVal}
                        </text>

                        <text
                          x={x + barWidth / 2}
                          y={204}
                          textAnchor="middle"
                          fill="#5A6877"
                          fontSize="11"
                          fontWeight="500"
                        >
                          {point.monthLabel}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>

            {/* Monthly table */}
            <div className="mt-4 overflow-x-auto border-t border-[#DDE2E7] pt-4">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#DDE2E7] text-[#5A6877]">
                    <th className="py-2 pr-3 font-semibold">Mes</th>
                    <th className="py-2 px-3 text-right font-semibold">Pedidos</th>
                    <th className="py-2 px-3 text-right font-semibold">Líneas</th>
                    <th className="py-2 px-3 text-right font-semibold">Confirmados</th>
                    <th className="py-2 px-3 text-right font-semibold">Local</th>
                    <th className="py-2 px-3 text-right font-semibold">Exportación</th>
                    <th className="py-2 px-3 text-right font-semibold">Garantía</th>
                    <th className="py-2 pl-3 font-semibold">Clases activas</th>
                  </tr>
                </thead>
                <tbody>
                  {monthlySeries.map((m) => (
                    <tr
                      key={m.monthKey}
                      className="border-b border-[#EFEFEF] hover:bg-[#F8FAFB]"
                    >
                      <td className="py-2 pr-3 font-semibold text-[#1A232C]">
                        {m.monthLabel}
                      </td>
                      <td className="font-mono-tabular py-2 px-3 text-right text-[#1A232C]">
                        {m.ordersTotal}
                      </td>
                      <td className="font-mono-tabular py-2 px-3 text-right text-[#1A232C]">
                        {m.linesTotal}
                      </td>
                      <td className="font-mono-tabular py-2 px-3 text-right text-[#4D7C0F]">
                        {m.confirmedOrders}
                      </td>
                      <td className="font-mono-tabular py-2 px-3 text-right text-[#5A6877]">
                        {chartMetric === 'orders'
                          ? m.byTipo.LOCAL.orders
                          : m.byTipo.LOCAL.lines}
                      </td>
                      <td className="font-mono-tabular py-2 px-3 text-right text-[#5A6877]">
                        {chartMetric === 'orders'
                          ? m.byTipo.EXPORTACION.orders
                          : m.byTipo.EXPORTACION.lines}
                      </td>
                      <td className="font-mono-tabular py-2 px-3 text-right text-[#5A6877]">
                        {chartMetric === 'orders'
                          ? m.byTipo.GARANTIA.orders
                          : m.byTipo.GARANTIA.lines}
                      </td>
                      <td className="py-2 pl-3 text-[#5A6877]">
                        {Object.entries(m.byClase)
                          .map(([cl, counts]) => `${cl} (${counts.orders})`)
                          .join(' · ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Quick Recent Priority Orders */}
      <section className="rounded-md border border-[#DDE2E7] bg-white p-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-[#1A232C]">
              Pedidos Recientes y Estado de Confirmación
            </h2>
            <p className="mt-0.5 text-xs text-[#5A6877]">
              Hacé clic en cualquier orden para abrir su trazabilidad completa y
              evolución entre snapshots.
            </p>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#DDE2E7] text-[#5A6877]">
                <th className="py-2.5 pr-3 font-semibold">Ord.Vtas.</th>
                <th className="py-2.5 px-3 font-semibold">Tipo / Clase</th>
                <th className="py-2.5 px-3 font-semibold">Solicitante</th>
                <th className="py-2.5 px-3 text-right font-semibold">
                  Pos. Finalizadas
                </th>
                <th className="py-2.5 px-3 text-right font-semibold">Valor OT</th>
                <th className="py-2.5 pl-3 font-semibold">Confirmación</th>
              </tr>
            </thead>
            <tbody>
              {orders.slice(0, 8).map((ord) => (
                <tr
                  key={ord.ordVtas}
                  onClick={() => onSelectOrderForTraceability(ord.ordVtas)}
                  className="cursor-pointer border-b border-[#EFEFEF] transition-colors hover:bg-[#F4F8F9]"
                >
                  <td className="font-mono-tabular py-2.5 pr-3 font-semibold text-[#056572]">
                    {ord.ordVtas}
                  </td>
                  <td className="py-2.5 px-3 text-[#1A232C]">
                    {ord.tipo} · {ord.claseOrdVtas}
                  </td>
                  <td className="max-w-[220px] truncate py-2.5 px-3 text-[#1A232C]">
                    {ord.solicitante || '—'}
                  </td>
                  <td className="font-mono-tabular py-2.5 px-3 text-right text-[#1A232C]">
                    {ord.finalizedPositions} / {ord.totalPositions}
                  </td>
                  <td className="font-mono-tabular py-2.5 px-3 text-right text-[#1A232C]">
                    {formatMoney(ord.totalValueOT, ord.currency)}
                  </td>
                  <td className="py-2.5 pl-3">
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
                      <span className="font-semibold text-[#0099A8]">
                        En proceso
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
