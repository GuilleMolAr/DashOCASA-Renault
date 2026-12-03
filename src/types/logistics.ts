export type OrderType = 'LOCAL' | 'GARANTIA' | 'EXPORTACION' | 'DESCONOCIDO';

export type NavTab =
  | 'overview'
  | 'cycle-analysis'
  | 'traceability'
  | 'high-value'
  | 'settings';

export type DriveSyncPreset =
  | 'latest_3d'
  | 'daily_30d'
  | 'daily_all'
  | 'date_range'
  | 'all';

export const EXPECTED_SAP_COLUMNS = [
  'Solicitante',
  'Fecha Ord.Vtas.',
  'Clase Ord.Vtas.',
  'Ord.Vtas.',
  'Pos.Ord.Vtas.',
  'Fecha asignación',
  'Fecha reparto',
  'Precio Neto',
  'Material',
  'Texto breve de material',
  'Cant.Pos.',
  'Cant.Asig.',
  'Imp.Asig.',
  'Moneda Importe Asignado',
  'Entrega',
  'Pos.Entrega',
  'Importe Ent.',
  'Moneda Importe Entrega',
  'Estado Ent.',
  'Fecha creación OT',
  'Hora creación OT',
  'Num. OT',
  'Pos.OT',
  'Importe OT',
  'Moneda Importe OT',
  'Estado OT',
  'Nro. Bulto',
  'Est.Bulto',
  'Tp.Alm.Pick.',
  'Ubic.Picking',
  'Area Picking',
  'Cant.Picking',
  'Importe Picking',
  'Moneda Importe Picking',
  'Error al emitir OT',
  'Importe Error',
  'Moneda Importe Error',
  'Imp.Ana.',
  'Mod.Imp.Ana.',
  'Cant. Lineas OT',
  'Descripción Análisis',
] as const;

export type SapColumnName = (typeof EXPECTED_SAP_COLUMNS)[number];

export const DEFAULT_LINE_ID_COLUMNS: SapColumnName[] = [
  'Ord.Vtas.',
  'Pos.Ord.Vtas.',
  'Entrega',
  'Pos.Entrega',
  'Num. OT',
  'Pos.OT',
];

export interface LineIdConfig {
  columns: SapColumnName[];
  emptyMarker: string;
  separator: string;
  uppercase: boolean;
  stripLeadingZeros: boolean;
}

export type AmountColumnKey =
  | 'importeOT'
  | 'impAsig'
  | 'importeEnt'
  | 'importePicking'
  | 'impAna'
  | 'precioNeto';

export const AMOUNT_COLUMN_LABELS: Record<AmountColumnKey, string> = {
  importeOT: 'Importe OT',
  impAsig: 'Imp.Asig.',
  importeEnt: 'Importe Ent.',
  importePicking: 'Importe Picking',
  impAna: 'Imp.Ana.',
  precioNeto: 'Precio Neto',
};

export type BaseDateColumnKey =
  | 'fechaReparto'
  | 'fechaCreacionOT'
  | 'fechaAsignacion'
  | 'fechaOrdVtas';

export const BASE_DATE_LABELS: Record<BaseDateColumnKey, string> = {
  fechaReparto: 'Fecha reparto',
  fechaCreacionOT: 'Fecha creación OT',
  fechaAsignacion: 'Fecha asignación',
  fechaOrdVtas: 'Fecha Ord.Vtas.',
};

export type DueDateFloorMode = 'today' | 'snapshot';

export type DueDateStatusSource = 'auto' | 'descripcionAnalisis' | 'estadoOT';

export interface DueDateClassOffset {
  id: string;
  claseOrdVtas: string;
  offsetDays: number;
  notes?: string;
}

export interface DueDateConfig {
  triggerStatuses: string[];
  statusSource: DueDateStatusSource;
  baseDateColumn: BaseDateColumnKey;
  floorMode: DueDateFloorMode;
  businessDaysOnly: boolean;
  defaultOffsetDays: number;
  soonThresholdDays: number;
  classOffsets: DueDateClassOffset[];
}

export interface DueDateEvaluation {
  applies: boolean;
  matchedStatus: string;
  ruleApplied: string | null;
  offsetDays: number | null;
  baseDateIso: string | null;
  rawDueDateIso: string | null;
  floorDateIso: string | null;
  dueDateIso: string | null;
  wasFloored: boolean;
  diffDays: number | null;
  state: 'en_termino' | 'proximo_vencer' | 'vencido' | 'no_aplica' | 'sin_fecha_base';
  label: string;
}

