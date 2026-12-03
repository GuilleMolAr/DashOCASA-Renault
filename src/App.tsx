import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CalendarRange,
  CheckCircle2,
  RefreshCw,
  X,
} from 'lucide-react';
import { CycleAnalysisView } from './components/CycleAnalysisView';
import { DashboardOverview } from './components/DashboardOverview';
import { EmptyDataBanner } from './components/EmptyDataBanner';
import { HighValueOTView } from './components/HighValueOTView';
import { SettingsAndDataView } from './components/SettingsAndDataView';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { TraceabilityView } from './components/TraceabilityView';
import {
  analyzeHighValueOTs,
  buildCycleImprovementAnalysis,
  buildUniqueLineSummaries,
  formatIsoDateShort,
  getConsolidatedRows,
  summarizeOrders,
} from './lib/analytics';
import {
  clearCachedSession,
  loadCachedSession,
  saveSnapshotsToCache,
} from './lib/cacheDb';
import {
  DEFAULT_DRIVE_FOLDER_ID,
  DEFAULT_DUE_DATE_CONFIG,
  DEFAULT_HIGH_VALUE_CONFIG,
  DEFAULT_LINE_ID_CONFIG,
} from './lib/defaults';
import { generateSampleRc60Batch } from './lib/sampleGenerator';
import { base64ToArrayBuffer, parseSapExcelBuffer } from './lib/sapParser';
import type {
  DriveSyncPreset,
  DueDateConfig,
  FileLoadIssue,
  HighValueConfig,
  LineIdConfig,
  NavTab,
  SapRow,
  SnapshotMeta,
} from './types/logistics';

const STORAGE_KEYS = {
  lineIdConfig: 'ocasa_rc60_line_id_config_v1',
  dueDateConfig: 'ocasa_rc60_due_date_config_v1',
};

function loadStoredJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<T>;
    return { ...fallback, ...parsed };
  } catch {
    return fallback;
  }
}

interface DriveListPayload {
  ok: boolean;
  folderId?: string;
  totalFound?: number;
  totalMatchingExtension?: number;
  minDayKey?: string | null;
  maxDayKey?: string | null;
  files?: Array<{
    id: string;
    name: string;
    modifiedTime: string | null;
    size: number | null;
  }>;
  skipped?: Array<{ id: string; name: string; reason: string }>;
  error?: string;
}

interface DriveBatchPayload {
  ok: boolean;
  files?: Array<{
    id: string;
    name: string;
    modifiedTime: string | null;
    size: number | null;
    contentBase64: string;
  }>;
  errors?: Array<{ id?: string; name?: string; message: string }>;
  error?: string;
}

