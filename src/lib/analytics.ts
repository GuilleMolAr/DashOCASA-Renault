import {
  DEFAULT_LINE_ID_COLUMNS,
  type AmountColumnKey,
  type CycleGroupBreakdown,
  type CycleImprovementSummary,
  type DueDateConfig,
  type DueDateEvaluation,
  type HighValueConfig,
  type HighValueOTItem,
  type LineFieldChange,
  type LineIdConfig,
  type LineSnapshotEntry,
  type MonthlySeriesPoint,
  type OperationalStage,
  type OrderConfirmationStatus,
  type OrderCycleMetric,
  type OrderSummary,
  type OrderType,
  type SapColumnName,
  type SapRow,
  type UniqueLineAnalysisResult,
  type UniqueLineSummary,
  type WorkStartSource,
} from '../types/logistics';

const MONTH_NAMES_ES = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
];

export function hasValidBulto(nroBulto: string): boolean {
  const v = nroBulto.trim();
  return (
    v.length > 0 &&
    v !== '-' &&
    !/^0+$/.test(v) &&
    v.toLowerCase() !== 'null' &&
    v.toLowerCase() !== 'n/a'
  );
}

export function isCycleFinalized(estBulto: string): boolean {
  const norm = estBulto
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
  return norm === 'ciclo control finalizado';
}

export function isLineFinalized(row: SapRow): boolean {
  return hasValidBulto(row.nroBulto) && isCycleFinalized(row.estBulto);
}

export function getSapColumnRawString(
  row: SapRow,
  col: SapColumnName
): string {
  switch (col) {
    case 'Solicitante':
      return row.solicitante;
    case 'Fecha Ord.Vtas.':
      return row.fechaOrdVtas || '';
    case 'Clase Ord.Vtas.':
      return row.claseOrdVtas;
    case 'Ord.Vtas.':
      return row.ordVtas;
    case 'Pos.Ord.Vtas.':
      return row.posOrdVtas;
    case 'Fecha asignación':
      return row.fechaAsignacion || '';
    case 'Fecha reparto':
      return row.fechaReparto || '';
    case 'Precio Neto':
      return row.precioNeto ? String(row.precioNeto) : '';
    case 'Material':
      return row.material;
    case 'Texto breve de material':
      return row.textoBreveMaterial;
    case 'Cant.Pos.':
      return row.cantPos ? String(row.cantPos) : '';
    case 'Cant.Asig.':
      return row.cantAsig ? String(row.cantAsig) : '';
    case 'Imp.Asig.':
      return row.impAsig ? String(row.impAsig) : '';
    case 'Moneda Importe Asignado':
      return row.monedaImporteAsignado;
    case 'Entrega':
      return row.entrega;
    case 'Pos.Entrega':
      return row.posEntrega;
    case 'Importe Ent.':
      return row.importeEnt ? String(row.importeEnt) : '';
    case 'Moneda Importe Entrega':
      return row.monedaImporteEntrega;
    case 'Estado Ent.':
      return row.estadoEnt;
    case 'Fecha creación OT':
      return row.fechaCreacionOT || '';
    case 'Hora creación OT':
      return row.horaCreacionOT || '';
    case 'Num. OT':
      return row.numOT;
    case 'Pos.OT':
      return row.posOT;
    case 'Importe OT':
      return row.importeOT ? String(row.importeOT) : '';
    case 'Moneda Importe OT':
      return row.monedaImporteOT;
    case 'Estado OT':
      return row.estadoOT;
    case 'Nro. Bulto':
      return row.nroBulto;
    case 'Est.Bulto':
      return row.estBulto;
    case 'Tp.Alm.Pick.':
      return row.tpAlmPick;
    case 'Ubic.Picking':
      return row.ubicPicking;
    case 'Area Picking':
      return row.areaPicking;
    case 'Cant.Picking':
      return row.cantPicking ? String(row.cantPicking) : '';
    case 'Importe Picking':
      return row.importePicking ? String(row.importePicking) : '';
    case 'Moneda Importe Picking':
      return row.monedaImportePicking;
    case 'Error al emitir OT':
      return row.errorEmitirOT;
    case 'Importe Error':
      return row.importeError ? String(row.importeError) : '';
    case 'Moneda Importe Error':
      return row.monedaImporteError;
    case 'Imp.Ana.':
      return row.impAna ? String(row.impAna) : '';
    case 'Mod.Imp.Ana.':
      return row.modImpAna;
    case 'Cant. Lineas OT':
      return row.cantLineasOT ? String(row.cantLineasOT) : '';
    case 'Descripción Análisis':
      return row.descripcionAnalisis;
    default:
      return '';
  }
}

export function normalizeLineIdSegment(
  raw: string,
  emptyMarker = 'VACIO',
  uppercase = true,
  stripLeadingZeros = false
): string {
  let cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    const marker = emptyMarker.trim() || 'VACIO';
    return uppercase ? marker.toUpperCase() : marker;
  }
  if (stripLeadingZeros && /^0+\d+$/.test(cleaned)) {
    cleaned = cleaned.replace(/^0+(?=\d)/, '');
  }
  return uppercase ? cleaned.toUpperCase() : cleaned;
}

export function computeLineId(
  row: SapRow,
  config: LineIdConfig
): {
  lineId: string;
  keyParts: Array<{ column: SapColumnName; raw: string; normalized: string }>;
} {
  const columns =
    config.columns.length > 0 ? config.columns : DEFAULT_LINE_ID_COLUMNS;
  const separator = config.separator || '|';
  const emptyMarker = config.emptyMarker.trim() || 'VACIO';

  const keyParts = columns.map((column) => {
    const raw = getSapColumnRawString(row, column);
    const normalized = normalizeLineIdSegment(
      raw,
      emptyMarker,
      config.uppercase,
      Boolean(config.stripLeadingZeros)
    );
    return { column, raw, normalized };
  });

  return {
    lineId: keyParts.map((p) => p.normalized).join(separator),
    keyParts,
  };
}

export function getRowAmount(row: SapRow, column: AmountColumnKey): number {
  switch (column) {
    case 'importeOT':
      return row.importeOT;
    case 'impAsig':
      return row.impAsig;
    case 'importeEnt':
      return row.importeEnt;
    case 'importePicking':
      return row.importePicking;
    case 'impAna':
      return row.impAna;
    case 'precioNeto':
      return row.precioNeto;
    default:
      return row.importeOT;
  }
}

export function getRowCurrency(row: SapRow, column: AmountColumnKey): string {
  switch (column) {
    case 'importeOT':
      return (
        row.monedaImporteOT ||
        row.monedaImporteEntrega ||
        row.monedaImporteAsignado ||
        'ARS'
      );
    case 'impAsig':
      return row.monedaImporteAsignado || row.monedaImporteOT || 'ARS';
    case 'importeEnt':
      return row.monedaImporteEntrega || row.monedaImporteOT || 'ARS';
    case 'importePicking':
      return row.monedaImportePicking || row.monedaImporteOT || 'ARS';
    case 'impAna':
      return row.modImpAna || row.monedaImporteOT || 'ARS';
    default:
      return row.monedaImporteOT || row.monedaImporteAsignado || 'ARS';
  }
}

