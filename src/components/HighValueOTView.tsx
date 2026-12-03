import { useMemo } from 'react';
import {
  AlertTriangle,
  Download,
  ExternalLink,
  SlidersHorizontal,
} from 'lucide-react';
import { formatMoney } from '../lib/analytics';
import {
  AMOUNT_COLUMN_LABELS,
  type AmountColumnKey,
  type HighValueConfig,
  type HighValueOTItem,
} from '../types/logistics';

interface HighValueOTViewProps {
  config: HighValueConfig;
  onChangeConfig: (next: HighValueConfig) => void;
  effectiveThreshold: number;
  totalEvaluatedOTLines: number;
  items: HighValueOTItem[];
  onInspectOrder: (ordVtas: string) => void;
  onInspectLine?: (lineId: string) => void;
}

export function HighValueOTView({
  config,
  onChangeConfig,
  effectiveThreshold,
  totalEvaluatedOTLines,
  items,
  onInspectOrder,
  onInspectLine,
}: HighValueOTViewProps) {
  const summaryStats = useMemo(() => {
    let criticalCount = 0;
    let totalAmount = 0;
    for (const item of items) {
      if (item.severity === 'critica') criticalCount++;
      totalAmount += item.referenceAmount;
    }
    return {
      criticalCount,
      totalAmount,
      currency: items[0]?.currency || 'ARS',
    };
  }, [items]);

  const handleExportCsv = () => {
    const headers = [
      'line_id',
      'Severidad',
      'Num. OT',
      'Pos.OT',
      'Ord.Vtas.',
      'Pos.Ord.Vtas.',
      'Tipo',
      'Clase Ord.Vtas.',
      'Solicitante',
      'Material',
      'Fecha creación OT',
      'Hora creación OT',
      'Antigüedad (h)',
      `Importe (${AMOUNT_COLUMN_LABELS[config.amountColumn]})`,
      'Moneda',
      'Nro. Bulto',
      'Est.Bulto',
      'Cant.Picking',
      'Motivo de Alerta',
      'Vencimiento Calculado',
      'Archivo Snapshot',
    ];

    const escapeCsv = (val: string | number | null) => {
      const s = val === null || val === undefined ? '' : String(val);
      return `"${s.replace(/"/g, '""')}"`;
    };

    const lines = [
      headers.map(escapeCsv).join(';'),
      ...items.map((it) =>
        [
          it.lineId,
          it.severity.toUpperCase(),
          it.row.numOT || 'Sin OT',
          it.row.posOT,
          it.row.ordVtas,
          it.row.posOrdVtas,
          it.row.tipo,
          it.row.claseOrdVtas,
          it.row.solicitante,
          it.row.material,
          it.row.fechaCreacionOT || '',
          it.row.horaCreacionOT || '',
          it.elapsedHours !== null ? it.elapsedHours.toFixed(1) : '',
          it.referenceAmount,
          it.currency,
          it.row.nroBulto,
          it.row.estBulto,
          it.row.cantPicking,
          it.reasons.join(' | '),
          it.dueDateStatus.label,
          it.row.archivo_origen,
        ]
          .map(escapeCsv)
          .join(';')
      ),
    ];

    const blob = new Blob(['\uFEFF' + lines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `OCASA_OTs_Alto_Valor_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Interactive Configuration Panel */}
      <section className="rounded-md border border-[#DDE2E7] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DDE2E7] pb-3.5">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-[#0099A8]" />
            <h2 className="text-sm font-bold text-[#1A232C]">
              Parámetros de Detección de OTs de Alto Valor
            </h2>
          </div>
          <div className="font-mono-tabular text-xs text-[#5A6877]">
            Corte aplicado:{' '}
            <strong className="text-[#056572]">
              {formatMoney(effectiveThreshold, summaryStats.currency)}
            </strong>{' '}
            sobre {totalEvaluatedOTLines} líneas evaluadas
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {/* Reference Amount Column */}
          <div>
            <label
              htmlFor="hv-amount-col"
              className="block text-xs font-semibold text-[#1A232C]"
            >
              Columna de importe de referencia
            </label>
            <select
              id="hv-amount-col"
              value={config.amountColumn}
              onChange={(e) =>
                onChangeConfig({
                  ...config,
                  amountColumn: e.target.value as AmountColumnKey,
                })
              }
              className="mt-1.5 w-full rounded-md border border-[#DDE2E7] bg-white px-3 py-2 text-xs text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
            >
              {(Object.keys(AMOUNT_COLUMN_LABELS) as AmountColumnKey[]).map(
                (key) => (
                  <option key={key} value={key}>
                    {AMOUNT_COLUMN_LABELS[key]}
                  </option>
                )
              )}
            </select>
            <p className="mt-1 text-[11px] text-[#5A6877]">
              Permite alternar si algún reporte prioriza Imp.Asig. o Importe OT.
            </p>
          </div>

          {/* Threshold Mode & Value */}
          <div>
            <label className="block text-xs font-semibold text-[#1A232C]">
              Umbral de valorizado
            </label>
            <div className="mt-1.5 flex items-center gap-2">
              <select
                aria-label="Modo de umbral"
                value={config.thresholdMode}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    thresholdMode: e.target.value as 'fixed' | 'percentile',
                  })
                }
                className="rounded-md border border-[#DDE2E7] bg-white px-2.5 py-2 text-xs font-medium text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
              >
                <option value="percentile">Percentil</option>
                <option value="fixed">Monto fijo</option>
              </select>

              {config.thresholdMode === 'percentile' ? (
                <select
                  aria-label="Percentil"
                  value={config.percentileThreshold}
                  onChange={(e) =>
                    onChangeConfig({
                      ...config,
                      percentileThreshold: Number(e.target.value),
                    })
                  }
                  className="font-mono-tabular flex-1 rounded-md border border-[#DDE2E7] bg-white px-2.5 py-2 text-xs text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
                >
                  <option value={50}>P50 (Mediana)</option>
                  <option value={75}>P75 (Top 25%)</option>
                  <option value={80}>P80 (Top 20%)</option>
                  <option value={85}>P85 (Top 15%)</option>
                  <option value={90}>P90 (Top 10%)</option>
                  <option value={95}>P95 (Top 5%)</option>
                </select>
              ) : (
                <input
                  type="number"
                  min={0}
                  step={5000}
                  value={config.fixedThreshold}
                  onChange={(e) =>
                    onChangeConfig({
                      ...config,
                      fixedThreshold: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="font-mono-tabular w-full rounded-md border border-[#DDE2E7] bg-white px-3 py-2 text-xs text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
                />
              )}
            </div>
            <p className="mt-1 text-[11px] text-[#5A6877]">
              Solo evalúa posiciones cuyo importe supere este umbral.
            </p>
          </div>

          {/* Max Hours & Reference Clock */}
          <div>
            <label
              htmlFor="hv-max-hours"
              className="block text-xs font-semibold text-[#1A232C]"
            >
              Tiempo máx. sin cierre desde OT (horas)
            </label>
            <div className="mt-1.5 flex items-center gap-2">
              <input
                id="hv-max-hours"
                type="number"
                min={1}
                max={720}
                value={config.maxHoursSinceOT}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    maxHoursSinceOT: Math.max(1, Number(e.target.value) || 1),
                  })
                }
                className="font-mono-tabular w-24 rounded-md border border-[#DDE2E7] bg-white px-3 py-2 text-xs text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
              />
              <select
                aria-label="Reloj de referencia"
                value={config.referenceClock}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    referenceClock: e.target.value as 'snapshot' | 'now',
                  })
                }
                className="flex-1 rounded-md border border-[#DDE2E7] bg-white px-2.5 py-2 text-xs text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
              >
                <option value="snapshot">Medido al Snapshot</option>
                <option value="now">Medido a Hoy</option>
              </select>
            </div>
            <p className="mt-1 text-[11px] text-[#5A6877]">
              Calculado desde Fecha + Hora creación OT.
            </p>
          </div>

          {/* Operational Criteria */}
          <div className="space-y-2 pt-0.5">
            <div className="text-xs font-semibold text-[#1A232C]">
              Criterios operativos de demora
            </div>
            <label className="flex items-center gap-2 text-xs text-[#1A232C]">
              <input
                type="checkbox"
                checked={config.requireNotFinalizedBulto}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    requireNotFinalizedBulto: e.target.checked,
                  })
                }
                className="h-3.5 w-3.5 accent-[#0099A8]"
              />
              <span>Solo bultos sin cierre finalizado</span>
            </label>
            <label className="flex items-center gap-2 text-xs text-[#1A232C]">
              <input
                type="checkbox"
                checked={config.requireZeroPickingOrOpenOT}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    requireZeroPickingOrOpenOT: e.target.checked,
                  })
                }
                className="h-3.5 w-3.5 accent-[#0099A8]"
              />
              <span>Sin picking / OT abierta</span>
            </label>
            <label className="flex items-center gap-2 text-xs text-[#1A232C]">
              <input
                type="checkbox"
                checked={config.includeOTWithError}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    includeOTWithError: e.target.checked,
                  })
                }
                className="h-3.5 w-3.5 accent-[#0099A8]"
              />
              <span>Incluir errores al emitir OT</span>
            </label>
          </div>
        </div>
      </section>

      {/* Summary & Export */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-md border border-[#DDE2E7] bg-white p-4">
          <div className="text-xs font-semibold text-[#5A6877]">
            OTs / Líneas en Alerta
          </div>
          <div className="font-mono-tabular mt-1.5 text-2xl font-bold text-[#1A232C]">
            {items.length}
          </div>
          <div className="mt-1 text-xs text-[#5A6877]">
            <span className="font-mono-tabular font-semibold text-[#B45309]">
              {summaryStats.criticalCount}
            </span>{' '}
            severidad crítica
          </div>
        </div>

        <div className="rounded-md border border-[#DDE2E7] bg-white p-4">
          <div className="text-xs font-semibold text-[#5A6877]">
            Valorizado Comprometido
          </div>
          <div className="font-mono-tabular mt-1.5 text-2xl font-bold text-[#056572]">
            {formatMoney(summaryStats.totalAmount, summaryStats.currency)}
          </div>
          <div className="mt-1 text-xs text-[#5A6877]">
            Columna: {AMOUNT_COLUMN_LABELS[config.amountColumn]}
          </div>
        </div>

        <div className="flex items-center justify-between rounded-md border border-[#DDE2E7] bg-white p-4">
          <div>
            <div className="text-xs font-semibold text-[#1A232C]">
              Exportar seguimiento
            </div>
            <div className="mt-0.5 text-xs text-[#5A6877]">
              Descarga CSV con motivos y vencimientos
            </div>
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={items.length === 0}
            className="inline-flex items-center gap-2 rounded-md bg-[#0099A8] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#056572] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Exportar CSV</span>
          </button>
        </div>
      </section>

      {/* Alert Table */}
      <section className="rounded-md border border-[#DDE2E7] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#DDE2E7] bg-[#F8FAFB] text-[#5A6877]">
                <th className="py-2.5 pl-4 pr-2 font-semibold">Prioridad</th>
                <th className="py-2.5 px-2 font-semibold">OT / Ord.Vtas.</th>
                <th className="py-2.5 px-2 font-semibold">Tipo / Clase</th>
                <th className="py-2.5 px-2 font-semibold">Solicitante y Material</th>
                <th className="py-2.5 px-2 font-semibold">Creación OT</th>
                <th className="py-2.5 px-2 text-right font-semibold">Antig.</th>
                <th className="py-2.5 px-2 text-right font-semibold">
                  {AMOUNT_COLUMN_LABELS[config.amountColumn]}
                </th>
                <th className="py-2.5 px-2 font-semibold">Motivo detectado</th>
                <th className="py-2.5 pl-2 pr-4 font-semibold">
                  Vencimiento
                </th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="py-12 text-center text-sm text-[#5A6877]"
                  >
                    No se detectaron OTs de alto valor demoradas con los parámetros
                    actuales.
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr
                    key={item.row.rowKey}
                    className="border-b border-[#EFEFEF] hover:bg-[#F8FAFB]"
                  >
                    <td className="py-2.5 pl-4 pr-2 whitespace-nowrap">
                      {item.severity === 'critica' ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-[#B45309]">
                          <AlertTriangle className="h-3.5 w-3.5 text-[#D97706]" />
                          Crítica
                        </span>
                      ) : item.severity === 'alta' ? (
                        <span className="font-semibold text-[#056572]">
                          Alta
                        </span>
                      ) : (
                        <span className="font-medium text-[#5A6877]">
                          Observación
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          onInspectLine
                            ? onInspectLine(item.lineId)
                            : onInspectOrder(item.row.ordVtas)
                        }
                        className="group text-left"
                      >
                        <div className="font-mono-tabular font-semibold text-[#1A232C] group-hover:text-[#0099A8]">
                          {item.row.numOT
                            ? `OT ${item.row.numOT}`
                            : 'Sin OT emitida'}
                        </div>
                        <div className="font-mono-tabular flex items-center gap-1 text-[11px] text-[#056572]">
                          <span>
                            Ped. {item.row.ordVtas}/{item.row.posOrdVtas}
                          </span>
                          <ExternalLink className="h-3 w-3 opacity-70" />
                        </div>
                      </button>
                    </td>
                    <td className="py-2.5 px-2 whitespace-nowrap text-[#1A232C]">
                      {item.row.tipo} · {item.row.claseOrdVtas}
                    </td>
                    <td className="max-w-[210px] py-2.5 px-2">
                      <div className="truncate font-medium text-[#1A232C]">
                        {item.row.solicitante}
                      </div>
                      <div className="truncate text-[11px] text-[#5A6877]">
                        {item.row.material} · {item.row.textoBreveMaterial}
                      </div>
                    </td>
                    <td className="font-mono-tabular py-2.5 px-2 whitespace-nowrap text-[#5A6877]">
                      {item.row.fechaCreacionOT || '—'}{' '}
                      {item.row.horaCreacionOT || ''}
                    </td>
                    <td className="font-mono-tabular py-2.5 px-2 text-right whitespace-nowrap text-[#1A232C]">
                      {item.elapsedHours !== null
                        ? `${item.elapsedHours.toFixed(1)} h`
                        : '—'}
                    </td>
                    <td className="font-mono-tabular py-2.5 px-2 text-right whitespace-nowrap font-semibold text-[#1A232C]">
                      {formatMoney(item.referenceAmount, item.currency)}
                    </td>
                    <td className="max-w-[230px] py-2.5 px-2 text-[#1A232C]">
                      {item.reasons.join(' · ')}
                    </td>
                    <td
                      className={`py-2.5 pl-2 pr-4 whitespace-nowrap ${
                        item.dueDateStatus.state === 'vencido'
                          ? 'font-semibold text-[#DC2626]'
                          : item.dueDateStatus.state === 'proximo_vencer'
                          ? 'font-semibold text-[#B45309]'
                          : 'text-[#5A6877]'
                      }`}
                    >
                      {item.dueDateStatus.label}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