async function safeFetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const rawText = await response.text();
  const trimmed = rawText.trim();

  if (trimmed.startsWith('<')) {
    throw new Error(
      `El servidor devolvió una respuesta HTML (HTTP ${response.status}) al consultar ${url}. Si estás en Vercel, verificá que las funciones en /api/drive/* estén desplegadas; si la carpeta tiene muchos archivos, reintentá la sincronización.`
    );
  }

  let parsed: T & { ok?: boolean; error?: string };
  try {
    parsed = JSON.parse(trimmed) as T & { ok?: boolean; error?: string };
  } catch {
    throw new Error(
      `Respuesta inválida del servidor (HTTP ${response.status}): ${trimmed.slice(0, 140)}`
    );
  }

  if (!response.ok || parsed.ok === false) {
    throw new Error(
      parsed.error || `Error HTTP ${response.status} al consultar Google Drive.`
    );
  }

  return parsed;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [snapshots, setSnapshots] = useState<SnapshotMeta[]>([]);
  const [allRawRows, setAllRawRows] = useState<SapRow[]>([]);
  const [loadIssues, setLoadIssues] = useState<FileLoadIssue[]>([]);
  const [selectedSnapshotId, setSelectedSnapshotId] =
    useState<string>('ALL_LATEST');
  const [selectedOrdVtas, setSelectedOrdVtas] = useState<string | null>(null);
  const [selectedLineId, setSelectedLineId] = useState<string | null>(null);
  const [openReferenceClock, setOpenReferenceClock] = useState<
    'snapshot' | 'now'
  >('snapshot');
  const [targetStartHours, setTargetStartHours] = useState<number>(24);

  const [highValueConfig, setHighValueConfig] = useState<HighValueConfig>(
    DEFAULT_HIGH_VALUE_CONFIG
  );
  const [lineIdConfig, setLineIdConfig] = useState<LineIdConfig>(() =>
    loadStoredJson(STORAGE_KEYS.lineIdConfig, DEFAULT_LINE_ID_CONFIG)
  );
  const [dueDateConfig, setDueDateConfig] = useState<DueDateConfig>(() =>
    loadStoredJson(STORAGE_KEYS.dueDateConfig, DEFAULT_DUE_DATE_CONFIG)
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.lineIdConfig,
        JSON.stringify(lineIdConfig)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [lineIdConfig]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.dueDateConfig,
        JSON.stringify(dueDateConfig)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [dueDateConfig]);

  const [driveFolderId, setDriveFolderId] = useState<string>(
    DEFAULT_DRIVE_FOLDER_ID
  );
  const [driveSyncPreset, setDriveSyncPreset] =
    useState<DriveSyncPreset>('latest_3d');
  const [driveDateFrom, setDriveDateFrom] = useState<string>('');
  const [driveDateTo, setDriveDateTo] = useState<string>('');
  const [driveDailyClosingOnly, setDriveDailyClosingOnly] =
    useState<boolean>(false);
  const [driveIncludeSubfolders, setDriveIncludeSubfolders] =
    useState<boolean>(false);
  const [driveIncrementalSync, setDriveIncrementalSync] =
    useState<boolean>(true);
  const [driveAvailableRange, setDriveAvailableRange] = useState<{
    minDayKey: string | null;
    maxDayKey: string | null;
    totalMatchingExtension: number;
  } | null>(null);
  const [driveConfigured, setDriveConfigured] = useState<boolean | null>(null);
  const [driveDiagnostic, setDriveDiagnostic] = useState<string | null>(null);
  const [isSyncingDrive, setIsSyncingDrive] = useState(false);

  const [analysisDateFrom, setAnalysisDateFrom] = useState<string>('');
  const [analysisDateTo, setAnalysisDateTo] = useState<string>('');
  const [analysisDateTarget, setAnalysisDateTarget] = useState<
    'snapshot' | 'fechaOrdVtas'
  >('snapshot');

  const [bannerNotice, setBannerNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const snapshotsRef = useRef<SnapshotMeta[]>([]);
  snapshotsRef.current = snapshots;

  const ingestParsedResults = useCallback(
    (
      newSnapshots: SnapshotMeta[],
      newRows: SapRow[],
      newIssues: FileLoadIssue[],
      replaceDriveFirst = false
    ) => {
      if (replaceDriveFirst || newSnapshots.length > 0) {
        const currentSnaps = snapshotsRef.current;
        const incomingIds = new Set(newSnapshots.map((s) => s.id));
        const baseSnaps = replaceDriveFirst
          ? currentSnaps.filter(
              (s) => s.source !== 'drive' && !incomingIds.has(s.id)
            )
          : currentSnaps.filter((s) => !incomingIds.has(s.id));

        const nextSnaps = [...baseSnaps, ...newSnapshots].sort(
          (a, b) => b.timestampMs - a.timestampMs
        );
        const keepSnapIds = new Set(baseSnaps.map((s) => s.id));

        snapshotsRef.current = nextSnaps;
        setSnapshots(nextSnaps);
        setAllRawRows((prev) => [
          ...prev.filter(
            (r) => keepSnapIds.has(r.snapshotId) && !incomingIds.has(r.snapshotId)
          ),
          ...newRows,
        ]);
      }

      if (newIssues.length > 0) {
        setLoadIssues((prev) => [...newIssues, ...prev].slice(0, 150));
      }
    },
    []
  );

  const handleSyncDrive = useCallback(
    async (override?: {
      preset?: DriveSyncPreset;
      dateFrom?: string;
      dateTo?: string;
      folderId?: string;
    }) => {
      const effectivePreset = override?.preset ?? driveSyncPreset;
      const effectiveDateFrom = override?.dateFrom ?? driveDateFrom;
      const effectiveDateTo = override?.dateTo ?? driveDateTo;
      const effectiveFolderId = override?.folderId ?? driveFolderId;

      setIsSyncingDrive(true);
      setBannerNotice({
        type: 'success',
        text: 'Consultando lista de archivos en Google Drive...',
      });

      const accSnapshots: SnapshotMeta[] = [];
      const accRows: SapRow[] = [];
      const accIssues: FileLoadIssue[] = [];

      try {
        const listPayload = await safeFetchJson<DriveListPayload>(
          '/api/drive/sync',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'list',
              folderId: effectiveFolderId,
              syncPreset: effectivePreset,
              dateFrom: effectiveDateFrom || undefined,
              dateTo: effectiveDateTo || undefined,
              dailyClosingOnly: driveDailyClosingOnly,
              includeSubfolders: driveIncludeSubfolders,
            }),
          }
        );

        setDriveAvailableRange({
          minDayKey: listPayload.minDayKey ?? null,
          maxDayKey: listPayload.maxDayKey ?? null,
          totalMatchingExtension: listPayload.totalMatchingExtension ?? 0,
        });

        const listedFiles = listPayload.files || [];
        const skippedList = listPayload.skipped || [];

        for (const s of skippedList) {
          accIssues.push({
            fileName: s.name,
            status: 'skipped',
            message: s.reason,
            source: 'drive',
          });
        }

        if (listedFiles.length === 0) {
          if (accIssues.length > 0) {
            ingestParsedResults([], [], accIssues, !driveIncrementalSync);
          }
          setBannerNotice({
            type: 'success',
            text: `Drive conectado: no se encontraron archivos .xls/.xlsx para el alcance seleccionado (Omitidos: ${skippedList.length}).`,
          });
          return;
        }

        // Incremental cache lookup: skip Drive files already loaded with same modifiedTime
        const cachedByExternalId = new Map<string, SnapshotMeta>();
        const cachedByName = new Map<string, SnapshotMeta>();
        if (driveIncrementalSync) {
          for (const snap of snapshotsRef.current) {
            if (snap.externalId) cachedByExternalId.set(snap.externalId, snap);
            if (snap.source === 'drive') cachedByName.set(snap.archivo_origen, snap);
          }
        }

        const filesToDownload = driveIncrementalSync
          ? listedFiles.filter((f) => {
              const existing =
                cachedByExternalId.get(f.id) ?? cachedByName.get(f.name);
              if (!existing) return true;
              if (
                f.modifiedTime &&
                existing.modifiedTime &&
                f.modifiedTime !== existing.modifiedTime
              ) {
                return true;
              }
              return false;
            })
          : listedFiles;

        const reusedFromCacheCount = listedFiles.length - filesToDownload.length;

        if (filesToDownload.length === 0) {
          if (accIssues.length > 0) {
            ingestParsedResults([], [], accIssues, false);
          }
          setBannerNotice({
            type: 'success',
            text: `Drive al día: los ${listedFiles.length} snapshots del rango ya estaban en caché local (0 descargas necesarias).`,
          });
          return;
        }

        const chunks: Array<typeof filesToDownload> = [];
        let currentChunk: typeof filesToDownload = [];
        let currentBytes = 0;

        for (const f of filesToDownload) {
          const estBytes = f.size ?? 260_000;
          if (
            currentChunk.length > 0 &&
            (currentChunk.length >= 10 || currentBytes + estBytes > 1_800_000)
          ) {
            chunks.push(currentChunk);
            currentChunk = [];
            currentBytes = 0;
          }
          currentChunk.push(f);
          currentBytes += estBytes;
        }
        if (currentChunk.length > 0) chunks.push(currentChunk);

        let totalLoadedFiles = 0;
        let totalLoadedRows = 0;
        let downloadedFilesCount = 0;
        let nextChunkIdx = 0;
        const workerCount = Math.min(3, chunks.length);

        const runWorker = async () => {
          while (nextChunkIdx < chunks.length) {
            const idx = nextChunkIdx++;
            const chunk = chunks[idx];

            const batchPayload = await safeFetchJson<DriveBatchPayload>(
              '/api/drive/sync',
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  action: 'download',
                  filesMeta: chunk.map((f) => ({
                    id: f.id,
                    name: f.name,
                    modifiedTime: f.modifiedTime,
                    size: f.size,
                  })),
                }),
              }
            );

            const batchSnapshots: SnapshotMeta[] = [];
            const batchRows: SapRow[] = [];

            for (const err of batchPayload.errors || []) {
              accIssues.push({
                fileName: err.name || 'Archivo Drive',
                status: 'error',
                message: err.message,
                source: 'drive',
              });
            }

            for (const file of batchPayload.files || []) {
              const buffer = base64ToArrayBuffer(file.contentBase64);
              const parsed = parseSapExcelBuffer(
                file.name,
                buffer,
                'drive',
                file.modifiedTime,
                file.id
              );
              if (parsed.ok && parsed.snapshot) {
                batchSnapshots.push(parsed.snapshot);
                batchRows.push(...parsed.rows);
                accSnapshots.push(parsed.snapshot);
                accRows.push(...parsed.rows);
                totalLoadedFiles++;
                totalLoadedRows += parsed.rows.length;
                accIssues.push({
                  fileName: file.name,
                  status: 'loaded',
                  message: `${parsed.rows.length} posiciones leídas correctamente.`,
                  source: 'drive',
                });
              } else if (parsed.skipped) {
                accIssues.push({
                  fileName: file.name,
                  status: 'skipped',
                  message: parsed.skipReason || 'Archivo omitido.',
                  source: 'drive',
                });
              } else {
                accIssues.push({
                  fileName: file.name,
                  status: 'error',
                  message:
                    parsed.error || 'No se pudo interpretar el contenido.',
                  source: 'drive',
                });
              }
            }

            if (batchSnapshots.length > 0) {
              await saveSnapshotsToCache(batchSnapshots, batchRows);
            }

            downloadedFilesCount += chunk.length;
            setBannerNotice({
              type: 'success',
              text: `Sincronizando Drive en paralelo: ${Math.min(
                downloadedFilesCount,
                filesToDownload.length
              )} de ${filesToDownload.length} archivos nuevos (${totalLoadedRows.toLocaleString(
                'es-AR'
              )} filas)${
                reusedFromCacheCount > 0
                  ? ` · ${reusedFromCacheCount} en caché`
                  : ''
              }...`,
            });
          }
        };

        setBannerNotice({
          type: 'success',
          text: `Descargando ${filesToDownload.length} archivo(s) nuevos en paralelo${
            reusedFromCacheCount > 0
              ? ` (${reusedFromCacheCount} ya estaban en caché local)`
              : ''
          }...`,
        });

        await Promise.all(Array.from({ length: workerCount }, () => runWorker()));

        ingestParsedResults(
          accSnapshots,
          accRows,
          accIssues,
          !driveIncrementalSync
        );

        setSelectedSnapshotId('ALL_LATEST');
        const totalAvailable =
          listPayload.totalMatchingExtension ?? listedFiles.length;
        const presetLabels: Record<DriveSyncPreset, string> = {
          latest_3d: 'Últimos 3 días',
          date_range: `Rango ${effectiveDateFrom || 'inicio'} a ${
            effectiveDateTo || 'fin'
          }`,
          daily_30d: 'Cierre diario · 30 días',
          daily_all: 'Cierre diario · Historial completo',
          all: 'Todos los archivos',
        };
        const filteredSuffix =
          totalAvailable > listedFiles.length
            ? ` de ${totalAvailable.toLocaleString('es-AR')} en Drive (${
                presetLabels[effectivePreset]
              })`
            : '';
        const cacheNote =
          reusedFromCacheCount > 0
            ? ` · ${reusedFromCacheCount} reutilizados de caché`
            : '';
        setBannerNotice({
          type: 'success',
          text: `Drive sincronizado: ${totalLoadedFiles} snapshots nuevos${filteredSuffix} · ${totalLoadedRows.toLocaleString(
            'es-AR'
          )} posiciones${cacheNote}. Omitidos: ${skippedList.length}.`,
        });
      } catch (err) {
        if (accSnapshots.length > 0) {
          ingestParsedResults(
            accSnapshots,
            accRows,
            accIssues,
            !driveIncrementalSync
          );
        }
        setBannerNotice({
          type: 'error',
          text:
            err instanceof Error
              ? err.message
              : 'Error de conexión al sincronizar Google Drive.',
        });
      } finally {
        setIsSyncingDrive(false);
      }
    },
    [
      driveFolderId,
      driveSyncPreset,
      driveDateFrom,
      driveDateTo,
      driveDailyClosingOnly,
      driveIncludeSubfolders,
      driveIncrementalSync,
      ingestParsedResults,
    ]
  );

  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      const cached = await loadCachedSession();
      if (!active) return;

      if (cached.snapshots.length > 0) {
        snapshotsRef.current = cached.snapshots;
        setSnapshots(cached.snapshots);
        setAllRawRows(cached.rows);
        setBannerNotice({
          type: 'success',
          text: `Caché local restaurado al instante: ${cached.snapshots.length} snapshots (${cached.rows.length.toLocaleString(
            'es-AR'
          )} filas). Verificando novedades en Drive...`,
        });
      }

      try {
        const data = await safeFetchJson<{
          ok?: boolean;
          configured?: boolean;
          folderId?: string;
          diagnostic?: string | null;
        }>(`/api/drive/status?folderId=${encodeURIComponent(driveFolderId)}`);
        if (!active) return;
        const configured = Boolean(data.configured);
        setDriveConfigured(configured);
        setDriveDiagnostic(data.diagnostic ?? null);
        if (data.folderId) setDriveFolderId(data.folderId);
        if (configured) {
          void handleSyncDrive({ folderId: data.folderId });
        }
      } catch (err) {
        if (active) {
          setDriveConfigured(false);
          setDriveDiagnostic(
            err instanceof Error
              ? err.message
              : 'No se pudo consultar el estado de Google Drive en el servidor.'
          );
        }
      }
    };

    void bootstrap();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLocalFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files);
      if (list.length === 0) return;

      const newSnapshots: SnapshotMeta[] = [];
      const newRows: SapRow[] = [];
      const newIssues: FileLoadIssue[] = [];

      for (const file of list) {
        try {
          const buffer = await file.arrayBuffer();
          const parsed = parseSapExcelBuffer(
            file.name,
            buffer,
            'local',
            new Date(file.lastModified).toISOString()
          );
          if (parsed.ok && parsed.snapshot) {
            newSnapshots.push(parsed.snapshot);
            newRows.push(...parsed.rows);
            newIssues.push({
              fileName: file.name,
              status: 'loaded',
              message: `${parsed.rows.length} posiciones importadas desde archivo local.`,
              source: 'local',
            });
          } else if (parsed.skipped) {
            newIssues.push({
              fileName: file.name,
              status: 'skipped',
              message: parsed.skipReason || 'Archivo omitido.',
              source: 'local',
            });
          } else {
            newIssues.push({
              fileName: file.name,
              status: 'error',
              message: parsed.error || 'Error al parsear el archivo.',
              source: 'local',
            });
          }
        } catch (err) {
          newIssues.push({
            fileName: file.name,
            status: 'error',
            message:
              err instanceof Error
                ? err.message
                : 'No se pudo leer el archivo desde el navegador.',
            source: 'local',
          });
        }
      }

      ingestParsedResults(newSnapshots, newRows, newIssues, false);
      if (newSnapshots.length > 0) {
        void saveSnapshotsToCache(newSnapshots, newRows);
      }
      setSelectedSnapshotId('ALL_LATEST');
      setBannerNotice({
        type: newSnapshots.length > 0 ? 'success' : 'error',
        text:
          newSnapshots.length > 0
            ? `Carga local completada: ${newSnapshots.length} archivo(s) procesados (${newRows.length} líneas).`
            : 'No se pudieron cargar registros válidos de los archivos seleccionados. Revisá la bitácora en Parámetros.',
      });
    },
    [ingestParsedResults]
  );

  const handleLoadSampleBatch = useCallback(() => {
    const batch = generateSampleRc60Batch();
    const newSnapshots: SnapshotMeta[] = [];
    const newRows: SapRow[] = [];
    const newIssues: FileLoadIssue[] = [];

    for (const item of batch) {
      const parsed = parseSapExcelBuffer(item.fileName, item.buffer, 'sample');
      if (parsed.ok && parsed.snapshot) {
        newSnapshots.push(parsed.snapshot);
        newRows.push(...parsed.rows);
        newIssues.push({
          fileName: item.fileName,
          status: 'loaded',
          message: `Archivo de prueba cargado (${parsed.rows.length} líneas).`,
          source: 'sample',
        });
      }
    }

    ingestParsedResults(newSnapshots, newRows, newIssues, false);
    setSelectedSnapshotId('ALL_LATEST');
    setBannerNotice({
      type: 'success',
      text: `Lote de prueba RC60 cargado: ${newSnapshots.length} snapshots (LOCAL, GARANTIA y EXPORTACION) con ${newRows.length} líneas.`,
    });
  }, [ingestParsedResults]);

  const handleClearAll = useCallback(() => {
    snapshotsRef.current = [];
    setSnapshots([]);
    setAllRawRows([]);
    setLoadIssues([]);
    setSelectedOrdVtas(null);
    setSelectedLineId(null);
    setSelectedSnapshotId('ALL_LATEST');
    setAnalysisDateFrom('');
    setAnalysisDateTo('');
    setBannerNotice(null);
    void clearCachedSession();
  }, []);

  const hasDateRangeFilter = Boolean(analysisDateFrom || analysisDateTo);

  const filteredSnapshots = useMemo(() => {
    if (!hasDateRangeFilter || analysisDateTarget !== 'snapshot') {
      return snapshots;
    }
    return snapshots.filter((s) => {
      if (analysisDateFrom && s.snapshotDayKey < analysisDateFrom) return false;
      if (analysisDateTo && s.snapshotDayKey > analysisDateTo) return false;
      return true;
    });
  }, [snapshots, hasDateRangeFilter, analysisDateTarget, analysisDateFrom, analysisDateTo]);

  useEffect(() => {
    if (
      selectedSnapshotId !== 'ALL_LATEST' &&
      !filteredSnapshots.some((s) => s.id === selectedSnapshotId)
    ) {
      setSelectedSnapshotId('ALL_LATEST');
    }
  }, [filteredSnapshots, selectedSnapshotId]);

  const scopedRawRows = useMemo(() => {
    if (!hasDateRangeFilter) return allRawRows;
    return allRawRows.filter((row) => {
      const targetDay =
        analysisDateTarget === 'snapshot'
          ? row.snapshotDayKey
          : row.fechaOrdVtas;
      if (!targetDay) return false;
      if (analysisDateFrom && targetDay < analysisDateFrom) return false;
      if (analysisDateTo && targetDay > analysisDateTo) return false;
      return true;
    });
  }, [
    allRawRows,
    hasDateRangeFilter,
    analysisDateTarget,
    analysisDateFrom,
    analysisDateTo,
  ]);

  const loadedDayBounds = useMemo(() => {
    let minDay: string | null = null;
    let maxDay: string | null = null;
    for (const s of snapshots) {
      if (!minDay || s.snapshotDayKey < minDay) minDay = s.snapshotDayKey;
      if (!maxDay || s.snapshotDayKey > maxDay) maxDay = s.snapshotDayKey;
    }
    return { minDay, maxDay };
  }, [snapshots]);

  const consolidatedRows = useMemo(
    () => getConsolidatedRows(scopedRawRows, selectedSnapshotId),
    [scopedRawRows, selectedSnapshotId]
  );

  const orderSummaries = useMemo(
    () => summarizeOrders(consolidatedRows),
    [consolidatedRows]
  );

  const uniqueLineAnalysis = useMemo(
    () =>
      buildUniqueLineSummaries(
        scopedRawRows,
        lineIdConfig,
        dueDateConfig,
        openReferenceClock,
        orderSummaries
      ),
    [
      scopedRawRows,
      lineIdConfig,
      dueDateConfig,
      openReferenceClock,
      orderSummaries,
    ]
  );

  const highValueAnalysis = useMemo(
    () =>
      analyzeHighValueOTs(
        consolidatedRows,
        orderSummaries,
        highValueConfig,
        dueDateConfig,
        lineIdConfig
      ),
    [
      consolidatedRows,
      orderSummaries,
      highValueConfig,
      dueDateConfig,
      lineIdConfig,
    ]
  );

  const cycleImprovementAnalysis = useMemo(
    () =>
      buildCycleImprovementAnalysis(
        uniqueLineAnalysis.lines,
        orderSummaries,
        targetStartHours,
        openReferenceClock
      ),
    [
      uniqueLineAnalysis.lines,
      orderSummaries,
      targetStartHours,
      openReferenceClock,
    ]
  );

  const detectedClasses = useMemo(() => {
    const set = new Set<string>();
    for (const r of allRawRows) {
      if (r.claseOrdVtas) set.add(r.claseOrdVtas);
    }
    return Array.from(set).sort();
  }, [allRawRows]);

  const handleInspectOrder = (ordVtas: string) => {
    setSelectedLineId(null);
    setSelectedOrdVtas(ordVtas);
    setActiveTab('traceability');
  };

  const handleInspectLine = (lineId: string) => {
    setSelectedOrdVtas(null);
    setSelectedLineId(lineId);
    setActiveTab('traceability');
  };

  return (
    <div className="flex min-h-screen bg-[#EFEFEF] text-[#1A232C]">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".xls,.xlsx,.csv,.txt"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void handleLocalFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        highValueAlertCount={highValueAnalysis.items.length}
        snapshotCount={snapshots.length}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          activeTab={activeTab}
          snapshots={filteredSnapshots}
          selectedSnapshotId={selectedSnapshotId}
          onSelectSnapshot={setSelectedSnapshotId}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onTriggerLocalUpload={() => fileInputRef.current?.click()}
          onSyncDrive={() => void handleSyncDrive()}
          isSyncingDrive={isSyncingDrive}
        />

        <main className="flex-1 p-4 sm:p-6">
          <div className="mx-auto max-w-[1440px] space-y-5">
            {bannerNotice && (
              <div
                role="status"
                className={`flex items-center justify-between gap-3 rounded-md border px-4 py-2.5 text-xs ${
                  bannerNotice.type === 'success'
                    ? 'border-[#8FBF4C]/60 bg-white text-[#1A232C]'
                    : 'border-[#FFAB40] bg-white text-[#1A232C]'
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  {bannerNotice.type === 'success' ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#4D7C0F]" />
                  ) : (
                    <AlertCircle className="h-4 w-4 shrink-0 text-[#B45309]" />
                  )}
                  <span>{bannerNotice.text}</span>
                  {bannerNotice.type === 'error' &&
                    bannerNotice.text.includes('Service Account') &&
                    activeTab !== 'settings' && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('settings')}
                        className="font-semibold text-[#056572] underline hover:text-[#0099A8]"
                      >
                        Ver guía de credenciales
                      </button>
                    )}
                </div>
                <button
                  type="button"
                  onClick={() => setBannerNotice(null)}
                  className="rounded p-1 text-[#5A6877] hover:bg-[#EFEFEF]"
                  aria-label="Cerrar notificación"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {snapshots.length > 0 && activeTab !== 'settings' && (
              <section
                aria-label="Filtro global de fechas para análisis"
                className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#DDE2E7] bg-white px-4 py-3 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="flex items-center gap-1.5 font-semibold text-[#056572]">
                    <CalendarRange className="h-4 w-4 text-[#0099A8]" />
                    <span>Período de análisis</span>
                  </div>

                  <select
                    aria-label="Campo de fecha para filtrar"
                    value={analysisDateTarget}
                    onChange={(e) =>
                      setAnalysisDateTarget(
                        e.target.value as 'snapshot' | 'fechaOrdVtas'
                      )
                    }
                    className="rounded border border-[#DDE2E7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
                  >
                    <option value="snapshot">Fecha del Snapshot (.xls)</option>
                    <option value="fechaOrdVtas">Fecha Ord.Vtas. (SAP)</option>
                  </select>

                  <label className="flex items-center gap-1.5 text-[#5A6877]">
                    <span>Desde:</span>
                    <input
                      aria-label="Fecha desde"
                      type="date"
                      value={analysisDateFrom}
                      onChange={(e) => setAnalysisDateFrom(e.target.value)}
                      className="font-mono-tabular rounded border border-[#DDE2E7] bg-white px-2 py-1 text-xs text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
                    />
                  </label>

                  <label className="flex items-center gap-1.5 text-[#5A6877]">
                    <span>Hasta:</span>
                    <input
                      aria-label="Fecha hasta"
                      type="date"
                      value={analysisDateTo}
                      onChange={(e) => setAnalysisDateTo(e.target.value)}
                      className="font-mono-tabular rounded border border-[#DDE2E7] bg-white px-2 py-1 text-xs text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
                    />
                  </label>

                  {hasDateRangeFilter && (
                    <button
                      type="button"
                      onClick={() => {
                        setAnalysisDateFrom('');
                        setAnalysisDateTo('');
                      }}
                      className="rounded border border-[#DDE2E7] px-2.5 py-1 text-xs font-semibold text-[#5A6877] hover:bg-[#EFEFEF] hover:text-[#1A232C]"
                    >
                      Limpiar fechas
                    </button>
                  )}

                  {driveConfigured &&
                    hasDateRangeFilter &&
                    analysisDateTarget === 'snapshot' && (
                      <button
                        type="button"
                        disabled={isSyncingDrive}
                        onClick={() => {
                          setDriveSyncPreset('date_range');
                          setDriveDateFrom(analysisDateFrom);
                          setDriveDateTo(analysisDateTo);
                          void handleSyncDrive({
                            preset: 'date_range',
                            dateFrom: analysisDateFrom,
                            dateTo: analysisDateTo,
                          });
                        }}
                        className="inline-flex items-center gap-1.5 rounded border border-[#0099A8] bg-white px-2.5 py-1 text-xs font-semibold text-[#056572] hover:bg-[#0099A8]/5 disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`h-3 w-3 ${
                            isSyncingDrive ? 'animate-spin' : ''
                          }`}
                        />
                        <span>Traer rango desde Drive</span>
                      </button>
                    )}
                </div>

                <div className="font-mono-tabular text-[11px] text-[#5A6877]">
                  <strong className="text-[#1A232C]">
                    {uniqueLineAnalysis.snapshotCount}
                  </strong>{' '}
                  snapshots ·{' '}
                  <strong className="text-[#1A232C]">
                    {uniqueLineAnalysis.rawRowCount.toLocaleString('es-AR')}
                  </strong>{' '}
                  filas →{' '}
                  <strong className="text-[#056572]">
                    {uniqueLineAnalysis.lines.length.toLocaleString('es-AR')}
                  </strong>{' '}
                  líneas únicas
                  {loadedDayBounds.minDay && loadedDayBounds.maxDay && (
                    <span className="hidden xl:inline">
                      {' '}
                      · Cargado: {formatIsoDateShort(loadedDayBounds.minDay)}–
                      {formatIsoDateShort(loadedDayBounds.maxDay)}
                    </span>
                  )}
                </div>
              </section>
            )}

            {snapshots.length === 0 && activeTab !== 'settings' ? (
              <EmptyDataBanner
                onLoadSample={handleLoadSampleBatch}
                onTriggerUpload={() => fileInputRef.current?.click()}
                onSyncDrive={() => {
                  if (driveDateFrom || driveDateTo) {
                    setDriveSyncPreset('date_range');
                    void handleSyncDrive({
                      preset: 'date_range',
                      dateFrom: driveDateFrom,
                      dateTo: driveDateTo,
                    });
                  } else {
                    void handleSyncDrive();
                  }
                }}
                isSyncingDrive={isSyncingDrive}
                driveConfigured={driveConfigured}
                driveFolderId={driveFolderId}
                driveDateFrom={driveDateFrom}
                onChangeDriveDateFrom={setDriveDateFrom}
                driveDateTo={driveDateTo}
                onChangeDriveDateTo={setDriveDateTo}
              />
            ) : activeTab === 'overview' ? (
              <DashboardOverview
                rows={consolidatedRows}
                orders={orderSummaries}
                uniqueLineAnalysis={uniqueLineAnalysis}
                highValueAlerts={highValueAnalysis.items}
                onNavigateToHighValue={() => setActiveTab('high-value')}
                onNavigateToLines={() => {
                  setSelectedOrdVtas(null);
                  setActiveTab('traceability');
                }}
                onSelectOrderForTraceability={handleInspectOrder}
              />
            ) : activeTab === 'cycle-analysis' ? (
              <CycleAnalysisView
                analysis={cycleImprovementAnalysis}
                lines={uniqueLineAnalysis.lines}
                targetStartHours={targetStartHours}
                onChangeTargetStartHours={setTargetStartHours}
                openReferenceClock={openReferenceClock}
                onChangeOpenReferenceClock={setOpenReferenceClock}
                onInspectOrder={handleInspectOrder}
                onInspectLine={handleInspectLine}
              />
            ) : activeTab === 'traceability' ? (
              <TraceabilityView
                orders={orderSummaries}
                allRawRows={scopedRawRows}
                uniqueLineAnalysis={uniqueLineAnalysis}
                lineIdConfig={lineIdConfig}
                dueDateConfig={dueDateConfig}
                openReferenceClock={openReferenceClock}
                onChangeOpenReferenceClock={setOpenReferenceClock}
                selectedOrdVtas={selectedOrdVtas}
                onSelectOrdVtas={setSelectedOrdVtas}
                selectedLineId={selectedLineId}
                onSelectLineId={setSelectedLineId}
              />
            ) : activeTab === 'high-value' ? (
              <HighValueOTView
                config={highValueConfig}
                onChangeConfig={setHighValueConfig}
                effectiveThreshold={highValueAnalysis.effectiveThreshold}
                totalEvaluatedOTLines={highValueAnalysis.totalEvaluatedOTLines}
                items={highValueAnalysis.items}
                onInspectOrder={handleInspectOrder}
                onInspectLine={handleInspectLine}
              />
            ) : (
              <SettingsAndDataView
                driveFolderId={driveFolderId}
                onChangeDriveFolderId={setDriveFolderId}
                driveSyncPreset={driveSyncPreset}
                onChangeDriveSyncPreset={setDriveSyncPreset}
                driveDateFrom={driveDateFrom}
                onChangeDriveDateFrom={setDriveDateFrom}
                driveDateTo={driveDateTo}
                onChangeDriveDateTo={setDriveDateTo}
                driveDailyClosingOnly={driveDailyClosingOnly}
                onChangeDriveDailyClosingOnly={setDriveDailyClosingOnly}
                driveIncludeSubfolders={driveIncludeSubfolders}
                onChangeDriveIncludeSubfolders={setDriveIncludeSubfolders}
                driveIncrementalSync={driveIncrementalSync}
                onChangeDriveIncrementalSync={setDriveIncrementalSync}
                driveAvailableRange={driveAvailableRange}
                driveConfigured={driveConfigured}
                driveDiagnostic={driveDiagnostic}
                isSyncingDrive={isSyncingDrive}
                onSyncDrive={() => void handleSyncDrive()}
                onFilesSelected={(f) => void handleLocalFiles(f)}
                onLoadSampleBatch={handleLoadSampleBatch}
                onClearAllSnapshots={handleClearAll}
                snapshots={snapshots}
                loadIssues={loadIssues}
                sampleRowForPreview={consolidatedRows[0] ?? allRawRows[0] ?? null}
                lineIdConfig={lineIdConfig}
                onChangeLineIdConfig={setLineIdConfig}
                dueDateConfig={dueDateConfig}
                onChangeDueDateConfig={setDueDateConfig}
                detectedClasses={detectedClasses}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