export function getConsolidatedRows(
  allRows: SapRow[],
  snapshotFilter: string // 'ALL_LATEST' or specific snapshotId
): SapRow[] {
  if (snapshotFilter !== 'ALL_LATEST') {
    return allRows.filter((r) => r.snapshotId === snapshotFilter);
  }

  // For each Ord.Vtas., keep all rows from its most recent snapshot so multi-OT
  // lines in the latest cut are preserved without dragging stale pre-OT rows from earlier cuts.
  const latestOrderSnapshot = new Map<
    string,
    { timestampMs: number; snapshotId: string }
  >();
  for (const row of allRows) {
    const prev = latestOrderSnapshot.get(row.ordVtas);
    if (!prev || row.timestampMs > prev.timestampMs) {
      latestOrderSnapshot.set(row.ordVtas, {
        timestampMs: row.timestampMs,
        snapshotId: row.snapshotId,
      });
    }
  }

  return allRows.filter((row) => {
    const latest = latestOrderSnapshot.get(row.ordVtas);
    return (
      latest &&
      row.timestampMs === latest.timestampMs &&
      row.snapshotId === latest.snapshotId
    );
  });
}

export function deriveLineStage(row: SapRow): OperationalStage {
  if (isLineFinalized(row)) return 'CICLO_FINALIZADO';
  if (hasValidBulto(row.nroBulto)) return 'BULTO_GENERADO';
  if (row.cantPicking > 0 || row.ubicPicking.trim().length > 0) {
    return 'PICKING_EN_CURSO';
  }
  if (row.numOT.trim().length > 0) return 'OT_EMITIDA';
  if (row.entrega.trim().length > 0) return 'ENTREGA_EMITIDA';
  return 'CREACION_ASIGNACION';
}

const STAGE_RANK: Record<OperationalStage, number> = {
  CREACION_ASIGNACION: 1,
  ENTREGA_EMITIDA: 2,
  OT_EMITIDA: 3,
  PICKING_EN_CURSO: 4,
  BULTO_GENERADO: 5,
  CICLO_FINALIZADO: 6,
};

export function summarizeOrders(rows: SapRow[]): OrderSummary[] {
  const byOrder = new Map<string, SapRow[]>();
  for (const row of rows) {
    const list = byOrder.get(row.ordVtas);
    if (list) list.push(row);
    else byOrder.set(row.ordVtas, [row]);
  }

  const summaries: OrderSummary[] = [];

  for (const [ordVtas, lines] of byOrder.entries()) {
    const sortedLines = [...lines].sort((a, b) =>
      a.posOrdVtas.localeCompare(b.posOrdVtas, 'es', { numeric: true })
    );
    const first = sortedLines[0];

    let finalizedPositions = 0;
    let bultoAssignedPositions = 0;
    let otIssuedPositions = 0;
    let pickingPositions = 0;
    let errorPositions = 0;
    let totalValueOT = 0;
    let totalValueAsig = 0;

    const entregasSet = new Set<string>();
    const otsSet = new Set<string>();
    const bultosSet = new Set<string>();
    let minStageRank = 99;
    let lowestStage: OperationalStage = 'CREACION_ASIGNACION';
    let latestSnap = first;

    for (const line of sortedLines) {
      if (line.timestampMs > latestSnap.timestampMs) latestSnap = line;
      if (isLineFinalized(line)) finalizedPositions++;
      if (hasValidBulto(line.nroBulto)) {
        bultoAssignedPositions++;
        bultosSet.add(line.nroBulto);
      }
      if (line.numOT.trim()) {
        otIssuedPositions++;
        otsSet.add(line.numOT);
      }
      if (line.entrega.trim()) entregasSet.add(line.entrega);
      if (line.cantPicking > 0) pickingPositions++;
      if (line.errorEmitirOT.trim()) errorPositions++;

      totalValueOT += line.importeOT || line.importeEnt || line.impAsig || 0;
      totalValueAsig += line.impAsig || 0;

      const stage = deriveLineStage(line);
      if (STAGE_RANK[stage] < minStageRank) {
        minStageRank = STAGE_RANK[stage];
        lowestStage = stage;
      }
    }

    const totalPositions = sortedLines.length;
    let confirmationStatus: OrderConfirmationStatus = 'PENDIENTE';
    if (totalPositions > 0 && finalizedPositions === totalPositions) {
      confirmationStatus = 'CONFIRMADO';
    } else if (errorPositions > 0) {
      confirmationStatus = 'CON_ERROR_OT';
    } else if (
      finalizedPositions > 0 ||
      bultoAssignedPositions > 0 ||
      pickingPositions > 0 ||
      otIssuedPositions > 0 ||
      entregasSet.size > 0
    ) {
      confirmationStatus = 'EN_PROCESO';
    }

    summaries.push({
      ordVtas,
      tipo: first.tipo,
      centro: first.centro,
      claseOrdVtas: first.claseOrdVtas,
      solicitante: first.solicitante,
      fechaOrdVtas: first.fechaOrdVtas,
      fechaReparto: first.fechaReparto,
      totalPositions,
      finalizedPositions,
      bultoAssignedPositions,
      otIssuedPositions,
      pickingPositions,
      errorPositions,
      confirmationStatus,
      currentStage:
        confirmationStatus === 'CONFIRMADO' ? 'CICLO_FINALIZADO' : lowestStage,
      totalValueOT,
      totalValueAsig,
      currency:
        first.monedaImporteOT ||
        first.monedaImporteAsignado ||
        first.monedaImporteEntrega ||
        'ARS',
      entregas: Array.from(entregasSet),
      ots: Array.from(otsSet),
      bultos: Array.from(bultosSet),
      latestSnapshotFile: latestSnap.archivo_origen,
      latestSnapshotIso: latestSnap.timestamp_snapshot,
      lines: sortedLines,
    });
  }

  return summaries.sort((a, b) => {
    const da = a.fechaOrdVtas || '';
    const db = b.fechaOrdVtas || '';
    return db.localeCompare(da);
  });
}

