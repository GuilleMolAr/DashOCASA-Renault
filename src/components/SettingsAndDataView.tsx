import { useMemo, useState, type DragEvent } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CalendarClock,
  CheckCircle2,
  Download,
  FolderSync,
  KeyRound,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  computeLineId,
  formatIsoDateShort,
  formatShortDateTime,
} from '../lib/analytics';
import {
  DEFAULT_DUE_DATE_CONFIG,
  DEFAULT_LINE_ID_CONFIG,
} from '../lib/defaults';
import { generateSampleRc60Batch } from '../lib/sampleGenerator';
import {
  BASE_DATE_LABELS,
  EXPECTED_SAP_COLUMNS,
  type BaseDateColumnKey,
  type DriveSyncPreset,
  type DueDateClassOffset,
  type DueDateConfig,
  type DueDateFloorMode,
  type DueDateStatusSource,
  type FileLoadIssue,
  type LineIdConfig,
  type SapColumnName,
  type SapRow,
  type SnapshotMeta,
} from '../types/logistics';

interface SettingsAndDataViewProps {
  driveFolderId: string;
  onChangeDriveFolderId: (id: string) => void;
  driveSyncPreset: DriveSyncPreset;
  onChangeDriveSyncPreset: (preset: DriveSyncPreset) => void;
  driveDateFrom: string;
  onChangeDriveDateFrom: (val: string) => void;
  driveDateTo: string;
  onChangeDriveDateTo: (val: string) => void;
  driveDailyClosingOnly: boolean;
  onChangeDriveDailyClosingOnly: (val: boolean) => void;
  driveIncludeSubfolders: boolean;
  onChangeDriveIncludeSubfolders: (val: boolean) => void;
  driveIncrementalSync: boolean;
  onChangeDriveIncrementalSync: (val: boolean) => void;
  driveAvailableRange: {
    minDayKey: string | null;
    maxDayKey: string | null;
    totalMatchingExtension: number;
  } | null;
  driveConfigured: boolean | null;
  driveDiagnostic: string | null;
  isSyncingDrive: boolean;
  onSyncDrive: () => void;
  onFilesSelected: (files: FileList | File[]) => void;
  onLoadSampleBatch: () => void;
  onClearAllSnapshots: () => void;
  snapshots: SnapshotMeta[];
  loadIssues: FileLoadIssue[];
  sampleRowForPreview: SapRow | null;
  lineIdConfig: LineIdConfig;
  onChangeLineIdConfig: (next: LineIdConfig) => void;
  dueDateConfig: DueDateConfig;
  onChangeDueDateConfig: (next: DueDateConfig) => void;
  detectedClasses: string[];
}

