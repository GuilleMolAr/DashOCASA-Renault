import * as XLSX from 'xlsx';
import {
  EXPECTED_SAP_COLUMNS,
  type OrderType,
  type SapRow,
  type SnapshotMeta,
} from '../types/logistics';

export interface ParsedFilenameMeta {
  tipo: OrderType;
  centro: string | null;
  timestamp_snapshot: string;
  timestampMs: number;
  dayKey: string;
  patternMatched: boolean;
}

export interface ParseFileOutput {
  ok: boolean;
  skipped?: boolean;
  skipReason?: string;
  error?: string;
  snapshot?: SnapshotMeta;
  rows: SapRow[];
}

const VALID_TYPES = new Set<OrderType>(['LOCAL', 'GARANTIA', 'EXPORTACION']);

export function parseRc60Filename(
  fileName: string,
  fallbackModifiedTime?: string | null
): ParsedFilenameMeta {
  const baseName = fileName
    .replace(/\.(xls|xlsx)$/i, '')
    .replace(/\s*\(\d+\)$/, '')
    .trim();
  // Pattern: RC60_<TIPO>[_<CENTRO>]_<dd-mm-yyyy>_<hhmmss>
  const regex =
    /^RC60_([A-Za-z]+)(?:_([A-Za-z0-9_-]+))?_(\d{2}-\d{2}-\d{4})_(\d{6})$/i;
  const match = baseName.match(regex);

  if (match) {
    const rawTipo = match[1].toUpperCase();
    const tipo: OrderType = VALID_TYPES.has(rawTipo as OrderType)
      ? (rawTipo as OrderType)
      : 'DESCONOCIDO';
    const centro = match[2] ? match[2].toUpperCase() : null;
    const [dd, mm, yyyy] = match[3].split('-').map(Number);
    const hh = Number(match[4].slice(0, 2));
    const min = Number(match[4].slice(2, 4));
    const sec = Number(match[4].slice(4, 6));

    const date = new Date(yyyy, mm - 1, dd, hh, min, sec);
    if (!Number.isNaN(date.getTime())) {
      const dayKey = `${yyyy}-${String(mm).padStart(2, '0')}-${String(
        dd
      ).padStart(2, '0')}`;
      return {
        tipo,
        centro,
        timestamp_snapshot: date.toISOString(),
        timestampMs: date.getTime(),
        dayKey,
        patternMatched: true,
      };
    }
  }

  // Fallback inference if filename does not strictly match
  const upper = baseName.toUpperCase();
  let tipo: OrderType = 'DESCONOCIDO';
  if (upper.includes('EXPORTACION')) tipo = 'EXPORTACION';
  else if (upper.includes('GARANTIA')) tipo = 'GARANTIA';
  else if (upper.includes('LOCAL')) tipo = 'LOCAL';

  const fallbackDate = fallbackModifiedTime
    ? new Date(fallbackModifiedTime)
    : new Date();
  const validFallback = !Number.isNaN(fallbackDate.getTime())
    ? fallbackDate
    : new Date();

  return {
    tipo,
    centro: null,
    timestamp_snapshot: validFallback.toISOString(),
    timestampMs: validFallback.getTime(),
    dayKey: toIsoDateOnly(validFallback),
    patternMatched: false,
  };
}