export function buildMonthlyFluctuation(
  rows: SapRow[],
  filterTipo: OrderType | 'ALL',
  filterClase: string | 'ALL'
): MonthlySeriesPoint[] {
  const filtered = rows.filter((r) => {
    if (filterTipo !== 'ALL' && r.tipo !== filterTipo) return false;
    if (filterClase !== 'ALL' && r.claseOrdVtas !== filterClase) return false;
    return true;
  });

  const monthBuckets = new Map<
    string,
    {
      orders: Set<string>;
      lines: number;
      confirmedOrdersMap: Map<string, { total: number; finalized: number }>;
      byTipoOrders: Record<OrderType, Set<string>>;
      byTipoLines: Record<OrderType, number>;
      byClaseOrders: Record<string, Set<string>>;
      byClaseLines: Record<string, number>;
    }
  >();

  for (const row of filtered) {
    const dateStr = row.fechaOrdVtas || row.timestamp_snapshot.slice(0, 10);
    const monthKey = dateStr.slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(monthKey)) continue;

    let bucket = monthBuckets.get(monthKey);
    if (!bucket) {
      bucket = {
        orders: new Set<string>(),
        lines: 0,
        confirmedOrdersMap: new Map(),
        byTipoOrders: {
          LOCAL: new Set(),
          GARANTIA: new Set(),
          EXPORTACION: new Set(),
          DESCONOCIDO: new Set(),
        },
        byTipoLines: {
          LOCAL: 0,
          GARANTIA: 0,
          EXPORTACION: 0,
          DESCONOCIDO: 0,
        },
        byClaseOrders: {},
        byClaseLines: {},
      };
      monthBuckets.set(monthKey, bucket);
    }

    bucket.orders.add(row.ordVtas);
    bucket.lines++;

    const orderProg = bucket.confirmedOrdersMap.get(row.ordVtas) || {
      total: 0,
      finalized: 0,
    };
    orderProg.total++;
    if (isLineFinalized(row)) orderProg.finalized++;
    bucket.confirmedOrdersMap.set(row.ordVtas, orderProg);

    bucket.byTipoOrders[row.tipo].add(row.ordVtas);
    bucket.byTipoLines[row.tipo]++;

    if (!bucket.byClaseOrders[row.claseOrdVtas]) {
      bucket.byClaseOrders[row.claseOrdVtas] = new Set();
      bucket.byClaseLines[row.claseOrdVtas] = 0;
    }
    bucket.byClaseOrders[row.claseOrdVtas].add(row.ordVtas);
    bucket.byClaseLines[row.claseOrdVtas]++;
  }

  const keys = Array.from(monthBuckets.keys()).sort();

  return keys.map((monthKey) => {
    const bucket = monthBuckets.get(monthKey)!;
    const [year, month] = monthKey.split('-').map(Number);
    const monthLabel = `${MONTH_NAMES_ES[(month - 1) % 12]} ${year}`;

    let confirmedOrders = 0;
    for (const prog of bucket.confirmedOrdersMap.values()) {
      if (prog.total > 0 && prog.finalized === prog.total) {
        confirmedOrders++;
      }
    }

    const byClase: Record<string, { orders: number; lines: number }> = {};
    for (const clase of Object.keys(bucket.byClaseLines)) {
      byClase[clase] = {
        orders: bucket.byClaseOrders[clase].size,
        lines: bucket.byClaseLines[clase],
      };
    }

    return {
      monthKey,
      monthLabel,
      ordersTotal: bucket.orders.size,
      linesTotal: bucket.lines,
      confirmedOrders,
      byTipo: {
        LOCAL: {
          orders: bucket.byTipoOrders.LOCAL.size,
          lines: bucket.byTipoLines.LOCAL,
        },
        GARANTIA: {
          orders: bucket.byTipoOrders.GARANTIA.size,
          lines: bucket.byTipoLines.GARANTIA,
        },
        EXPORTACION: {
          orders: bucket.byTipoOrders.EXPORTACION.size,
          lines: bucket.byTipoLines.EXPORTACION,
        },
        DESCONOCIDO: {
          orders: bucket.byTipoOrders.DESCONOCIDO.size,
          lines: bucket.byTipoLines.DESCONOCIDO,
        },
      },
      byClase,
    };
  });
}

function normalizeStatusText(value: string): string {
  return value
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function toLocalIsoDate(ms: number): string {
  const d = new Date(ms);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function addDaysToIso(
  isoDate: string,
  offsetDays: number,
  businessDaysOnly: boolean
): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d, 12, 0, 0);

  if (businessDaysOnly) {
    let added = 0;
    const step = offsetDays >= 0 ? 1 : -1;
    const target = Math.abs(offsetDays);
    while (added < target) {
      dt.setDate(dt.getDate() + step);
      const day = dt.getDay();
      if (day !== 0 && day !== 6) added++;
    }
  } else {
    dt.setDate(dt.getDate() + offsetDays);
  }

  return toLocalIsoDate(dt.getTime());
}

function diffCalendarDays(fromIso: string, toIso: string): number {
  const [y1, m1, d1] = fromIso.split('-').map(Number);
  const [y2, m2, d2] = toIso.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / (1000 * 60 * 60 * 24));
}