export interface SnapshotMeta {
  id: string;
  externalId?: string | null;
  modifiedTime?: string | null;
  archivo_origen: string;
  tipo: OrderType;
  centro: string | null;
  timestamp_snapshot: string;
  timestampMs: number;
  snapshotDayKey: string;
  source: 'drive' | 'local' | 'sample';
  rowCount: number;
  missingColumns: string[];
  warnings: string[];
}

export interface SapRow {
  rowKey: string;
  snapshotId: string;
  archivo_origen: string;
  timestamp_snapshot: string;
  timestampMs: number;
  snapshotDayKey: string;
  tipo: OrderType;
  centro: string | null;

  solicitante: string;
  fechaOrdVtas: string | null;
  claseOrdVtas: string;
  ordVtas: string;
  posOrdVtas: string;
  fechaAsignacion: string | null;
  fechaReparto: string | null;
  precioNeto: number;
  material: string;
  textoBreveMaterial: string;
  cantPos: number;
  cantAsig: number;
  impAsig: number;
  monedaImporteAsignado: string;
  entrega: string;
  posEntrega: string;
  importeEnt: number;
  monedaImporteEntrega: string;
  estadoEnt: string;
  fechaCreacionOT: string | null;
  horaCreacionOT: string | null;
  otCreatedAtMs: number | null;
  numOT: string;
  posOT: string;
  importeOT: number;
  monedaImporteOT: string;
  estadoOT: string;
  nroBulto: string;
  estBulto: string;
  tpAlmPick: string;
  ubicPicking: string;
  areaPicking: string;
  cantPicking: number;
  importePicking: number;
  monedaImportePicking: string;
  errorEmitirOT: string;
  importeError: number;
  monedaImporteError: string;
  impAna: number;
  modImpAna: string;
  cantLineasOT: number;
  descripcionAnalisis: string;
}

export type OrderConfirmationStatus =
  | 'CONFIRMADO'
  | 'EN_PROCESO'
  | 'CON_ERROR_OT'
  | 'PENDIENTE';

export type OperationalStage =
  | 'CREACION_ASIGNACION'
  | 'ENTREGA_EMITIDA'
  | 'OT_EMITIDA'
  | 'PICKING_EN_CURSO'
  | 'BULTO_GENERADO'
  | 'CICLO_FINALIZADO';

export interface OrderSummary {
  ordVtas: string;
  tipo: OrderType;
  centro: string | null;
  claseOrdVtas: string;
  solicitante: string;
  fechaOrdVtas: string | null;
  fechaReparto: string | null;
  totalPositions: number;
  finalizedPositions: number;
  bultoAssignedPositions: number;
  otIssuedPositions: number;
  pickingPositions: number;
  errorPositions: number;
  confirmationStatus: OrderConfirmationStatus;
  currentStage: OperationalStage;
  totalValueOT: number;
  totalValueAsig: number;
  currency: string;
  entregas: string[];
  ots: string[];
  bultos: string[];
  latestSnapshotFile: string;
  latestSnapshotIso: string;
  lines: SapRow[];
}

export interface MonthlySeriesPoint {
  monthKey: string;
  monthLabel: string;
  ordersTotal: number;
  linesTotal: number;
  confirmedOrders: number;
  byTipo: Record<OrderType, { orders: number; lines: number }>;
  byClase: Record<string, { orders: number; lines: number }>;
}

export interface HighValueConfig {
  amountColumn: AmountColumnKey;
  thresholdMode: 'fixed' | 'percentile';
  fixedThreshold: number;
  percentileThreshold: number;
  maxHoursSinceOT: number;
  referenceClock: 'snapshot' | 'now';
  requireNotFinalizedBulto: boolean;
  requireZeroPickingOrOpenOT: boolean;
  includeOTWithError: boolean;
}

export interface HighValueOTItem {
  row: SapRow;
  lineId: string;
  referenceAmount: number;
  currency: string;
  elapsedHours: number | null;
  reasons: string[];
  severity: 'critica' | 'alta' | 'observacion';
  isOrderConfirmed: boolean;
  dueDateStatus: DueDateEvaluation;
}

export interface LineFieldChange {
  field: string;
  from: string;
  to: string;
  kind: 'progress' | 'due_postponed' | 'due_changed' | 'alert' | 'neutral';
}

export interface LineSnapshotEntry {
  snapshotId: string;
  archivo_origen: string;
  timestamp_snapshot: string;
  timestampMs: number;
  row: SapRow;
  isFinalized: boolean;
  stage: OperationalStage;
  dueDate: DueDateEvaluation;
  changes: LineFieldChange[];
  dueDatePostponed: boolean;
}