function normalizeHeader(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

const COLUMN_ALIASES: Record<string, string[]> = {
  Solicitante: ['solicitante'],
  'Fecha Ord.Vtas.': ['fechaordvtas', 'fechaordenvtas', 'fechaordenventa'],
  'Clase Ord.Vtas.': ['claseordvtas', 'claseordenvtas', 'claseorden'],
  'Ord.Vtas.': ['ordvtas', 'ordenvtas', 'ordendeventa', 'pedido'],
  'Pos.Ord.Vtas.': ['posordvtas', 'posordenvtas', 'posicion'],
  'Fecha asignación': ['fechaasignacion', 'fechasignacion'],
  'Fecha reparto': ['fechareparto'],
  'Precio Neto': ['precioneto'],
  Material: ['material', 'codigo'],
  'Texto breve de material': ['textobrevedematerial', 'textobrevematerial', 'descripcionmaterial'],
  'Cant.Pos.': ['cantpos', 'cantidadpos', 'cantidadposicion'],
  'Cant.Asig.': ['cantasig', 'cantidadasignada'],
  'Imp.Asig.': ['impasig', 'importeassignado', 'importeassign'],
  'Moneda Importe Asignado': ['monedaimporteasignado', 'monedaimpasig'],
  Entrega: ['entrega'],
  'Pos.Entrega': ['posentrega', 'posicionentrega'],
  'Importe Ent.': ['importeent', 'importeentrega'],
  'Moneda Importe Entrega': ['monedaimporteentrega', 'monedaimpent'],
  'Estado Ent.': ['estadoent', 'estadoentrega'],
  'Fecha creación OT': ['fechacreacionot', 'fechacreaot'],
  'Hora creación OT': ['horacreacionot', 'horacreaot'],
  'Num. OT': ['numot', 'numeroot', 'nroot', 'ot'],
  'Pos.OT': ['posot', 'posicionot'],
  'Importe OT': ['importeott', 'importeot'],
  'Moneda Importe OT': ['monedaimporteot'],
  'Estado OT': ['estadoot'],
  'Nro. Bulto': ['nrobulto', 'nbulto', 'numerobulto', 'bulto'],
  'Est.Bulto': ['estbulto', 'estadobulto'],
  'Tp.Alm.Pick.': ['tpalmpick', 'tipoalmpicking', 'tipoalmacenpicking'],
  'Ubic.Picking': ['ubicpicking', 'ubicacionpicking'],
  'Area Picking': ['areapicking'],
  'Cant.Picking': ['cantpicking', 'cantidadpicking'],
  'Importe Picking': ['importepicking'],
  'Moneda Importe Picking': ['monedaimportepicking'],
  'Error al emitir OT': ['erroralemitirot', 'errorot'],
  'Importe Error': ['importeerror'],
  'Moneda Importe Error': ['monedaimporteerror'],
  'Imp.Ana.': ['impana', 'importeanalisis'],
  'Mod.Imp.Ana.': ['modimpana', 'monedaimpana', 'monedaimpanalisis'],
  'Cant. Lineas OT': ['cantlineasot', 'cantidadlineasot'],
  'Descripción Análisis': ['descripcionanalisis', 'descanalisis'],
};

function parseSapNumber(val: unknown): number {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : 0;
  }
  if (val === null || val === undefined) return 0;
  const raw = String(val).trim();
  if (!raw || raw === '-' || raw === 'N/A') return 0;

  // Handle SAP trailing minus sign (e.g. "102,920-" -> "-102,920")
  let cleaned = raw.replace(/\s+/g, '').replace(/[$€]/g, '');
  let isNegative = false;
  if (cleaned.endsWith('-')) {
    isNegative = true;
    cleaned = cleaned.slice(0, -1);
  } else if (cleaned.startsWith('-')) {
    isNegative = true;
    cleaned = cleaned.slice(1);
  }

  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');

  let normalized = cleaned;
  if (hasComma && hasDot) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      // European/SAP: 1.234,56
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      // US: 1,234.56
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    // SAP decimal comma (e.g. "1,000", "346626,72", "346626,720")
    const parts = cleaned.split(',');
    if (parts.length === 2 && parts[1].length <= 4) {
      normalized = cleaned.replace(',', '.');
    } else {
      normalized = cleaned.replace(/,/g, '');
    }
  }

  const num = Number(normalized);
  if (!Number.isFinite(num)) return 0;
  return isNegative ? -num : num;
}

function parseSapDate(val: unknown): string | null {
  if (val === null || val === undefined) return null;

  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return toIsoDateOnly(val);
  }

  if (typeof val === 'number' && val > 20000 && val < 90000) {
    // Excel serial date
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      const d = new Date(parsed.y, parsed.m - 1, parsed.d);
      if (!Number.isNaN(d.getTime())) return toIsoDateOnly(d);
    }
  }

  const str = String(val).trim();
  if (
    !str ||
    str === '00000000' ||
    str === '00.00.0000' ||
    str === '0000-00-00' ||
    str === '-'
  ) {
    return null;
  }

  // SAP YYYYMMDD (e.g. "20260331")
  const compactYmd = str.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (compactYmd) {
    const year = Number(compactYmd[1]);
    const month = Number(compactYmd[2]);
    const day = Number(compactYmd[3]);
    if (year >= 1990 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const d = new Date(year, month - 1, day);
      if (!Number.isNaN(d.getTime())) return toIsoDateOnly(d);
    }
  }

  // dd.mm.yyyy or dd/mm/yyyy or dd-mm-yyyy
  const dmyMatch = str.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    let year = Number(dmyMatch[3]);
    if (year < 100) year += 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const d = new Date(year, month - 1, day);
      if (!Number.isNaN(d.getTime())) return toIsoDateOnly(d);
    }
  }

  // yyyy-mm-dd
  const ymdMatch = str.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})/);
  if (ymdMatch) {
    const year = Number(ymdMatch[1]);
    const month = Number(ymdMatch[2]);
    const day = Number(ymdMatch[3]);
    const d = new Date(year, month - 1, day);
    if (!Number.isNaN(d.getTime())) return toIsoDateOnly(d);
  }

  return null;
}