export function SettingsAndDataView({
  driveFolderId,
  onChangeDriveFolderId,
  driveSyncPreset,
  onChangeDriveSyncPreset,
  driveDateFrom,
  onChangeDriveDateFrom,
  driveDateTo,
  onChangeDriveDateTo,
  driveDailyClosingOnly,
  onChangeDriveDailyClosingOnly,
  driveIncludeSubfolders,
  onChangeDriveIncludeSubfolders,
  driveIncrementalSync,
  onChangeDriveIncrementalSync,
  driveAvailableRange,
  driveConfigured,
  driveDiagnostic,
  isSyncingDrive,
  onSyncDrive,
  onFilesSelected,
  onLoadSampleBatch,
  onClearAllSnapshots,
  snapshots,
  loadIssues,
  sampleRowForPreview,
  lineIdConfig,
  onChangeLineIdConfig,
  dueDateConfig,
  onChangeDueDateConfig,
  detectedClasses,
}: SettingsAndDataViewProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [columnToAdd, setColumnToAdd] = useState<SapColumnName>('Material');
  const [triggerText, setTriggerText] = useState(
    dueDateConfig.triggerStatuses.join(', ')
  );

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFilesSelected(e.dataTransfer.files);
    }
  };

  const handleDownloadSamples = () => {
    const batch = generateSampleRc60Batch();
    batch.forEach((file, idx) => {
      setTimeout(() => {
        const blob = new Blob([file.buffer], {
          type: 'application/vnd.ms-excel',
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = file.fileName;
        a.click();
        URL.revokeObjectURL(url);
      }, idx * 180);
    });
  };

  // Line ID column helpers
  const availableColumnsToAdd = useMemo(
    () =>
      EXPECTED_SAP_COLUMNS.filter(
        (c) => !lineIdConfig.columns.includes(c)
      ),
    [lineIdConfig.columns]
  );

  const moveLineIdColumn = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= lineIdConfig.columns.length) return;
    const next = [...lineIdConfig.columns];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    onChangeLineIdConfig({ ...lineIdConfig, columns: next });
  };

  const removeLineIdColumn = (col: SapColumnName) => {
    if (lineIdConfig.columns.length <= 1) return;
    onChangeLineIdConfig({
      ...lineIdConfig,
      columns: lineIdConfig.columns.filter((c) => c !== col),
    });
  };

  const addLineIdColumn = () => {
    const col = availableColumnsToAdd.includes(columnToAdd)
      ? columnToAdd
      : availableColumnsToAdd[0];
    if (!col) return;
    onChangeLineIdConfig({
      ...lineIdConfig,
      columns: [...lineIdConfig.columns, col],
    });
  };

  const lineIdPreview = useMemo(() => {
    if (sampleRowForPreview) {
      return computeLineId(sampleRowForPreview, lineIdConfig).lineId;
    }
    const marker = (lineIdConfig.emptyMarker || 'VACIO').toUpperCase();
    const sep = lineIdConfig.separator || '|';
    return lineIdConfig.columns
      .map((c) => {
        if (c === 'Ord.Vtas.') return '450091201';
        if (c === 'Pos.Ord.Vtas.') return '10';
        if (c === 'Entrega') return '800412010';
        if (c === 'Pos.Entrega') return '10';
        if (c === 'Num. OT') return marker;
        if (c === 'Pos.OT') return marker;
        return marker;
      })
      .join(sep);
  }, [sampleRowForPreview, lineIdConfig]);

  // Due Date class rule helpers
  const updateClassOffset = (
    id: string,
    patch: Partial<DueDateClassOffset>
  ) => {
    onChangeDueDateConfig({
      ...dueDateConfig,
      classOffsets: dueDateConfig.classOffsets.map((r) =>
        r.id === id ? { ...r, ...patch } : r
      ),
    });
  };

  const addClassOffset = () => {
    const unusedClass =
      detectedClasses.find(
        (c) =>
          !dueDateConfig.classOffsets.some(
            (r) => r.claseOrdVtas.toUpperCase() === c.toUpperCase()
          )
      ) || 'YMP3';
    onChangeDueDateConfig({
      ...dueDateConfig,
      classOffsets: [
        ...dueDateConfig.classOffsets,
        {
          id: `cls-${Date.now()}`,
          claseOrdVtas: unusedClass,
          offsetDays: 1,
          notes: 'Regla personalizada',
        },
      ],
    });
  };

  const removeClassOffset = (id: string) => {
    onChangeDueDateConfig({
      ...dueDateConfig,
      classOffsets: dueDateConfig.classOffsets.filter((r) => r.id !== id),
    });
  };

  const handleTriggerStatusesChange = (raw: string) => {
    setTriggerText(raw);
    const list = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    onChangeDueDateConfig({
      ...dueDateConfig,
      triggerStatuses: list.length > 0 ? list : ['OT NO TRABAJADAS'],
    });
  };

  return (
    <div className="space-y-6">
      {/* Row 1: Google Drive Sync + Local XLS Upload */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-md border border-[#DDE2E7] bg-white p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <FolderSync className="h-4 w-4 text-[#0099A8]" />
                <h2 className="text-sm font-bold text-[#1A232C]">
                  Conexión Automática a Google Drive
                </h2>
              </div>
              <p className="mt-1 text-xs text-[#5A6877]">
                Lee los snapshots RC60_*.xls desde la carpeta compartida vía
                Service Account en Vercel y omite archivos con &quot;RESUMEN&quot;.
              </p>
            </div>
            <span
              className={`text-xs font-semibold whitespace-nowrap ${
                driveConfigured ? 'text-[#4D7C0F]' : 'text-[#B45309]'
              }`}
            >
              {driveConfigured === null
                ? 'Verificando...'
                : driveConfigured
                ? 'Credenciales OK'
                : 'Sin credenciales'}
            </span>
          </div>

          <div className="mt-4 space-y-3">
            <div>
              <label
                htmlFor="drive-folder-id"
                className="block text-xs font-semibold text-[#1A232C]"
              >
                ID de Carpeta de Google Drive
              </label>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  id="drive-folder-id"
                  type="text"
                  value={driveFolderId}
                  onChange={(e) => onChangeDriveFolderId(e.target.value)}
                  className="font-mono-tabular flex-1 rounded-md border border-[#DDE2E7] bg-white px-3 py-2 text-xs text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={onSyncDrive}
                  disabled={isSyncingDrive}
                  className="inline-flex items-center gap-2 rounded-md bg-[#0099A8] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#056572] disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${
                      isSyncingDrive ? 'animate-spin' : ''
                    }`}
                  />
                  <span>Sincronizar</span>
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="drive-sync-preset"
                className="block text-xs font-semibold text-[#1A232C]"
              >
                Alcance de Snapshots desde Drive
              </label>
              <select
                id="drive-sync-preset"
                value={driveSyncPreset}
                onChange={(e) =>
                  onChangeDriveSyncPreset(e.target.value as DriveSyncPreset)
                }
                className="mt-1.5 w-full rounded-md border border-[#DDE2E7] bg-white px-3 py-2 text-xs text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
              >
                <option value="latest_3d">
                  Últimos 3 días de operación (recomendado · carga rápida)
                </option>
                <option value="date_range">
                  Rango de fechas específico (Desde / Hasta)
                </option>
                <option value="daily_30d">
                  Cierre diario · Últimos 30 días (1 corte final por día/tipo)
                </option>
                <option value="daily_all">
                  Cierre diario · Historial completo (ideal para fluctuación
                  mensual)
                </option>
                <option value="all">
                  Todos los archivos en carpeta (descarga completa por lotes)
                </option>
              </select>

              {driveSyncPreset === 'date_range' && (
                <div className="mt-2.5 space-y-2.5 rounded-md border border-[#DDE2E7] bg-[#F8FAFB] p-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-[#5A6877]">
                      Atajos rápidos:
                    </span>
                    {[
                      { label: 'Mes anterior', monthsBack: 1, spanMonths: 1 },
                      { label: 'Hace 2 meses', monthsBack: 2, spanMonths: 1 },
                      { label: 'Últimos 3 meses', monthsBack: 2, spanMonths: 3 },
                    ].map((presetBtn) => (
                      <button
                        key={presetBtn.label}
                        type="button"
                        onClick={() => {
                          const refIso =
                            driveAvailableRange?.maxDayKey ||
                            new Date().toISOString().slice(0, 10);
                          const [y, m] = refIso.split('-').map(Number);
                          const start = new Date(
                            Date.UTC(y, m - 1 - presetBtn.monthsBack, 1)
                          );
                          const end = new Date(
                            Date.UTC(
                              y,
                              m - 1 - presetBtn.monthsBack + presetBtn.spanMonths,
                              0
                            )
                          );
                          onChangeDriveDateFrom(start.toISOString().slice(0, 10));
                          onChangeDriveDateTo(end.toISOString().slice(0, 10));
                          onChangeDriveDailyClosingOnly(true);
                        }}
                        className="rounded border border-[#DDE2E7] bg-white px-2 py-0.5 text-[11px] font-medium text-[#056572] hover:border-[#0099A8] hover:bg-[#0099A8]/5"
                      >
                        {presetBtn.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="drive-date-from"
                        className="block text-[11px] font-semibold text-[#1A232C]"
                      >
                        Fecha snapshot desde
                      </label>
                      <input
                        id="drive-date-from"
                        type="date"
                        value={driveDateFrom}
                        onChange={(e) => onChangeDriveDateFrom(e.target.value)}
                        className="font-mono-tabular mt-1 w-full rounded border border-[#DDE2E7] bg-white px-2.5 py-1.5 text-xs text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="drive-date-to"
                        className="block text-[11px] font-semibold text-[#1A232C]"
                      >
                        Fecha snapshot hasta
                      </label>
                      <input
                        id="drive-date-to"
                        type="date"
                        value={driveDateTo}
                        onChange={(e) => onChangeDriveDateTo(e.target.value)}
                        className="font-mono-tabular mt-1 w-full rounded border border-[#DDE2E7] bg-white px-2.5 py-1.5 text-xs text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
                      />
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-[#1A232C]">
                    <input
                      type="checkbox"
                      checked={driveDailyClosingOnly}
                      onChange={(e) =>
                        onChangeDriveDailyClosingOnly(e.target.checked)
                      }
                      className="h-3.5 w-3.5 accent-[#0099A8]"
                    />
                    <span>
                      Solo último corte diario por tipo/centro (acelera 5x–10x
                      la carga de meses anteriores)
                    </span>
                  </label>
                </div>
              )}

              <div className="mt-2 space-y-1.5">
                <label className="flex items-center gap-2 text-xs font-medium text-[#1A232C]">
                  <input
                    type="checkbox"
                    checked={driveIncrementalSync}
                    onChange={(e) =>
                      onChangeDriveIncrementalSync(e.target.checked)
                    }
                    className="h-3.5 w-3.5 accent-[#0099A8]"
                  />
                  <span>
                    Caché incremental en navegador (conserva meses cargados y
                    solo descarga archivos nuevos)
                  </span>
                </label>

                <label className="flex items-center gap-2 text-[11px] text-[#5A6877]">
                  <input
                    type="checkbox"
                    checked={driveIncludeSubfolders}
                    onChange={(e) =>
                      onChangeDriveIncludeSubfolders(e.target.checked)
                    }
                    className="h-3.5 w-3.5 accent-[#0099A8]"
                  />
                  <span>
                    Incluir subcarpetas internas (desactivado lee solo la carpeta
                    raíz)
                  </span>
                </label>
              </div>

              {driveAvailableRange && (
                <div className="mt-1.5 text-[11px] text-[#056572]">
                  Carpeta Drive:{' '}
                  <strong className="font-mono-tabular">
                    {driveAvailableRange.totalMatchingExtension.toLocaleString(
                      'es-AR'
                    )}
                  </strong>{' '}
                  archivos RC60 (.xls/.xlsx) · Disponible:{' '}
                  <strong className="font-mono-tabular">
                    {formatIsoDateShort(driveAvailableRange.minDayKey)}
                  </strong>{' '}
                  a{' '}
                  <strong className="font-mono-tabular">
                    {formatIsoDateShort(driveAvailableRange.maxDayKey)}
                  </strong>
                </div>
              )}

              <p className="mt-1 text-[11px] text-[#5A6877]">
                Para analizar meses anteriores rápidamente, usá{' '}
                <strong>Cierre diario · Historial completo</strong> o{' '}
                <strong>Rango de fechas</strong> con 1 corte diario; los
                archivos quedan guardados en el caché local del navegador.
              </p>
            </div>

            {!driveConfigured && (
              <div className="space-y-2 rounded-md border border-[#DDE2E7] bg-[#F8FAFB] p-3 text-xs text-[#5A6877]">
                {driveDiagnostic && (
                  <div className="font-semibold text-[#B45309]">
                    {driveDiagnostic}
                  </div>
                )}
                <div>
                  <strong className="text-[#1A232C]">En AI Studio:</strong> abrí{' '}
                  <strong className="text-[#1A232C]">Settings → Secrets</strong>{' '}
                  y cargá{' '}
                  <span className="font-mono-tabular text-[#1A232C]">
                    GOOGLE_SERVICE_ACCOUNT_JSON
                  </span>{' '}
                  (el JSON completo en una línea o Base64) o{' '}
                  <span className="font-mono-tabular text-[#1A232C]">
                    GOOGLE_SERVICE_ACCOUNT_EMAIL
                  </span>{' '}
                  +{' '}
                  <span className="font-mono-tabular text-[#1A232C]">
                    GOOGLE_PRIVATE_KEY
                  </span>
                  .
                </div>
                <div>
                  <strong className="text-[#1A232C]">En Vercel:</strong> cargá
                  esas mismas variables en{' '}
                  <strong className="text-[#1A232C]">
                    Project Settings → Environment Variables
                  </strong>{' '}
                  y compartí la carpeta{' '}
                  <span className="font-mono-tabular text-[#1A232C]">
                    {driveFolderId}
                  </span>{' '}
                  con el correo de la cuenta de servicio (permiso Lector).
                </div>
              </div>
            )}
          </div>
        </section>

        <section className="rounded-md border border-[#DDE2E7] bg-white p-5">
          <div className="flex items-center gap-2">
            <Upload className="h-4 w-4 text-[#056572]" />
            <h2 className="text-sm font-bold text-[#1A232C]">
              Carga Manual y Pruebas Locales (.xls / .xlsx)
            </h2>
          </div>
          <p className="mt-1 text-xs text-[#5A6877]">
            Arrastrá múltiples reportes exportados desde SAP o generá un lote
            real de muestra para validar métricas antes de conectar Drive.
          </p>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`mt-4 flex flex-col items-center justify-center rounded-md border border-dashed p-5 text-center transition-colors ${
              isDragging
                ? 'border-[#0099A8] bg-[#0099A8]/5'
                : 'border-[#CBD5E1] bg-[#F8FAFB]'
            }`}
          >
            <p className="text-xs font-medium text-[#1A232C]">
              Arrastrá acá archivos{' '}
              <span className="font-mono-tabular">RC60_*.xls</span>
            </p>
            <p className="mt-1 text-[11px] text-[#5A6877]">
              Única hoja, encabezados en fila 1. Los archivos con &quot;RESUMEN&quot;
              se omiten automáticamente.
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <label className="cursor-pointer rounded-md bg-[#0099A8] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#056572]">
                <span>Seleccionar archivos</span>
                <input
                  type="file"
                  multiple
                  accept=".xls,.xlsx,.csv,.txt"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files && e.target.files.length > 0) {
                      onFilesSelected(e.target.files);
                      e.target.value = '';
                    }
                  }}
                />
              </label>

              <button
                type="button"
                onClick={onLoadSampleBatch}
                className="rounded-md border border-[#DDE2E7] bg-white px-3.5 py-2 text-xs font-semibold text-[#1A232C] transition-colors hover:bg-[#EFEFEF]"
              >
                Cargar ejemplo en sesión
              </button>

              <button
                type="button"
                onClick={handleDownloadSamples}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#DDE2E7] bg-white px-3 py-2 text-xs font-semibold text-[#056572] transition-colors hover:bg-[#EFEFEF]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Descargar .xls</span>
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Line ID Concatenation Configurator */}
      <section className="rounded-md border border-[#DDE2E7] bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#DDE2E7] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#0099A8]" />
              <h2 className="text-sm font-bold text-[#1A232C]">
                Identificador Único de Línea (line_id) por Concatenación
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#5A6877]">
              Define qué columnas clave se concatenan (recortando espacios y
              normalizando vacíos) para vincular la misma línea entre múltiples
              snapshots.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onChangeLineIdConfig({ ...DEFAULT_LINE_ID_CONFIG })}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#DDE2E7] bg-white px-3 py-1.5 text-xs font-semibold text-[#5A6877] hover:bg-[#EFEFEF] hover:text-[#1A232C] whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Restaurar defecto</span>
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-7">
            <div className="text-xs font-semibold text-[#1A232C]">
              Columnas activas en orden de concatenación ({lineIdConfig.columns.length})
            </div>
            <div className="divide-y divide-[#EFEFEF] rounded-md border border-[#DDE2E7]">
              {lineIdConfig.columns.map((col, idx) => (
                <div
                  key={col}
                  className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tabular w-5 text-[#5A6877]">
                      {idx + 1}.
                    </span>
                    <span className="font-semibold text-[#1A232C]">{col}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveLineIdColumn(idx, -1)}
                      className="rounded p-1 text-[#5A6877] hover:bg-[#EFEFEF] disabled:opacity-30"
                      aria-label={`Subir ${col}`}
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === lineIdConfig.columns.length - 1}
                      onClick={() => moveLineIdColumn(idx, 1)}
                      className="rounded p-1 text-[#5A6877] hover:bg-[#EFEFEF] disabled:opacity-30"
                      aria-label={`Bajar ${col}`}
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={lineIdConfig.columns.length <= 1}
                      onClick={() => removeLineIdColumn(col)}
                      className="rounded p-1 text-[#5A6877] hover:bg-[#EFEFEF] hover:text-[#B45309] disabled:opacity-30"
                      aria-label={`Quitar ${col}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {availableColumnsToAdd.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Agregar columna al line_id"
                  value={
                    availableColumnsToAdd.includes(columnToAdd)
                      ? columnToAdd
                      : availableColumnsToAdd[0]
                  }
                  onChange={(e) =>
                    setColumnToAdd(e.target.value as SapColumnName)
                  }
                  className="rounded-md border border-[#DDE2E7] bg-white px-2.5 py-1.5 text-xs text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
                >
                  {availableColumnsToAdd.map((col) => (
                    <option key={col} value={col}>
                      {col}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={addLineIdColumn}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#0099A8] bg-white px-3 py-1.5 text-xs font-semibold text-[#056572] hover:bg-[#0099A8]/5 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Agregar columna</span>
                </button>
              </div>
            )}
          </div>

          <div className="space-y-3 lg:col-span-5">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="lineid-empty-marker"
                  className="block text-xs font-semibold text-[#1A232C]"
                >
                  Marcador de campo vacío
                </label>
                <input
                  id="lineid-empty-marker"
                  type="text"
                  value={lineIdConfig.emptyMarker}
                  onChange={(e) =>
                    onChangeLineIdConfig({
                      ...lineIdConfig,
                      emptyMarker: e.target.value,
                    })
                  }
                  placeholder="VACIO"
                  className="font-mono-tabular mt-1 w-full rounded-md border border-[#DDE2E7] px-2.5 py-1.5 text-xs text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="lineid-separator"
                  className="block text-xs font-semibold text-[#1A232C]"
                >
                  Separador
                </label>
                <input
                  id="lineid-separator"
                  type="text"
                  value={lineIdConfig.separator}
                  onChange={(e) =>
                    onChangeLineIdConfig({
                      ...lineIdConfig,
                      separator: e.target.value,
                    })
                  }
                  maxLength={3}
                  className="font-mono-tabular mt-1 w-full rounded-md border border-[#DDE2E7] px-2.5 py-1.5 text-xs text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="flex items-center gap-2 text-xs text-[#1A232C]">
                <input
                  type="checkbox"
                  checked={lineIdConfig.uppercase}
                  onChange={(e) =>
                    onChangeLineIdConfig({
                      ...lineIdConfig,
                      uppercase: e.target.checked,
                    })
                  }
                  className="h-3.5 w-3.5 accent-[#0099A8]"
                />
                <span>Unificar a MAYÚSCULAS y recortar espacios</span>
              </label>

              <label className="flex items-center gap-2 text-xs text-[#1A232C]">
                <input
                  type="checkbox"
                  checked={Boolean(lineIdConfig.stripLeadingZeros)}
                  onChange={(e) =>
                    onChangeLineIdConfig({
                      ...lineIdConfig,
                      stripLeadingZeros: e.target.checked,
                    })
                  }
                  className="h-3.5 w-3.5 accent-[#0099A8]"
                />
                <span>
                  Quitar ceros a la izquierda en códigos numéricos (compatibilidad
                  Excel)
                </span>
              </label>
            </div>

            <div className="rounded-md border border-[#DDE2E7] bg-[#F8FAFB] p-3">
              <div className="text-[11px] font-semibold text-[#5A6877]">
                Vista previa de line_id{' '}
                {sampleRowForPreview ? '(sobre fila real cargada)' : '(ejemplo)'}
              </div>
              <div className="font-mono-tabular mt-1 break-all text-xs font-bold text-[#056572]">
                {lineIdPreview}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Due Date Rule Configurator */}
      <section className="rounded-md border border-[#DDE2E7] bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#DDE2E7] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-[#0099A8]" />
              <h2 className="text-sm font-bold text-[#1A232C]">
                Regla de Cálculo de Fecha de Vencimiento de Líneas
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#5A6877]">
              Calcula el vencimiento aplicando{' '}
              <span className="font-mono-tabular font-semibold text-[#1A232C]">
                MAX(fecha_tope, fecha_base + días)
              </span>{' '}
              únicamente cuando el estado/clasificación coincide con los valores
              habilitados.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onChangeDueDateConfig({ ...DEFAULT_DUE_DATE_CONFIG });
                setTriggerText(
                  DEFAULT_DUE_DATE_CONFIG.triggerStatuses.join(', ')
                );
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#DDE2E7] bg-white px-3 py-1.5 text-xs font-semibold text-[#5A6877] hover:bg-[#EFEFEF] hover:text-[#1A232C] whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Restaurar reglas OCASA</span>
            </button>
            <button
              type="button"
              onClick={addClassOffset}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#0099A8] bg-white px-3 py-1.5 text-xs font-semibold text-[#056572] transition-colors hover:bg-[#0099A8]/5 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Agregar Clase</span>
            </button>
          </div>
        </div>

        {/* Global Due Date Parameters */}
        <div className="mt-4 grid grid-cols-1 gap-4 border-b border-[#EFEFEF] pb-5 md:grid-cols-2 xl:grid-cols-5">
          <div className="xl:col-span-2">
            <label
              htmlFor="due-trigger-statuses"
              className="block text-xs font-semibold text-[#1A232C]"
            >
              Estados / clasificaciones que calculan vencimiento
            </label>
            <input
              id="due-trigger-statuses"
              type="text"
              value={triggerText}
              onChange={(e) => handleTriggerStatusesChange(e.target.value)}
              className="mt-1.5 w-full rounded-md border border-[#DDE2E7] px-3 py-2 text-xs text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-[#5A6877]">
              Separados por coma. Cualquier otro estado queda sin vencimiento
              pendiente.
            </p>
          </div>

          <div>
            <label
              htmlFor="due-status-source"
              className="block text-xs font-semibold text-[#1A232C]"
            >
              Columna de estado en SAP
            </label>
            <select
              id="due-status-source"
              value={dueDateConfig.statusSource}
              onChange={(e) =>
                onChangeDueDateConfig({
                  ...dueDateConfig,
                  statusSource: e.target.value as DueDateStatusSource,
                })
              }
              className="mt-1.5 w-full rounded-md border border-[#DDE2E7] bg-white px-2.5 py-2 text-xs text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
            >
              <option value="auto">Auto (Descripción Análisis o Estado OT)</option>
              <option value="descripcionAnalisis">Solo Descripción Análisis</option>
              <option value="estadoOT">Solo Estado OT</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="due-base-date"
              className="block text-xs font-semibold text-[#1A232C]"
            >
              Columna fecha_base
            </label>
            <select
              id="due-base-date"
              value={dueDateConfig.baseDateColumn}
              onChange={(e) =>
                onChangeDueDateConfig({
                  ...dueDateConfig,
                  baseDateColumn: e.target.value as BaseDateColumnKey,
                })
              }
              className="mt-1.5 w-full rounded-md border border-[#DDE2E7] bg-white px-2.5 py-2 text-xs text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
            >
              {(Object.keys(BASE_DATE_LABELS) as BaseDateColumnKey[]).map(
                (k) => (
                  <option key={k} value={k}>
                    {BASE_DATE_LABELS[k]}
                  </option>
                )
              )}
            </select>
          </div>

          <div>
            <label
              htmlFor="due-floor-mode"
              className="block text-xs font-semibold text-[#1A232C]"
            >
              Tope mínimo (fecha_tope)
            </label>
            <select
              id="due-floor-mode"
              value={dueDateConfig.floorMode}
              onChange={(e) =>
                onChangeDueDateConfig({
                  ...dueDateConfig,
                  floorMode: e.target.value as DueDateFloorMode,
                })
              }
              className="mt-1.5 w-full rounded-md border border-[#DDE2E7] bg-white px-2.5 py-2 text-xs text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
            >
              <option value="today">HOY() · Fecha actual</option>
              <option value="snapshot">Fecha del snapshot (.xls)</option>
            </select>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-6 text-xs">
          <label className="inline-flex items-center gap-2 text-[#1A232C]">
            <span>Días por defecto (clases no listadas):</span>
            <input
              type="number"
              min={0}
              max={60}
              value={dueDateConfig.defaultOffsetDays}
              onChange={(e) =>
                onChangeDueDateConfig({
                  ...dueDateConfig,
                  defaultOffsetDays: Math.max(0, Number(e.target.value) || 0),
                })
              }
              className="font-mono-tabular w-16 rounded border border-[#DDE2E7] px-2 py-1 text-xs text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
            />
          </label>

          <label className="inline-flex items-center gap-2 text-[#1A232C]">
            <span>Ventana &quot;Próxima a vencer&quot; (días):</span>
            <input
              type="number"
              min={0}
              max={15}
              value={dueDateConfig.soonThresholdDays}
              onChange={(e) =>
                onChangeDueDateConfig({
                  ...dueDateConfig,
                  soonThresholdDays: Math.max(0, Number(e.target.value) || 0),
                })
              }
              className="font-mono-tabular w-16 rounded border border-[#DDE2E7] px-2 py-1 text-xs text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
            />
          </label>

          <label className="inline-flex items-center gap-2 text-[#1A232C]">
            <input
              type="checkbox"
              checked={dueDateConfig.businessDaysOnly}
              onChange={(e) =>
                onChangeDueDateConfig({
                  ...dueDateConfig,
                  businessDaysOnly: e.target.checked,
                })
              }
              className="h-3.5 w-3.5 accent-[#0099A8]"
            />
            <span>Sumar solo días hábiles (lunes a viernes)</span>
          </label>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#DDE2E7] text-[#5A6877]">
                <th className="py-2 pr-3 font-semibold">Clase Ord.Vtas.</th>
                <th className="py-2 px-3 font-semibold">Días (+ offset)</th>
                <th className="py-2 px-3 font-semibold">Descripción</th>
                <th className="py-2 pl-3 text-right font-semibold">Acción</th>
              </tr>
            </thead>
            <tbody>
              {dueDateConfig.classOffsets.map((rule) => (
                <tr
                  key={rule.id}
                  className="border-b border-[#EFEFEF] last:border-b-0"
                >
                  <td className="py-2 pr-3">
                    <input
                      type="text"
                      value={rule.claseOrdVtas}
                      onChange={(e) =>
                        updateClassOffset(rule.id, {
                          claseOrdVtas: e.target.value.toUpperCase(),
                        })
                      }
                      className="font-mono-tabular w-28 rounded border border-[#DDE2E7] px-2 py-1 text-xs font-semibold text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
                    />
                  </td>
                  <td className="py-2 px-3">
                    <input
                      type="number"
                      min={0}
                      max={90}
                      value={rule.offsetDays}
                      onChange={(e) =>
                        updateClassOffset(rule.id, {
                          offsetDays: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="font-mono-tabular w-20 rounded border border-[#DDE2E7] px-2 py-1 text-xs text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
                    />
                  </td>
                  <td className="py-2 px-3">
                    <input
                      type="text"
                      value={rule.notes || ''}
                      onChange={(e) =>
                        updateClassOffset(rule.id, { notes: e.target.value })
                      }
                      className="w-full min-w-[200px] rounded border border-[#DDE2E7] px-2 py-1 text-xs text-[#5A6877] focus:border-[#0099A8] focus:outline-none"
                    />
                  </td>
                  <td className="py-2 pl-3 text-right">
                    <button
                      type="button"
                      onClick={() => removeClassOffset(rule.id)}
                      className="rounded p-1.5 text-[#5A6877] hover:bg-[#EFEFEF] hover:text-[#B45309]"
                      aria-label={`Eliminar clase ${rule.claseOrdVtas}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Loaded Snapshots & Load Audit */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-md border border-[#DDE2E7] bg-white p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-[#1A232C]">
              Snapshots Activos en Sesión ({snapshots.length})
            </h2>
            {snapshots.length > 0 && (
              <button
                type="button"
                onClick={onClearAllSnapshots}
                className="text-xs font-semibold text-[#B45309] hover:underline"
              >
                Limpiar sesión
              </button>
            )}
          </div>

          <div className="mt-3 max-h-64 space-y-2 overflow-y-auto">
            {snapshots.length === 0 ? (
              <p className="text-xs text-[#5A6877]">
                Aún no se cargaron archivos de snapshot.
              </p>
            ) : (
              snapshots.map((snap) => (
                <div
                  key={snap.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#DDE2E7] bg-[#F8FAFB] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-mono-tabular truncate font-semibold text-[#1A232C]">
                      {snap.archivo_origen}
                    </div>
                    <div className="text-[11px] text-[#5A6877]">
                      {snap.tipo}
                      {snap.centro ? ` · Centro ${snap.centro}` : ''} ·{' '}
                      {formatShortDateTime(snap.timestamp_snapshot)} · Origen:{' '}
                      {snap.source.toUpperCase()}
                    </div>
                    {snap.warnings.length > 0 && (
                      <div className="mt-0.5 text-[11px] text-[#B45309]">
                        {snap.warnings.join(' ')}
                      </div>
                    )}
                  </div>
                  <div className="font-mono-tabular text-xs font-semibold text-[#056572]">
                    {snap.rowCount} filas
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="rounded-md border border-[#DDE2E7] bg-white p-5">
          <h2 className="text-sm font-bold text-[#1A232C]">
            Bitácora de Lectura e Incidencias ({loadIssues.length})
          </h2>
          <p className="mt-0.5 text-xs text-[#5A6877]">
            Detalle de archivos procesados, omitidos por contener &quot;RESUMEN&quot;
            o con errores de formato.
          </p>

          <div className="mt-3 max-h-64 space-y-2 overflow-y-auto">
            {loadIssues.length === 0 ? (
              <p className="text-xs text-[#5A6877]">
                Sin eventos registrados en esta sesión.
              </p>
            ) : (
              loadIssues.map((issue, idx) => (
                <div
                  key={`${issue.fileName}-${idx}`}
                  className="flex items-start gap-2 rounded-md border border-[#DDE2E7] px-3 py-2 text-xs"
                >
                  {issue.status === 'loaded' ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#4D7C0F]" />
                  ) : (
                    <AlertCircle
                      className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                        issue.status === 'error'
                          ? 'text-[#DC2626]'
                          : 'text-[#B45309]'
                      }`}
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="font-mono-tabular truncate font-semibold text-[#1A232C]">
                      {issue.fileName}
                    </div>
                    <div className="text-[11px] text-[#5A6877]">
                      {issue.message}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* GitHub & Vercel Deployment Guide */}
      <section className="rounded-md border border-[#DDE2E7] bg-white p-5">
        <h2 className="text-sm font-bold text-[#1A232C]">
          Guía Rápida: GitHub + Vercel + Google Drive
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-4 text-xs text-[#5A6877] md:grid-cols-4">
          <div className="rounded-md border border-[#DDE2E7] bg-[#F8FAFB] p-3.5">
            <div className="font-bold text-[#056572]">
              1. Crear Service Account
            </div>
            <p className="mt-1 leading-relaxed">
              En Google Cloud Console habilitá la{' '}
              <strong className="text-[#1A232C]">Google Drive API</strong>, creá
              una Service Account y descargá su clave JSON.
            </p>
          </div>
          <div className="rounded-md border border-[#DDE2E7] bg-[#F8FAFB] p-3.5">
            <div className="font-bold text-[#056572]">
              2. Compartir carpeta Drive
            </div>
            <p className="mt-1 leading-relaxed">
              En Google Drive abrí la carpeta{' '}
              <span className="font-mono-tabular text-[#1A232C]">
                1vpo9b2PTC_4Vypec64tM2LchYJpSoTmI
              </span>{' '}
              y compartila con el email{' '}
              <span className="font-mono-tabular text-[#1A232C]">
                client_email
              </span>{' '}
              como <strong className="text-[#1A232C]">Lector</strong>.
            </p>
          </div>
          <div className="rounded-md border border-[#DDE2E7] bg-[#F8FAFB] p-3.5">
            <div className="font-bold text-[#056572]">
              3. Subir a GitHub &amp; Vercel
            </div>
            <p className="mt-1 leading-relaxed">
              Hacé push del repositorio a GitHub e importalo en Vercel (Framework
              Preset: <strong className="text-[#1A232C]">Vite</strong>; el archivo{' '}
              <span className="font-mono-tabular text-[#1A232C]">
                vercel.json
              </span>{' '}
              configura el build y las rutas{' '}
              <span className="font-mono-tabular text-[#1A232C]">/api/*</span>).
            </p>
          </div>
          <div className="rounded-md border border-[#DDE2E7] bg-[#F8FAFB] p-3.5">
            <div className="font-bold text-[#056572]">
              4. Variables en Vercel
            </div>
            <p className="mt-1 leading-relaxed">
              Agregá{' '}
              <span className="font-mono-tabular text-[#1A232C]">
                GOOGLE_SERVICE_ACCOUNT_EMAIL
              </span>
              ,{' '}
              <span className="font-mono-tabular text-[#1A232C]">
                GOOGLE_PRIVATE_KEY
              </span>{' '}
              y{' '}
              <span className="font-mono-tabular text-[#1A232C]">
                GOOGLE_DRIVE_FOLDER_ID
              </span>{' '}
              en Project Settings → Environment Variables y redeployá.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