export type WorkStartSource = 'picking_bulto' | 'ot_trabajada' | 'none';

export interface UniqueLineSummary {
  lineId: string;
  keyParts: Array<{ column: SapColumnName; raw: string; normalized: string }>;
  firstRow: SapRow;
  latestRow: SapRow;
  firstSeenMs: number;
  firstSeenIso: string;
  firstSeenFile: string;
  lastSeenMs: number;
  lastSeenIso: string;
  lastSeenFile: string;
  snapshotCount: number;
  isFinalized: boolean;
  completedAtMs: number | null;
  completedAtIso: string | null;
  completedFile: string | null;
  cycleDurationMs: number | null;
  otToCloseMs: number | null;
  openElapsedMs: number | null;
  orderDateIso: string | null;
  orderCreatedAtMs: number | null;
  hadError: boolean;
  errorResolved: boolean;
  firstErrorMessage: string | null;
  errorFirstSeenAtMs: number | null;
  errorResolvedAtMs: number | null;
  errorDurationMs: number | null;
  orderToErrorResolvedMs: number | null;
  workStarted: boolean;
  workStartedAtMs: number | null;
  workStartedIso: string | null;
  workStartedFile: string | null;
  workStartSource: WorkStartSource;
  orderToWorkStartMs: number | null;
  otToWorkStartMs: number | null;
  workToCloseMs: number | null;
  orderToCloseMs: number | null;
  orderOpenElapsedMs: number | null;
  intraSnapshotCount: number;
  currentStage: OperationalStage;
  currentDueDate: DueDateEvaluation;
  dueDateChangedCount: number;
  dueDatePostponedCount: number;
  totalChangeCount: number;
  orderConfirmationStatus: OrderConfirmationStatus;
  orderProgressLabel: string;
  history: LineSnapshotEntry[];
}

export interface UniqueLineAnalysisResult {
  lines: UniqueLineSummary[];
  rawRowCount: number;
  snapshotCount: number;
  intraSnapshotCollisions: number;
}

export interface OrderCycleMetric {
  ordVtas: string;
  tipo: OrderType;
  centro: string | null;
  claseOrdVtas: string;
  solicitante: string;
  fechaOrdVtas: string | null;
  totalLines: number;
  finalizedLines: number;
  isConfirmed: boolean;
  hadError: boolean;
  errorResolved: boolean;
  firstErrorMessage: string | null;
  errorDurationMs: number | null;
  orderToErrorResolvedMs: number | null;
  workStarted: boolean;
  workStartedIso: string | null;
  completedAtIso: string | null;
  orderToWorkStartMs: number | null;
  otToWorkStartMs: number | null;
  workToCloseMs: number | null;
  orderToCloseMs: number | null;
  openElapsedFromOrderMs: number | null;
  potentialSavingsMs: number;
  projectedTotalMs: number | null;
}

export interface CycleGroupBreakdown {
  key: string;
  label: string;
  orderCount: number;
  confirmedCount: number;
  errorOrderCount: number;
  avgOrderToWorkStartMs: number | null;
  avgWorkToCloseMs: number | null;
  avgOrderToCloseMs: number | null;
  avgProjectedTotalMs: number | null;
  avgSavingsMs: number | null;
}

export interface CycleImprovementSummary {
  targetStartHours: number;
  orders: OrderCycleMetric[];
  evaluatedOrderCount: number;
  confirmedWithOrderDateCount: number;
  openWithOrderDateCount: number;
  avgOrderToCloseMs: number | null;
  medianOrderToCloseMs: number | null;
  avgOrderToWorkStartMs: number | null;
  avgOtToWorkStartMs: number | null;
  avgWorkToCloseMs: number | null;
  preWorkSharePct: number | null;
  executionSharePct: number | null;
  errorOrderCount: number;
  errorResolvedCount: number;
  errorPendingCount: number;
  avgOrderToErrorResolvedMs: number | null;
  avgErrorDurationMs: number | null;
  avgOrderToCloseWithErrorMs: number | null;
  avgOrderToCloseWithoutErrorMs: number | null;
  delayedStartOrderCount: number;
  delayedStartPct: number | null;
  avgProjectedTotalMs: number | null;
  avgSavingsPerDelayedOrderMs: number | null;
  avgSavingsAllConfirmedMs: number | null;
  totalRecoverableHours: number;
  leadTimeReductionPct: number | null;
  byTipo: CycleGroupBreakdown[];
  byClase: CycleGroupBreakdown[];
}

export interface FileLoadIssue {
  fileName: string;
  status: 'loaded' | 'skipped' | 'error';
  message: string;
  source: 'drive' | 'local' | 'sample';
}