function toIsoDateOnly(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function parseSapTime(val: unknown): string | null {
  if (val === null || val === undefined) return null;

  if (typeof val === 'number' && val >= 0 && val < 1) {
    const totalSeconds = Math.round(val * 24 * 60 * 60);
    const hh = String(Math.floor(totalSeconds / 3600) % 24).padStart(2, '0');
    const mm = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
    const ss = String(totalSeconds % 60).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  }

  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const hh = String(val.getHours()).padStart(2, '0');
    const mm = String(val.getMinutes()).padStart(2, '0');
    const ss = String(val.getSeconds()).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  }

  const str = String(val).trim();
  if (!str || str === '00:00:00' || str === '-') return null;
  const match = str.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (match) {
    const hh = String(Number(match[1])).padStart(2, '0');
    const mm = match[2];
    const ss = match[3] || '00';
    return `${hh}:${mm}:${ss}`;
  }
  return null;
}

function combineDateAndTime(dateIso: string | null, timeStr: string | null): number | null {
  if (!dateIso) return null;
  const [y, m, d] = dateIso.split('-').map(Number);
  if (!y || !m || !d) return null;
  if (timeStr) {
    const [hh, mm, ss] = timeStr.split(':').map(Number);
    const dt = new Date(y, m - 1, d, hh || 0, mm || 0, ss || 0);
    return Number.isNaN(dt.getTime()) ? null : dt.getTime();
  }
  const dt = new Date(y, m - 1, d, 0, 0, 0);
  return Number.isNaN(dt.getTime()) ? null : dt.getTime();
}

function cleanStr(val: unknown): string {
  if (val === null || val === undefined) return '';
  return String(val).trim();
}

function stripSurroundingQuotes(cell: string): string {
  const cleaned = cell.replace(/^\uFEFF/, '').trim();
  if (cleaned.length >= 2 && cleaned.startsWith('"') && cleaned.endsWith('"')) {
    return cleaned.slice(1, -1).replace(/""/g, '"').trim();
  }
  return cleaned;
}

function tryDecodeTextTable(buffer: ArrayBuffer): string[][] | null {
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 4) return null;

  // Skip binary OLE2 (.xls BIFF8) and ZIP (.xlsx) signatures
  const isOle2 =
    bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0;
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (isOle2 || isZip) return null;

  let text = '';
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    text = new TextDecoder('utf-16le').decode(bytes.slice(2));
  } else if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    text = new TextDecoder('utf-16be').decode(bytes.slice(2));
  } else {
    try {
      text = new TextDecoder('utf-8', { fatal: true })
        .decode(bytes)
        .replace(/^\uFEFF/, '');
    } catch {
      try {
        text = new TextDecoder('windows-1252')
          .decode(bytes)
          .replace(/^\uFEFF/, '');
      } catch {
        text = new TextDecoder('utf-8').decode(bytes).replace(/^\uFEFF/, '');
      }
    }
  }

  // Avoid treating HTML-table .xls as TSV
  const head = text.slice(0, 200).trim().toLowerCase();
  if (head.startsWith('<html') || head.startsWith('<!doctype') || head.startsWith('<?xml')) {
    return null;
  }

  if (!text.includes('\t')) return null;
  const lines = text
    .split(/\r\n|\n|\r/)
    .map((line) => line.split('\t').map(stripSurroundingQuotes))
    .filter((cells) => cells.some((c) => c.length > 0));

  return lines.length >= 2 ? lines : null;
}