export function formatIsoDateShort(iso: string | null): string {
  if (!iso) return '—';
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function evaluateDueDate(
  row: SapRow,
  config: DueDateConfig,
  nowMs: number = Date.now()
): DueDateEvaluation {
  const triggerMap = new Map<string, string>();
  for (const t of config.triggerStatuses) {
    const n = normalizeStatusText(t);
    if (n) triggerMap.set(n, t.trim());
  }

  const candidates: string[] = [];
  if (config.statusSource === 'descripcionAnalisis') {
    candidates.push(row.descripcionAnalisis);
  } else if (config.statusSource === 'estadoOT') {
    candidates.push(row.estadoOT);
  } else {
    candidates.push(row.descripcionAnalisis, row.estadoOT);
  }

  let matchedStatus = '';
  for (const candidate of candidates) {
    const norm = normalizeStatusText(candidate);
    if (norm && triggerMap.has(norm)) {
      matchedStatus = candidate.trim();
      break;
    }
  }

  if (!matchedStatus) {
    return {
      applies: false,
      matchedStatus: row.descripcionAnalisis || row.estadoOT || '',
      ruleApplied: null,
      offsetDays: null,
      baseDateIso: null,
      rawDueDateIso: null,
      floorDateIso: null,
      dueDateIso: null,
      wasFloored: false,
      diffDays: null,
      state: 'no_aplica',
      label: '—',
    };
  }

  const claseNorm = normalizeStatusText(row.claseOrdVtas);
  const matchedClassRule = config.classOffsets.find(
    (r) => normalizeStatusText(r.claseOrdVtas) === claseNorm
  );
  const offsetDays = matchedClassRule
    ? matchedClassRule.offsetDays
    : config.defaultOffsetDays;
  const ruleLabel = `${row.claseOrdVtas || 'Sin clase'} (+${offsetDays}d)`;

  let baseDateIso: string | null = null;
  switch (config.baseDateColumn) {
    case 'fechaReparto':
      baseDateIso = row.fechaReparto;
      break;
    case 'fechaCreacionOT':
      baseDateIso = row.fechaCreacionOT;
      break;
    case 'fechaAsignacion':
      baseDateIso = row.fechaAsignacion;
      break;
    case 'fechaOrdVtas':
      baseDateIso = row.fechaOrdVtas;
      break;
  }

  if (!baseDateIso) {
    return {
      applies: true,
      matchedStatus,
      ruleApplied: ruleLabel,
      offsetDays,
      baseDateIso: null,
      rawDueDateIso: null,
      floorDateIso: null,
      dueDateIso: null,
      wasFloored: false,
      diffDays: null,
      state: 'sin_fecha_base',
      label: 'Sin fecha base SAP',
    };
  }

  const rawDueDateIso = addDaysToIso(
    baseDateIso,
    offsetDays,
    config.businessDaysOnly
  );
  const todayIso = toLocalIsoDate(nowMs);
  const snapshotDateIso = toLocalIsoDate(row.timestampMs);
  const floorDateIso =
    config.floorMode === 'today' ? todayIso : snapshotDateIso;

  const dueDateIso =
    rawDueDateIso >= floorDateIso ? rawDueDateIso : floorDateIso;
  const wasFloored = rawDueDateIso < floorDateIso;
  const diffDays = diffCalendarDays(todayIso, dueDateIso);

  if (diffDays < 0) {
    return {
      applies: true,
      matchedStatus,
      ruleApplied: ruleLabel,
      offsetDays,
      baseDateIso,
      rawDueDateIso,
      floorDateIso,
      dueDateIso,
      wasFloored,
      diffDays,
      state: 'vencido',
      label: `Vencida ${formatIsoDateShort(dueDateIso)} (${Math.abs(diffDays)}d)`,
    };
  }

  if (diffDays <= config.soonThresholdDays) {
    return {
      applies: true,
      matchedStatus,
      ruleApplied: ruleLabel,
      offsetDays,
      baseDateIso,
      rawDueDateIso,
      floorDateIso,
      dueDateIso,
      wasFloored,
      diffDays,
      state: 'proximo_vencer',
      label:
        diffDays === 0
          ? `Vence hoy (${formatIsoDateShort(dueDateIso)})`
          : `Vence en ${diffDays}d (${formatIsoDateShort(dueDateIso)})`,
    };
  }

  return {
    applies: true,
    matchedStatus,
    ruleApplied: ruleLabel,
    offsetDays,
    baseDateIso,
    rawDueDateIso,
    floorDateIso,
    dueDateIso,
    wasFloored,
    diffDays,
    state: 'en_termino',
    label: `En término (${formatIsoDateShort(dueDateIso)})`,
  };
}

function pickMoreProgressedRow(current: SapRow, candidate: SapRow): SapRow {
  const currFinal = isLineFinalized(current);
  const candFinal = isLineFinalized(candidate);
  if (candFinal !== currFinal) return candFinal ? candidate : current;

  const currRank = STAGE_RANK[deriveLineStage(current)];
  const candRank = STAGE_RANK[deriveLineStage(candidate)];
  if (candRank !== currRank) return candRank > currRank ? candidate : current;

  if (candidate.cantPicking !== current.cantPicking) {
    return candidate.cantPicking > current.cantPicking ? candidate : current;
  }
  if (hasValidBulto(candidate.nroBulto) !== hasValidBulto(current.nroBulto)) {
    return hasValidBulto(candidate.nroBulto) ? candidate : current;
  }
  return candidate;
}

function parseIsoStartOfDayMs(iso: string | null): number | null {
  if (!iso) return null;
  const match = iso.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const [, yyyy, mm, dd] = match;
  const ms = new Date(
    Number(yyyy),
    Number(mm) - 1,
    Number(dd),
    0,
    0,
    0,
    0
  ).getTime();
  return Number.isFinite(ms) ? ms : null;
}

export function detectWorkStart(row: SapRow): WorkStartSource {
  if (
    isLineFinalized(row) ||
    hasValidBulto(row.nroBulto) ||
    row.cantPicking > 0 ||
    row.ubicPicking.trim().length > 0
  ) {
    return 'picking_bulto';
  }

  if (row.numOT.trim().length > 0 && !row.errorEmitirOT.trim()) {
    const combined = `${normalizeStatusText(row.estadoOT)} ${normalizeStatusText(
      row.descripcionAnalisis
    )}`;
    const isUnworked =
      combined.includes('NO TRABAJAD') ||
      combined.includes('PARA EMITIR') ||
      combined.includes('SIN OT') ||
      combined.includes('ERROR');
    const isWorked =
      combined.includes('TRABAJ') ||
      combined.includes('CONFIRM') ||
      combined.includes('FINALIZ') ||
      combined.includes('PICK') ||
      combined.includes('PROCES') ||
      combined.includes('CERRAD');
    if (!isUnworked && isWorked) {
      return 'ot_trabajada';
    }
  }

  return 'none';
}

export function buildUniqueLineSummaries(
  allRawRows: SapRow[],
  lineIdConfig: LineIdConfig,
  dueDateConfig: DueDateConfig,
  openReferenceClock: 'snapshot' | 'now',
  orderSummaries: OrderSummary[],
  nowMs: number = Date.now()
): UniqueLineAnalysisResult {
  if (allRawRows.length === 0) {
    return {
      lines: [],
      rawRowCount: 0,
      snapshotCount: 0,
      intraSnapshotCollisions: 0,
    };
  }

  const orderMap = new Map<string, OrderSummary>();
  for (const o of orderSummaries) {
    orderMap.set(o.ordVtas, o);
  }

  let latestSessionSnapshotMs = 0;
  const distinctSnapshotIds = new Set<string>();
  for (const row of allRawRows) {
    distinctSnapshotIds.add(row.snapshotId);
    if (row.timestampMs > latestSessionSnapshotMs) {
      latestSessionSnapshotMs = row.timestampMs;
    }
  }

  const grouped = new Map<
    string,
    {
      keyParts: Array<{ column: SapColumnName; raw: string; normalized: string }>;
      rows: SapRow[];
    }
  >();

  for (const row of allRawRows) {
    const { lineId, keyParts } = computeLineId(row, lineIdConfig);
    const existing = grouped.get(lineId);
    if (existing) {
      existing.rows.push(row);
    } else {
      grouped.set(lineId, { keyParts, rows: [row] });
    }
  }

  const summaries: UniqueLineSummary[] = [];
  let intraSnapshotCollisions = 0;

  for (const [lineId, group] of grouped.entries()) {
    // Sort chronologically ascending and deduplicate same-snapshot repetitions
    const sorted = [...group.rows].sort((a, b) => {
      if (a.timestampMs !== b.timestampMs) return a.timestampMs - b.timestampMs;
      return a.archivo_origen.localeCompare(b.archivo_origen);
    });

    const dedupedBySnapshot = new Map<string, SapRow>();
    const collisionSnapshots = new Set<string>();
    for (const r of sorted) {
      const existing = dedupedBySnapshot.get(r.snapshotId);
      if (existing) {
        intraSnapshotCollisions++;
        collisionSnapshots.add(r.snapshotId);
        dedupedBySnapshot.set(r.snapshotId, pickMoreProgressedRow(existing, r));
      } else {
        dedupedBySnapshot.set(r.snapshotId, r);
      }
    }
    const chronological = Array.from(dedupedBySnapshot.values());
    const intraSnapshotCount = collisionSnapshots.size;

    const firstRow = chronological[0];
    const latestRow = chronological[chronological.length - 1];

    const history: LineSnapshotEntry[] = [];
    let dueDateChangedCount = 0;
    let dueDatePostponedCount = 0;
    let totalChangeCount = 0;
    let completedAtMs: number | null = null;
    let completedAtIso: string | null = null;
    let completedFile: string | null = null;

    let hadError = false;
    let firstErrorMessage: string | null = null;
    let errorFirstSeenAtMs: number | null = null;
    let candidateErrorResolvedAtMs: number | null = null;

    let workStartedAtMs: number | null = null;
    let workStartedIso: string | null = null;
    let workStartedFile: string | null = null;
    let workStartSource: WorkStartSource = 'none';

    for (let i = 0; i < chronological.length; i++) {
      const curr = chronological[i];
      const finalized = isLineFinalized(curr);
      if (finalized && completedAtMs === null) {
        completedAtMs = curr.timestampMs;
        completedAtIso = curr.timestamp_snapshot;
        completedFile = curr.archivo_origen;
      }

      const currErr = curr.errorEmitirOT.trim();
      if (currErr.length > 0) {
        hadError = true;
        if (errorFirstSeenAtMs === null) {
          errorFirstSeenAtMs = curr.timestampMs;
          firstErrorMessage = currErr;
        }
        candidateErrorResolvedAtMs = null;
      } else if (hadError && candidateErrorResolvedAtMs === null) {
        candidateErrorResolvedAtMs = curr.timestampMs;
      }

      const detectedWork = detectWorkStart(curr);
      if (detectedWork !== 'none' && workStartedAtMs === null) {
        workStartedAtMs = curr.timestampMs;
        workStartedIso = curr.timestamp_snapshot;
        workStartedFile = curr.archivo_origen;
        workStartSource = detectedWork;
      }

      // Evaluate due date as of the comparison reference (nowMs) so historical vs current status is clear
      const dueDate = evaluateDueDate(curr, dueDateConfig, nowMs);
      const changes: LineFieldChange[] = [];
      let dueDatePostponed = false;

      if (i > 0) {
        const prevEntry = history[i - 1];
        const prev = prevEntry.row;

        if (prev.estadoOT.trim() !== curr.estadoOT.trim()) {
          changes.push({
            field: 'Estado OT',
            from: prev.estadoOT || '—',
            to: curr.estadoOT || '—',
            kind: isLineFinalized(curr) ? 'progress' : 'neutral',
          });
        }
        if (
          prev.descripcionAnalisis.trim() !== curr.descripcionAnalisis.trim()
        ) {
          changes.push({
            field: 'Clasif. Análisis',
            from: prev.descripcionAnalisis || '—',
            to: curr.descripcionAnalisis || '—',
            kind: 'neutral',
          });
        }
        if (prev.estadoEnt.trim() !== curr.estadoEnt.trim()) {
          changes.push({
            field: 'Estado Ent.',
            from: prev.estadoEnt || '—',
            to: curr.estadoEnt || '—',
            kind: 'neutral',
          });
        }
        if (prev.cantPicking !== curr.cantPicking) {
          changes.push({
            field: 'Cant.Picking',
            from: String(prev.cantPicking),
            to: String(curr.cantPicking),
            kind: curr.cantPicking > prev.cantPicking ? 'progress' : 'neutral',
          });
        }
        if (prev.nroBulto.trim() !== curr.nroBulto.trim()) {
          changes.push({
            field: 'Nro. Bulto',
            from: prev.nroBulto || 'Sin bulto',
            to: curr.nroBulto || 'Sin bulto',
            kind: hasValidBulto(curr.nroBulto) ? 'progress' : 'neutral',
          });
        }
        if (prev.estBulto.trim() !== curr.estBulto.trim()) {
          changes.push({
            field: 'Est.Bulto',
            from: prev.estBulto || '—',
            to: curr.estBulto || '—',
            kind: isCycleFinalized(curr.estBulto) ? 'progress' : 'neutral',
          });
        }
        const prevAmt = prev.importeOT || prev.importeEnt || prev.impAsig;
        const currAmt = curr.importeOT || curr.importeEnt || curr.impAsig;
        if (Math.abs(prevAmt - currAmt) > 0.01) {
          changes.push({
            field: 'Importe',
            from: formatMoney(prevAmt, prev.monedaImporteOT || 'ARS'),
            to: formatMoney(currAmt, curr.monedaImporteOT || 'ARS'),
            kind: 'neutral',
          });
        }
        if (prev.errorEmitirOT.trim() !== curr.errorEmitirOT.trim()) {
          changes.push({
            field: 'Error OT',
            from: prev.errorEmitirOT || 'Sin error',
            to: curr.errorEmitirOT || 'Resuelto',
            kind: curr.errorEmitirOT.trim() ? 'alert' : 'progress',
          });
        }

        const prevDue = prevEntry.dueDate;
        if (prevDue.dueDateIso !== dueDate.dueDateIso) {
          dueDateChangedCount++;
          if (
            prevDue.dueDateIso &&
            dueDate.dueDateIso &&
            dueDate.dueDateIso > prevDue.dueDateIso
          ) {
            dueDatePostponed = true;
            dueDatePostponedCount++;
            changes.push({
              field: 'Vencimiento (postergado)',
              from: formatIsoDateShort(prevDue.dueDateIso),
              to: formatIsoDateShort(dueDate.dueDateIso),
              kind: 'due_postponed',
            });
          } else {
            changes.push({
              field: 'Vencimiento',
              from: prevDue.dueDateIso
                ? formatIsoDateShort(prevDue.dueDateIso)
                : prevDue.applies
                ? 'Sin fecha base'
                : 'No aplica',
              to: dueDate.dueDateIso
                ? formatIsoDateShort(dueDate.dueDateIso)
                : dueDate.applies
                ? 'Sin fecha base'
                : 'Cerrado / otro estado',
              kind: !dueDate.applies && prevDue.applies ? 'progress' : 'due_changed',
            });
          }
        }
      }

      totalChangeCount += changes.length;
      history.push({
        snapshotId: curr.snapshotId,
        archivo_origen: curr.archivo_origen,
        timestamp_snapshot: curr.timestamp_snapshot,
        timestampMs: curr.timestampMs,
        row: curr,
        isFinalized: finalized,
        stage: deriveLineStage(curr),
        dueDate,
        changes,
        dueDatePostponed,
      });
    }

    const latestEntry = history[history.length - 1];
    const isFinalizedNow = latestEntry.isFinalized;
    const cycleDurationMs =
      isFinalizedNow && completedAtMs !== null
        ? Math.max(0, completedAtMs - firstRow.timestampMs)
        : null;

    const otToCloseMs =
      isFinalizedNow &&
      completedAtMs !== null &&
      latestRow.otCreatedAtMs !== null
        ? Math.max(0, completedAtMs - latestRow.otCreatedAtMs)
        : null;

    const openRefMs =
      openReferenceClock === 'now' ? nowMs : latestSessionSnapshotMs;
    const openElapsedMs = !isFinalizedNow
      ? Math.max(0, openRefMs - firstRow.timestampMs)
      : null;

    const orderDateIso = latestRow.fechaOrdVtas || firstRow.fechaOrdVtas || null;
    const orderCreatedAtMs = parseIsoStartOfDayMs(orderDateIso);

    const latestHasError = latestRow.errorEmitirOT.trim().length > 0;
    const errorResolved =
      hadError && !latestHasError && candidateErrorResolvedAtMs !== null;
    const errorResolvedAtMs = errorResolved ? candidateErrorResolvedAtMs : null;
    const errorDurationMs =
      errorResolved &&
      errorResolvedAtMs !== null &&
      errorFirstSeenAtMs !== null
        ? Math.max(0, errorResolvedAtMs - errorFirstSeenAtMs)
        : null;
    const orderToErrorResolvedMs =
      errorResolved &&
      errorResolvedAtMs !== null &&
      orderCreatedAtMs !== null
        ? Math.max(0, errorResolvedAtMs - orderCreatedAtMs)
        : null;

    const workStarted = workStartedAtMs !== null;
    const orderToWorkStartMs =
      workStartedAtMs !== null && orderCreatedAtMs !== null
        ? Math.max(0, workStartedAtMs - orderCreatedAtMs)
        : null;
    const otToWorkStartMs =
      workStartedAtMs !== null && latestRow.otCreatedAtMs !== null
        ? Math.max(0, workStartedAtMs - latestRow.otCreatedAtMs)
        : null;
    const workToCloseMs =
      isFinalizedNow && completedAtMs !== null && workStartedAtMs !== null
        ? Math.max(0, completedAtMs - workStartedAtMs)
        : null;
    const orderToCloseMs =
      isFinalizedNow && completedAtMs !== null && orderCreatedAtMs !== null
        ? Math.max(0, completedAtMs - orderCreatedAtMs)
        : null;
    const orderOpenElapsedMs =
      !isFinalizedNow && orderCreatedAtMs !== null
        ? Math.max(0, openRefMs - orderCreatedAtMs)
        : null;

    const parentOrder = orderMap.get(latestRow.ordVtas);

    summaries.push({
      lineId,
      keyParts: group.keyParts,
      firstRow,
      latestRow,
      firstSeenMs: firstRow.timestampMs,
      firstSeenIso: firstRow.timestamp_snapshot,
      firstSeenFile: firstRow.archivo_origen,
      lastSeenMs: latestRow.timestampMs,
      lastSeenIso: latestRow.timestamp_snapshot,
      lastSeenFile: latestRow.archivo_origen,
      snapshotCount: chronological.length,
      isFinalized: isFinalizedNow,
      completedAtMs,
      completedAtIso,
      completedFile,
      cycleDurationMs,
      otToCloseMs,
      openElapsedMs,
      orderDateIso,
      orderCreatedAtMs,
      hadError,
      errorResolved,
      firstErrorMessage,
      errorFirstSeenAtMs,
      errorResolvedAtMs,
      errorDurationMs,
      orderToErrorResolvedMs,
      workStarted,
      workStartedAtMs,
      workStartedIso,
      workStartedFile,
      workStartSource,
      orderToWorkStartMs,
      otToWorkStartMs,
      workToCloseMs,
      orderToCloseMs,
      orderOpenElapsedMs,
      intraSnapshotCount,
      currentStage: latestEntry.stage,
      currentDueDate: latestEntry.dueDate,
      dueDateChangedCount,
      dueDatePostponedCount,
      totalChangeCount,
      orderConfirmationStatus: parentOrder?.confirmationStatus ?? 'PENDIENTE',
      orderProgressLabel: parentOrder
        ? `${parentOrder.finalizedPositions}/${parentOrder.totalPositions}`
        : '—',
      history,
    });
  }

  const lines = summaries.sort((a, b) => {
    // Open overdue or longer elapsed lines first, then recent activity
    const dueRank = (d: DueDateEvaluation) =>
      d.state === 'vencido'
        ? 3
        : d.state === 'proximo_vencer'
        ? 2
        : d.state === 'en_termino'
        ? 1
        : 0;
    const dr = dueRank(b.currentDueDate) - dueRank(a.currentDueDate);
    if (dr !== 0) return dr;
    if (a.isFinalized !== b.isFinalized) return a.isFinalized ? 1 : -1;
    return (b.openElapsedMs ?? 0) - (a.openElapsedMs ?? 0);
  });

  return {
    lines,
    rawRowCount: allRawRows.length,
    snapshotCount: distinctSnapshotIds.size,
    intraSnapshotCollisions,
  };
}

function avgNums(values: number[]): number | null {
  if (values.length === 0) return null;
  let sum = 0;
  for (const v of values) sum += v;
  return sum / values.length;
}

function medianNums(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

export function buildCycleImprovementAnalysis(
  lines: UniqueLineSummary[],
  orderSummaries: OrderSummary[],
  targetStartHours: number,
  openReferenceClock: 'snapshot' | 'now',
  nowMs: number = Date.now()
): CycleImprovementSummary {
  const safeTargetHours = Math.max(1, Math.min(720, Math.round(targetStartHours || 24)));
  const targetStartMs = safeTargetHours * 3_600_000;

  const orderMap = new Map<string, OrderSummary>();
  for (const ord of orderSummaries) {
    orderMap.set(ord.ordVtas, ord);
  }

  let latestSnapshotMs = 0;
  for (const line of lines) {
    if (line.lastSeenMs > latestSnapshotMs) latestSnapshotMs = line.lastSeenMs;
  }
  const openRefMs = openReferenceClock === 'now' ? nowMs : latestSnapshotMs || nowMs;

  const linesByOrder = new Map<string, UniqueLineSummary[]>();
  for (const l of lines) {
    const ordVtas = l.latestRow.ordVtas;
    const list = linesByOrder.get(ordVtas);
    if (list) list.push(l);
    else linesByOrder.set(ordVtas, [l]);
  }

  const orders: OrderCycleMetric[] = [];

  for (const [ordVtas, orderLines] of linesByOrder.entries()) {
    const parent = orderMap.get(ordVtas);
    const refLine = orderLines[0];

    const fechaOrdVtas =
      parent?.fechaOrdVtas ??
      orderLines.find((l) => l.orderDateIso)?.orderDateIso ??
      null;
    const orderCreatedAtMs = parseIsoStartOfDayMs(fechaOrdVtas);

    const totalLines = parent?.totalPositions ?? orderLines.length;
    const finalizedLines =
      parent?.finalizedPositions ?? orderLines.filter((l) => l.isFinalized).length;
    const isConfirmed =
      parent !== undefined
        ? parent.confirmationStatus === 'CONFIRMADO'
        : totalLines > 0 && finalizedLines === totalLines;

    // Track error lifecycle chronologically across ALL snapshots of this order
    // (handles SAP rows whose line_id changes when Num. OT goes from empty/VACIO to an issued OT)
    const orderSnapMap = new Map<
      string,
      { timestampMs: number; errors: string[] }
    >();
    for (const l of orderLines) {
      for (const h of l.history) {
        const errText = h.row.errorEmitirOT.trim();
        let snapEntry = orderSnapMap.get(h.snapshotId);
        if (!snapEntry) {
          snapEntry = { timestampMs: h.timestampMs, errors: [] };
          orderSnapMap.set(h.snapshotId, snapEntry);
        }
        if (errText.length > 0) {
          snapEntry.errors.push(errText);
        }
      }
    }
    const orderChronoSnaps = Array.from(orderSnapMap.values()).sort(
      (a, b) => a.timestampMs - b.timestampMs
    );

    let hadError = false;
    let firstErrorMessage: string | null = null;
    let errorFirstSeenAtMs: number | null = null;
    let candidateResolvedAtMs: number | null = null;

    for (const snap of orderChronoSnaps) {
      if (snap.errors.length > 0) {
        hadError = true;
        if (errorFirstSeenAtMs === null) {
          errorFirstSeenAtMs = snap.timestampMs;
          firstErrorMessage = snap.errors[0];
        }
        candidateResolvedAtMs = null;
      } else if (hadError && candidateResolvedAtMs === null) {
        candidateResolvedAtMs = snap.timestampMs;
      }
    }

    const latestOrderSnapHasError =
      parent !== undefined
        ? parent.errorPositions > 0
        : orderChronoSnaps.length > 0 &&
          orderChronoSnaps[orderChronoSnaps.length - 1].errors.length > 0;
    const errorResolved =
      hadError && !latestOrderSnapHasError && candidateResolvedAtMs !== null;

    let errorDurationMs: number | null = null;
    let orderToErrorResolvedMs: number | null = null;
    if (errorResolved && errorFirstSeenAtMs !== null && candidateResolvedAtMs !== null) {
      errorDurationMs = Math.max(0, candidateResolvedAtMs - errorFirstSeenAtMs);
      if (orderCreatedAtMs !== null) {
        orderToErrorResolvedMs = Math.max(0, candidateResolvedAtMs - orderCreatedAtMs);
      }
    }

    const startedLines = orderLines
      .filter((l) => l.workStarted && l.workStartedAtMs !== null)
      .sort((a, b) => a.workStartedAtMs! - b.workStartedAtMs!);
    const workStarted = startedLines.length > 0;
    const workStartedAtMs = workStarted ? startedLines[0].workStartedAtMs! : null;
    const workStartedIso = workStarted ? startedLines[0].workStartedIso : null;

    let completedAtMs: number | null = null;
    let completedAtIso: string | null = null;
    if (isConfirmed) {
      const finalizedWithTs = orderLines
        .filter((l) => l.completedAtMs !== null)
        .sort((a, b) => b.completedAtMs! - a.completedAtMs!);
      if (finalizedWithTs.length > 0) {
        completedAtMs = finalizedWithTs[0].completedAtMs;
        completedAtIso = finalizedWithTs[0].completedAtIso;
      }
    }

    const orderToWorkStartMs =
      workStartedAtMs !== null && orderCreatedAtMs !== null
        ? Math.max(0, workStartedAtMs - orderCreatedAtMs)
        : null;

    const otCreatedTimestamps = orderLines
      .map((l) => l.latestRow.otCreatedAtMs)
      .filter((v): v is number => v !== null);
    const minOtCreatedMs =
      otCreatedTimestamps.length > 0 ? Math.min(...otCreatedTimestamps) : null;
    const otToWorkStartMs =
      workStartedAtMs !== null && minOtCreatedMs !== null
        ? Math.max(0, workStartedAtMs - minOtCreatedMs)
        : null;

    const workToCloseMs =
      isConfirmed && completedAtMs !== null && workStartedAtMs !== null
        ? Math.max(0, completedAtMs - workStartedAtMs)
        : null;

    const orderToCloseMs =
      isConfirmed && completedAtMs !== null && orderCreatedAtMs !== null
        ? Math.max(0, completedAtMs - orderCreatedAtMs)
        : null;

    const openElapsedFromOrderMs =
      !isConfirmed && orderCreatedAtMs !== null
        ? Math.max(0, openRefMs - orderCreatedAtMs)
        : null;

    let projectedTotalMs: number | null = null;
    let potentialSavingsMs = 0;

    if (orderToCloseMs !== null) {
      if (orderToWorkStartMs !== null && workToCloseMs !== null) {
        const cappedPreWorkMs = Math.min(orderToWorkStartMs, targetStartMs);
        projectedTotalMs = Math.min(orderToCloseMs, cappedPreWorkMs + workToCloseMs);
        potentialSavingsMs = Math.max(0, orderToCloseMs - projectedTotalMs);
      } else {
        projectedTotalMs = orderToCloseMs;
      }
    } else if (
      !isConfirmed &&
      !workStarted &&
      openElapsedFromOrderMs !== null &&
      openElapsedFromOrderMs > targetStartMs
    ) {
      potentialSavingsMs = openElapsedFromOrderMs - targetStartMs;
    }

    orders.push({
      ordVtas,
      tipo: parent?.tipo ?? refLine.latestRow.tipo,
      centro: parent?.centro ?? refLine.latestRow.centro,
      claseOrdVtas: parent?.claseOrdVtas ?? refLine.latestRow.claseOrdVtas,
      solicitante: parent?.solicitante ?? refLine.latestRow.solicitante,
      fechaOrdVtas,
      totalLines,
      finalizedLines,
      isConfirmed,
      hadError,
      errorResolved,
      firstErrorMessage,
      errorDurationMs,
      orderToErrorResolvedMs,
      workStarted,
      workStartedIso,
      completedAtIso,
      orderToWorkStartMs,
      otToWorkStartMs,
      workToCloseMs,
      orderToCloseMs,
      openElapsedFromOrderMs,
      potentialSavingsMs,
      projectedTotalMs,
    });
  }

  orders.sort((a, b) => {
    if (b.potentialSavingsMs !== a.potentialSavingsMs) {
      return b.potentialSavingsMs - a.potentialSavingsMs;
    }
    return (
      (b.orderToCloseMs ?? b.openElapsedFromOrderMs ?? 0) -
      (a.orderToCloseMs ?? a.openElapsedFromOrderMs ?? 0)
    );
  });

  const confirmedWithOrderDate = orders.filter(
    (o) => o.isConfirmed && o.orderToCloseMs !== null
  );
  const openWithOrderDate = orders.filter(
    (o) => !o.isConfirmed && o.openElapsedFromOrderMs !== null
  );

  const orderToCloseValues = confirmedWithOrderDate.map((o) => o.orderToCloseMs!);
  const preWorkValues = orders
    .map((o) => o.orderToWorkStartMs)
    .filter((v): v is number => v !== null);
  const otToWorkValues = orders
    .map((o) => o.otToWorkStartMs)
    .filter((v): v is number => v !== null);
  const workToCloseValues = confirmedWithOrderDate
    .map((o) => o.workToCloseMs)
    .filter((v): v is number => v !== null);

  let preWorkSharePct: number | null = null;
  let executionSharePct: number | null = null;
  const bothStageOrders = confirmedWithOrderDate.filter(
    (o) => o.orderToWorkStartMs !== null && o.workToCloseMs !== null
  );
  if (bothStageOrders.length > 0) {
    let sumPre = 0;
    let sumExec = 0;
    for (const o of bothStageOrders) {
      sumPre += o.orderToWorkStartMs!;
      sumExec += o.workToCloseMs!;
    }
    if (sumPre + sumExec > 0) {
      preWorkSharePct = Math.round((sumPre / (sumPre + sumExec)) * 1000) / 10;
      executionSharePct = Math.round((100 - preWorkSharePct) * 10) / 10;
    }
  }

  const errorOrders = orders.filter((o) => o.hadError);
  const resolvedErrorOrders = errorOrders.filter((o) => o.errorResolved);
  const pendingErrorOrders = errorOrders.filter((o) => !o.errorResolved);

  const delayedOrders = orders.filter((o) => {
    if (o.orderToWorkStartMs !== null) return o.orderToWorkStartMs > targetStartMs;
    if (!o.workStarted && o.openElapsedFromOrderMs !== null) {
      return o.openElapsedFromOrderMs > targetStartMs;
    }
    return false;
  });

  const evaluableForDelayCount = orders.filter(
    (o) =>
      o.orderToWorkStartMs !== null ||
      (!o.workStarted && o.openElapsedFromOrderMs !== null)
  ).length;

  const confirmedProjectedValues = confirmedWithOrderDate
    .map((o) => o.projectedTotalMs)
    .filter((v): v is number => v !== null);
  const confirmedSavingsValues = confirmedWithOrderDate.map(
    (o) => o.potentialSavingsMs
  );
  const delayedConfirmedSavings = confirmedSavingsValues.filter((v) => v > 0);

  const totalConfirmedActualMs = orderToCloseValues.reduce((s, v) => s + v, 0);
  const totalConfirmedSavingsMs = confirmedSavingsValues.reduce((s, v) => s + v, 0);
  const leadTimeReductionPct =
    totalConfirmedActualMs > 0
      ? Math.round((totalConfirmedSavingsMs / totalConfirmedActualMs) * 1000) / 10
      : null;

  const buildBreakdown = (
    groupFn: (o: OrderCycleMetric) => string
  ): CycleGroupBreakdown[] => {
    const map = new Map<string, OrderCycleMetric[]>();
    for (const o of orders) {
      const key = groupFn(o) || 'SIN_DATO';
      const arr = map.get(key);
      if (arr) arr.push(o);
      else map.set(key, [o]);
    }
    return Array.from(map.entries())
      .map(([key, list]) => {
        const conf = list.filter(
          (o) => o.isConfirmed && o.orderToCloseMs !== null
        );
        return {
          key,
          label: key,
          orderCount: list.length,
          confirmedCount: conf.length,
          errorOrderCount: list.filter((o) => o.hadError).length,
          avgOrderToWorkStartMs: avgNums(
            list
              .map((o) => o.orderToWorkStartMs)
              .filter((v): v is number => v !== null)
          ),
          avgWorkToCloseMs: avgNums(
            conf
              .map((o) => o.workToCloseMs)
              .filter((v): v is number => v !== null)
          ),
          avgOrderToCloseMs: avgNums(conf.map((o) => o.orderToCloseMs!)),
          avgProjectedTotalMs: avgNums(
            conf
              .map((o) => o.projectedTotalMs)
              .filter((v): v is number => v !== null)
          ),
          avgSavingsMs: avgNums(conf.map((o) => o.potentialSavingsMs)),
        };
      })
      .sort((a, b) => b.orderCount - a.orderCount);
  };

  return {
    targetStartHours: safeTargetHours,
    orders,
    evaluatedOrderCount: orders.length,
    confirmedWithOrderDateCount: confirmedWithOrderDate.length,
    openWithOrderDateCount: openWithOrderDate.length,
    avgOrderToCloseMs: avgNums(orderToCloseValues),
    medianOrderToCloseMs: medianNums(orderToCloseValues),
    avgOrderToWorkStartMs: avgNums(preWorkValues),
    avgOtToWorkStartMs: avgNums(otToWorkValues),
    avgWorkToCloseMs: avgNums(workToCloseValues),
    preWorkSharePct,
    executionSharePct,
    errorOrderCount: errorOrders.length,
    errorResolvedCount: resolvedErrorOrders.length,
    errorPendingCount: pendingErrorOrders.length,
    avgOrderToErrorResolvedMs: avgNums(
      resolvedErrorOrders
        .map((o) => o.orderToErrorResolvedMs)
        .filter((v): v is number => v !== null)
    ),
    avgErrorDurationMs: avgNums(
      resolvedErrorOrders
        .map((o) => o.errorDurationMs)
        .filter((v): v is number => v !== null)
    ),
    avgOrderToCloseWithErrorMs: avgNums(
      confirmedWithOrderDate
        .filter((o) => o.hadError)
        .map((o) => o.orderToCloseMs!)
    ),
    avgOrderToCloseWithoutErrorMs: avgNums(
      confirmedWithOrderDate
        .filter((o) => !o.hadError)
        .map((o) => o.orderToCloseMs!)
    ),
    delayedStartOrderCount: delayedOrders.length,
    delayedStartPct:
      evaluableForDelayCount > 0
        ? Math.round((delayedOrders.length / evaluableForDelayCount) * 1000) /
          10
        : null,
    avgProjectedTotalMs: avgNums(confirmedProjectedValues),
    avgSavingsPerDelayedOrderMs: avgNums(delayedConfirmedSavings),
    avgSavingsAllConfirmedMs: avgNums(confirmedSavingsValues),
    totalRecoverableHours:
      Math.round((totalConfirmedSavingsMs / 3_600_000) * 10) / 10,
    leadTimeReductionPct,
    byTipo: buildBreakdown((o) => o.tipo),
    byClase: buildBreakdown((o) => o.claseOrdVtas || 'Sin clase'),
  };
}

export function formatDurationCompact(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '—';
  const totalMinutes = Math.max(0, Math.round(ms / (1000 * 60)));
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const hours = ms / (1000 * 60 * 60);
  if (hours < 24) return `${hours.toFixed(1)} h`;
  const days = Math.floor(hours / 24);
  const remHours = Math.round(hours % 24);
  return remHours > 0 ? `${days}d ${remHours}h (${hours.toFixed(0)} h)` : `${days}d (${hours.toFixed(0)} h)`;
}

export function analyzeHighValueOTs(
  rows: SapRow[],
  orderSummaries: OrderSummary[],
  config: HighValueConfig,
  dueDateConfig: DueDateConfig,
  lineIdConfig: LineIdConfig
): {
  effectiveThreshold: number;
  items: HighValueOTItem[];
  totalEvaluatedOTLines: number;
} {
  const orderConfirmedMap = new Map<string, boolean>();
  for (const ord of orderSummaries) {
    orderConfirmedMap.set(ord.ordVtas, ord.confirmationStatus === 'CONFIRMADO');
  }

  const candidateRows = rows.filter(
    (r) =>
      r.numOT.trim().length > 0 ||
      (config.includeOTWithError && r.errorEmitirOT.trim().length > 0) ||
      getRowAmount(r, config.amountColumn) > 0
  );

  const positiveAmounts = candidateRows
    .map((r) => getRowAmount(r, config.amountColumn))
    .filter((v) => v > 0)
    .sort((a, b) => a - b);

  let effectiveThreshold = config.fixedThreshold;
  if (config.thresholdMode === 'percentile') {
    if (positiveAmounts.length === 0) {
      effectiveThreshold = 0;
    } else {
      const p = Math.max(1, Math.min(99, config.percentileThreshold));
      const idx = Math.min(
        positiveAmounts.length - 1,
        Math.floor((p / 100) * positiveAmounts.length)
      );
      effectiveThreshold = positiveAmounts[idx];
    }
  }

  const nowMs = Date.now();
  const items: HighValueOTItem[] = [];

  for (const row of candidateRows) {
    const referenceAmount = getRowAmount(row, config.amountColumn);
    if (referenceAmount < effectiveThreshold) continue;

    const finalized = isLineFinalized(row);
    if (config.requireNotFinalizedBulto && finalized) continue;

    const refClockMs =
      config.referenceClock === 'snapshot' ? row.timestampMs : nowMs;
    const elapsedHours =
      row.otCreatedAtMs !== null
        ? Math.max(0, (refClockMs - row.otCreatedAtMs) / (1000 * 60 * 60))
        : null;

    const reasons: string[] = [];

    if (row.errorEmitirOT.trim().length > 0 && config.includeOTWithError) {
      reasons.push(`Error al emitir OT: ${row.errorEmitirOT}`);
    }

    if (
      elapsedHours !== null &&
      elapsedHours >= config.maxHoursSinceOT &&
      !finalized
    ) {
      reasons.push(
        `Antigüedad OT: ${elapsedHours.toFixed(1)} h (límite ${config.maxHoursSinceOT} h)`
      );
    }

    if (config.requireZeroPickingOrOpenOT && !finalized) {
      const estadoUpper = row.estadoOT.trim().toUpperCase();
      if (estadoUpper.includes('NO TRABAJADA')) {
        reasons.push(`Estado OT: ${row.estadoOT}`);
      } else if (row.numOT.trim().length > 0 && row.cantPicking === 0) {
        reasons.push('OT emitida sin cantidad en picking');
      } else if (
        hasValidBulto(row.nroBulto) &&
        !isCycleFinalized(row.estBulto)
      ) {
        reasons.push(`Bulto "${row.estBulto || 'Sin estado'}" sin cierre`);
      } else if (row.numOT.trim().length === 0 && !row.errorEmitirOT.trim()) {
        reasons.push('Posición valorizada sin OT emitida');
      }
    }

    if (reasons.length === 0) continue;

    let severity: 'critica' | 'alta' | 'observacion' = 'observacion';
    if (
      row.errorEmitirOT.trim().length > 0 ||
      (elapsedHours !== null && elapsedHours >= config.maxHoursSinceOT * 2)
    ) {
      severity = 'critica';
    } else if (
      elapsedHours !== null &&
      elapsedHours >= config.maxHoursSinceOT
    ) {
      severity = 'alta';
    }

    items.push({
      row,
      lineId: computeLineId(row, lineIdConfig).lineId,
      referenceAmount,
      currency: getRowCurrency(row, config.amountColumn),
      elapsedHours,
      reasons,
      severity,
      isOrderConfirmed: orderConfirmedMap.get(row.ordVtas) ?? false,
      dueDateStatus: evaluateDueDate(row, dueDateConfig, nowMs),
    });
  }

  items.sort((a, b) => {
    const sevRank = { critica: 3, alta: 2, observacion: 1 };
    if (sevRank[b.severity] !== sevRank[a.severity]) {
      return sevRank[b.severity] - sevRank[a.severity];
    }
    return b.referenceAmount - a.referenceAmount;
  });

  return {
    effectiveThreshold,
    items,
    totalEvaluatedOTLines: candidateRows.length,
  };
}

export function formatMoney(amount: number, currency = 'ARS'): string {
  const safeCurrency = currency.trim() || 'ARS';
  return `${safeCurrency} ${new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.round(amount))}`;
}

export function formatShortDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
}