export function parseSapExcelBuffer(
  fileName: string,
  buffer: ArrayBuffer,
  source: 'drive' | 'local' | 'sample',
  fallbackModifiedTime?: string | null,
  externalId?: string | null
): ParseFileOutput {
  if (fileName.toUpperCase().includes('RESUMEN')) {
    return {
      ok: false,
      skipped: true,
      skipReason: 'Archivo omitido por contener "RESUMEN" en el nombre.',
      rows: [],
    };
  }

  const filenameMeta = parseRc60Filename(fileName, fallbackModifiedTime);
  const warnings: string[] = [];
  if (!filenameMeta.patternMatched) {
    warnings.push(
      'El nombre no coincide exactamente con RC60_<TIPO>[_<CENTRO>]_<dd-mm-yyyy>_<hhmmss>.xls; se infirieron metadatos.'
    );
  }

  let matrix: unknown[][] = [];

  // Prioritize direct TSV decoding for SAP UTF-16LE / UTF-8 exports so numbers & dates stay exact
  const directTsv = tryDecodeTextTable(buffer);
  if (directTsv) {
    matrix = directTsv;
  } else {
    try {
      const workbook = XLSX.read(buffer, {
        type: 'array',
        cellDates: true,
      });
      const firstSheetName = workbook.SheetNames[0];
      if (firstSheetName) {
        const sheet = workbook.Sheets[firstSheetName];
        matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
          header: 1,
          defval: '',
          raw: true,
        });
      }
    } catch {
      return {
        ok: false,
        error: `No se pudo leer el archivo "${fileName}". Verificá que sea un .xls/.xlsx válido exportado desde SAP.`,
        rows: [],
      };
    }
  }

  if (matrix.length < 2) {
    return {
      ok: false,
      error: `El archivo "${fileName}" no contiene filas de datos (se esperan encabezados en la fila 1 y registros debajo).`,
      rows: [],
    };
  }

  const rawHeaders = (matrix[0] || []).map((cell) => cleanStr(cell));
  const headerIndexMap = new Map<string, number>();

  rawHeaders.forEach((header, idx) => {
    const norm = normalizeHeader(header);
    if (norm && !headerIndexMap.has(norm)) {
      headerIndexMap.set(norm, idx);
    }
  });

  // Map expected columns to matrix column indices
  const colIdx = new Map<string, number>();
  const missingColumns: string[] = [];

  for (const expected of EXPECTED_SAP_COLUMNS) {
    const aliases = COLUMN_ALIASES[expected] || [normalizeHeader(expected)];
    let foundIdx: number | undefined;
    for (const alias of aliases) {
      if (headerIndexMap.has(alias)) {
        foundIdx = headerIndexMap.get(alias);
        break;
      }
    }
    if (foundIdx === undefined) {
      const directNorm = normalizeHeader(expected);
      if (headerIndexMap.has(directNorm)) {
        foundIdx = headerIndexMap.get(directNorm);
      }
    }
    if (foundIdx !== undefined) {
      colIdx.set(expected, foundIdx);
    } else {
      missingColumns.push(expected);
    }
  }

  if (!colIdx.has('Ord.Vtas.')) {
    return {
      ok: false,
      error: `El archivo "${fileName}" no contiene la columna obligatoria "Ord.Vtas." en la fila 1.`,
      rows: [],
    };
  }

  if (missingColumns.length > 0) {
    warnings.push(
      `Faltan ${missingColumns.length} columnas esperadas (${missingColumns
        .slice(0, 4)
        .join(', ')}${missingColumns.length > 4 ? '...' : ''}).`
    );
  }

  const snapshotId = externalId
    ? `${externalId}__${fileName}`
    : `${fileName}__${filenameMeta.timestampMs}`;
  const rows: SapRow[] = [];

  const getCell = (row: unknown[], colName: string): unknown => {
    const idx = colIdx.get(colName);
    return idx === undefined ? '' : row[idx];
  };

  for (let i = 1; i < matrix.length; i++) {
    const rawRow = matrix[i];
    if (!Array.isArray(rawRow)) continue;

    const ordVtas = cleanStr(getCell(rawRow, 'Ord.Vtas.'));
    if (!ordVtas) continue;

    const posOrdVtas = cleanStr(getCell(rawRow, 'Pos.Ord.Vtas.'));
    const fechaCreacionOT = parseSapDate(getCell(rawRow, 'Fecha creación OT'));
    const horaCreacionOT = parseSapTime(getCell(rawRow, 'Hora creación OT'));

    rows.push({
      rowKey: `${snapshotId}::${ordVtas}::${posOrdVtas || String(i)}::${i}`,
      snapshotId,
      archivo_origen: fileName,
      timestamp_snapshot: filenameMeta.timestamp_snapshot,
      timestampMs: filenameMeta.timestampMs,
      snapshotDayKey: filenameMeta.dayKey,
      tipo: filenameMeta.tipo,
      centro: filenameMeta.centro,

      solicitante: cleanStr(getCell(rawRow, 'Solicitante')),
      fechaOrdVtas: parseSapDate(getCell(rawRow, 'Fecha Ord.Vtas.')),
      claseOrdVtas: cleanStr(getCell(rawRow, 'Clase Ord.Vtas.')) || 'SIN_CLASE',
      ordVtas,
      posOrdVtas,
      fechaAsignacion: parseSapDate(getCell(rawRow, 'Fecha asignación')),
      fechaReparto: parseSapDate(getCell(rawRow, 'Fecha reparto')),
      precioNeto: parseSapNumber(getCell(rawRow, 'Precio Neto')),
      material: cleanStr(getCell(rawRow, 'Material')),
      textoBreveMaterial: cleanStr(getCell(rawRow, 'Texto breve de material')),
      cantPos: parseSapNumber(getCell(rawRow, 'Cant.Pos.')),
      cantAsig: parseSapNumber(getCell(rawRow, 'Cant.Asig.')),
      impAsig: parseSapNumber(getCell(rawRow, 'Imp.Asig.')),
      monedaImporteAsignado: cleanStr(getCell(rawRow, 'Moneda Importe Asignado')),
      entrega: cleanStr(getCell(rawRow, 'Entrega')),
      posEntrega: cleanStr(getCell(rawRow, 'Pos.Entrega')),
      importeEnt: parseSapNumber(getCell(rawRow, 'Importe Ent.')),
      monedaImporteEntrega: cleanStr(getCell(rawRow, 'Moneda Importe Entrega')),
      estadoEnt: cleanStr(getCell(rawRow, 'Estado Ent.')),
      fechaCreacionOT,
      horaCreacionOT,
      otCreatedAtMs: combineDateAndTime(fechaCreacionOT, horaCreacionOT),
      numOT: cleanStr(getCell(rawRow, 'Num. OT')),
      posOT: cleanStr(getCell(rawRow, 'Pos.OT')),
      importeOT: parseSapNumber(getCell(rawRow, 'Importe OT')),
      monedaImporteOT: cleanStr(getCell(rawRow, 'Moneda Importe OT')),
      estadoOT: cleanStr(getCell(rawRow, 'Estado OT')),
      nroBulto: cleanStr(getCell(rawRow, 'Nro. Bulto')),
      estBulto: cleanStr(getCell(rawRow, 'Est.Bulto')),
      tpAlmPick: cleanStr(getCell(rawRow, 'Tp.Alm.Pick.')),
      ubicPicking: cleanStr(getCell(rawRow, 'Ubic.Picking')),
      areaPicking: cleanStr(getCell(rawRow, 'Area Picking')),
      cantPicking: parseSapNumber(getCell(rawRow, 'Cant.Picking')),
      importePicking: parseSapNumber(getCell(rawRow, 'Importe Picking')),
      monedaImportePicking: cleanStr(getCell(rawRow, 'Moneda Importe Picking')),
      errorEmitirOT: cleanStr(getCell(rawRow, 'Error al emitir OT')),
      importeError: parseSapNumber(getCell(rawRow, 'Importe Error')),
      monedaImporteError: cleanStr(getCell(rawRow, 'Moneda Importe Error')),
      impAna: parseSapNumber(getCell(rawRow, 'Imp.Ana.')),
      modImpAna: cleanStr(getCell(rawRow, 'Mod.Imp.Ana.')),
      cantLineasOT: parseSapNumber(getCell(rawRow, 'Cant. Lineas OT')),
      descripcionAnalisis: cleanStr(getCell(rawRow, 'Descripción Análisis')),
    });
  }

  if (rows.length === 0) {
    return {
      ok: false,
      error: `El archivo "${fileName}" se abrió pero no tiene filas válidas con "Ord.Vtas.".`,
      rows: [],
    };
  }

  return {
    ok: true,
    snapshot: {
      id: snapshotId,
      externalId: externalId ?? null,
      modifiedTime: fallbackModifiedTime ?? null,
      archivo_origen: fileName,
      tipo: filenameMeta.tipo,
      centro: filenameMeta.centro,
      timestamp_snapshot: filenameMeta.timestamp_snapshot,
      timestampMs: filenameMeta.timestampMs,
      snapshotDayKey: filenameMeta.dayKey,
      source,
      rowCount: rows.length,
      missingColumns,
      warnings,
    },
    rows,
  };
}

export function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
}
