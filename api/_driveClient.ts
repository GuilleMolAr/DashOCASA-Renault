import { JWT } from 'google-auth-library';

export const DEFAULT_DRIVE_FOLDER_ID = '1vpo9b2PTC_4Vypec64tM2LchYJpSoTmI';

const FOLDER_ID_REGEX = /^[a-zA-Z0-9_-]{10,64}$/;

export interface DriveCredentials {
  clientEmail: string;
  privateKey: string;
}

export interface DriveSyncFilePayload {
  id: string;
  name: string;
  modifiedTime: string | null;
  size: number | null;
  contentBase64: string;
}

export interface DriveSkippedFile {
  id: string;
  name: string;
  reason: string;
}

export interface DriveSyncResponse {
  ok: boolean;
  folderId: string;
  totalFound: number;
  files: DriveSyncFilePayload[];
  skipped: DriveSkippedFile[];
  errors: Array<{ id?: string; name?: string; message: string }>;
  syncedAt: string;
}

export function resolveDriveFolderId(requestedFolderId?: unknown): string {
  let candidate =
    typeof requestedFolderId === 'string' && requestedFolderId.trim().length > 0
      ? requestedFolderId.trim()
      : (process.env.GOOGLE_DRIVE_FOLDER_ID || DEFAULT_DRIVE_FOLDER_ID).trim();

  // Extract folder ID if the user pasted a full Google Drive folder URL
  const urlMatch = candidate.match(/\/folders\/([a-zA-Z0-9_-]{10,64})/);
  if (urlMatch) {
    candidate = urlMatch[1];
  } else {
    const idParamMatch = candidate.match(/[?&]id=([a-zA-Z0-9_-]{10,64})/);
    if (idParamMatch) {
      candidate = idParamMatch[1];
    }
  }

  if (!FOLDER_ID_REGEX.test(candidate)) {
    throw new Error('El ID o link de carpeta de Google Drive tiene un formato inválido.');
  }
  return candidate;
}

function stripOuterQuotes(value: string): string {
  let trimmed = value.trim();
  // Strip markdown code fences if pasted from chat/docs
  trimmed = trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function normalizePrivateKey(rawKey: string): string {
  let key = stripOuterQuotes(rawKey).replace(/\\n/g, '\n').replace(/\r\n/g, '\n').trim();
  // If PEM headers exist on one line with spaces instead of newlines, restore PEM line breaks
  if (key.includes('-----BEGIN PRIVATE KEY-----') && !key.includes('\n')) {
    key = key
      .replace('-----BEGIN PRIVATE KEY-----', '-----BEGIN PRIVATE KEY-----\n')
      .replace('-----END PRIVATE KEY-----', '\n-----END PRIVATE KEY-----')
      .replace(/\s+(?=-----END PRIVATE KEY-----)/g, '\n');
  }
  return key;
}

export function getServiceAccountCredentials(): {
  credentials: DriveCredentials | null;
  diagnostic?: string;
} {
  const rawJsonEnv = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawJsonEnv) {
    const cleaned = stripOuterQuotes(rawJsonEnv);
    const candidates = [cleaned];
    if (cleaned.includes('\\"')) {
      candidates.push(cleaned.replace(/\\"/g, '"').replace(/\\\\n/g, '\\n'));
    }
    if (!cleaned.startsWith('{')) {
      try {
        candidates.push(Buffer.from(cleaned.replace(/\s+/g, ''), 'base64').toString('utf8'));
      } catch {
        // ignore base64 decode failure
      }
    }

    for (const candidate of candidates) {
      try {
        const parsed = JSON.parse(candidate) as {
          client_email?: string;
          private_key?: string;
        };
        if (parsed.client_email && parsed.private_key) {
          return {
            credentials: {
              clientEmail: parsed.client_email.trim(),
              privateKey: normalizePrivateKey(parsed.private_key),
            },
          };
        }
      } catch {
        // Fallback: extract client_email and private_key even if literal newlines broke JSON string
        const emailMatch = candidate.match(/"client_email"\s*:\s*"([^"]+)"/);
        const keyMatch = candidate.match(
          /"private_key"\s*:\s*"([\s\S]*?-----END PRIVATE KEY-----[^"]*)"/
        );
        if (emailMatch && keyMatch) {
          return {
            credentials: {
              clientEmail: emailMatch[1].trim(),
              privateKey: normalizePrivateKey(keyMatch[1]),
            },
          };
        }
      }
    }

    return {
      credentials: null,
      diagnostic: `La variable GOOGLE_SERVICE_ACCOUNT_JSON está definida (${rawJsonEnv.length} caracteres) pero no contiene un JSON válido con client_email y private_key.`,
    };
  }

  const clientEmail = (
    process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL ||
    process.env.GOOGLE_CLIENT_EMAIL ||
    ''
  ).trim();
  const privateKeyRaw = process.env.GOOGLE_PRIVATE_KEY?.trim() || '';

  if (clientEmail && privateKeyRaw) {
    return {
      credentials: {
        clientEmail: stripOuterQuotes(clientEmail),
        privateKey: normalizePrivateKey(privateKeyRaw),
      },
    };
  }

  if (clientEmail && !privateKeyRaw) {
    return {
      credentials: null,
      diagnostic:
        'Falta la variable GOOGLE_PRIVATE_KEY para completar la Service Account.',
    };
  }

  if (!clientEmail && privateKeyRaw) {
    return {
      credentials: null,
      diagnostic:
        'Falta la variable GOOGLE_SERVICE_ACCOUNT_EMAIL para completar la Service Account.',
    };
  }

  return {
    credentials: null,
    diagnostic:
      'No hay credenciales de Service Account configuradas en el servidor (AI Studio Secrets / .env / Vercel Environment Variables).',
  };
}

export function getDriveConfigStatus(requestedFolderId?: unknown) {
  const { credentials, diagnostic } = getServiceAccountCredentials();
  let folderId = DEFAULT_DRIVE_FOLDER_ID;
  try {
    folderId = resolveDriveFolderId(requestedFolderId);
  } catch {
    folderId = DEFAULT_DRIVE_FOLDER_ID;
  }

  return {
    configured: Boolean(credentials),
    folderId,
    serviceAccountConfigured: Boolean(credentials),
    authMode: credentials ? 'service_account' : 'unconfigured',
    diagnostic: credentials ? null : diagnostic ?? null,
  };
}

interface DriveFileEntry {
  id: string;
  name: string;
  mimeType?: string;
  modifiedTime?: string;
  size?: string;
}

let cachedAuthToken: {
  clientEmail: string;
  accessToken: string;
  expiresAtMs: number;
} | null = null;

async function getDriveAccessToken(): Promise<{
  accessToken: string;
  clientEmail: string;
}> {
  const { credentials: creds, diagnostic } = getServiceAccountCredentials();

  if (!creds) {
    throw new Error(
      diagnostic ||
        'Faltan credenciales de Google Service Account en las variables de entorno del servidor (GOOGLE_SERVICE_ACCOUNT_JSON o GOOGLE_SERVICE_ACCOUNT_EMAIL / GOOGLE_PRIVATE_KEY).'
    );
  }

  const now = Date.now();
  if (
    cachedAuthToken &&
    cachedAuthToken.clientEmail === creds.clientEmail &&
    cachedAuthToken.expiresAtMs - now > 5 * 60 * 1000
  ) {
    return {
      accessToken: cachedAuthToken.accessToken,
      clientEmail: cachedAuthToken.clientEmail,
    };
  }

  const jwtClient = new JWT({
    email: creds.clientEmail,
    key: creds.privateKey,
    scopes: ['https://www.googleapis.com/auth/drive.readonly'],
  });

  const tokenResult = await jwtClient.getAccessToken();
  const accessToken =
    typeof tokenResult === 'string' ? tokenResult : tokenResult?.token;

  if (!accessToken) {
    throw new Error('No se pudo obtener un token de acceso válido desde Google Auth.');
  }

  const expiryDate =
    typeof jwtClient.credentials.expiry_date === 'number'
      ? jwtClient.credentials.expiry_date
      : now + 50 * 60 * 1000;

  cachedAuthToken = {
    clientEmail: creds.clientEmail,
    accessToken,
    expiresAtMs: expiryDate,
  };

  return { accessToken, clientEmail: creds.clientEmail };
}

export interface DriveListedFile {
  id: string;
  name: string;
  modifiedTime: string | null;
  size: number | null;
}

export type DriveSyncPreset =
  | 'latest_3d'
  | 'daily_30d'
  | 'daily_all'
  | 'date_range'
  | 'all';

export interface DriveListOptions {
  folderId?: unknown;
  syncPreset?: unknown;
  dateFrom?: unknown;
  dateTo?: unknown;
  dailyClosingOnly?: unknown;
  includeSubfolders?: unknown;
}

export interface DriveListResponse {
  ok: boolean;
  folderId: string;
  totalFound: number;
  totalMatchingExtension: number;
  minDayKey: string | null;
  maxDayKey: string | null;
  syncPreset: DriveSyncPreset;
  files: DriveListedFile[];
  skipped: DriveSkippedFile[];
}

function parseRc60DateFromName(fileName: string): {
  timestampMs: number | null;
  dayKey: string | null;
  seriesKey: string;
} {
  const baseName = fileName
    .replace(/\.(xls|xlsx)$/i, '')
    .replace(/\s*\(\d+\)$/, '')
    .trim();
  const match = baseName.match(
    /^RC60_([A-Za-z]+)(?:_([A-Za-z0-9_-]+))?_(\d{2}-\d{2}-\d{4})_(\d{6})$/i
  );
  if (!match) {
    return { timestampMs: null, dayKey: null, seriesKey: baseName };
  }
  const tipo = match[1].toUpperCase();
  const centro = match[2] ? match[2].toUpperCase() : 'SIN_CENTRO';
  const [dd, mm, yyyy] = match[3].split('-').map(Number);
  const hh = Number(match[4].slice(0, 2));
  const min = Number(match[4].slice(2, 4));
  const sec = Number(match[4].slice(4, 6));
  const timestampMs = Date.UTC(yyyy, mm - 1, dd, hh, min, sec);
  const dayKey = `${yyyy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(
    2,
    '0'
  )}`;
  return {
    timestampMs: Number.isNaN(timestampMs) ? null : timestampMs,
    dayKey,
    seriesKey: `${tipo}::${centro}`,
  };
}

function subtractDaysFromDayKey(dayKey: string, days: number): string {
  const [y, m, d] = dayKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d - days));
  const yyyy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function normalizeDateParam(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : null;
}

export async function listDriveFolderFiles(
  optionsOrFolderId?: unknown,
  requestedPreset?: unknown
): Promise<DriveListResponse> {
  const opts: DriveListOptions =
    optionsOrFolderId &&
    typeof optionsOrFolderId === 'object' &&
    !Array.isArray(optionsOrFolderId)
      ? (optionsOrFolderId as DriveListOptions)
      : { folderId: optionsOrFolderId, syncPreset: requestedPreset };

  const folderId = resolveDriveFolderId(opts.folderId);
  const validPresets: DriveSyncPreset[] = [
    'latest_3d',
    'daily_30d',
    'daily_all',
    'date_range',
    'all',
  ];
  const syncPreset: DriveSyncPreset = validPresets.includes(
    opts.syncPreset as DriveSyncPreset
  )
    ? (opts.syncPreset as DriveSyncPreset)
    : 'latest_3d';

  const dateFrom = normalizeDateParam(opts.dateFrom);
  const dateTo = normalizeDateParam(opts.dateTo);
  const dailyClosingOnly = Boolean(opts.dailyClosingOnly);
  const includeSubfolders = Boolean(opts.includeSubfolders);

  const { accessToken, clientEmail } = await getDriveAccessToken();

  const folderCheckUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
    folderId
  )}?fields=id,name,mimeType&supportsAllDrives=true`;
  const folderCheckRes = await fetch(folderCheckUrl, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (folderCheckRes.status === 404 || folderCheckRes.status === 403) {
    throw new Error(
      `La Service Account (${clientEmail}) no tiene acceso a la carpeta ${folderId}. Abrí Google Drive, compartí esa carpeta con ${clientEmail} (permiso Lector) y volvé a sincronizar.`
    );
  }
  if (!folderCheckRes.ok) {
    throw new Error(
      `No se pudo verificar la carpeta ${folderId} en Google Drive (HTTP ${folderCheckRes.status}).`
    );
  }

  const listFolderChildren = async (parentId: string): Promise<DriveFileEntry[]> => {
    const entries: DriveFileEntry[] = [];
    let pageToken: string | undefined;
    do {
      const params = new URLSearchParams({
        q: `'${parentId}' in parents and trashed = false`,
        fields: 'nextPageToken, files(id, name, mimeType, modifiedTime, size)',
        pageSize: '1000',
        supportsAllDrives: 'true',
        includeItemsFromAllDrives: 'true',
      });
      if (pageToken) params.set('pageToken', pageToken);

      const listUrl = `https://www.googleapis.com/drive/v3/files?${params.toString()}`;
      const listRes = await fetch(listUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!listRes.ok) {
        throw new Error(
          `Google Drive API respondió ${listRes.status} al listar la carpeta ${parentId}.`
        );
      }
      const listText = await listRes.text();
      if (listText.trim().startsWith('<')) {
        throw new Error(
          `Google Drive devolvió una página HTML en lugar de JSON (HTTP ${listRes.status}). Reintentá la sincronización en unos segundos.`
        );
      }
      let data: { files?: DriveFileEntry[]; nextPageToken?: string };
      try {
        data = JSON.parse(listText) as {
          files?: DriveFileEntry[];
          nextPageToken?: string;
        };
      } catch {
        throw new Error(
          `Respuesta inválida de Google Drive al listar la carpeta ${parentId}.`
        );
      }
      if (Array.isArray(data.files)) entries.push(...data.files);
      pageToken = data.nextPageToken;
    } while (pageToken);
    return entries;
  };

  const allEntries: DriveFileEntry[] = [];
  const maxDepth = includeSubfolders ? 2 : 0;
  const queue: Array<{ id: string; depth: number }> = [{ id: folderId, depth: 0 }];
  const visitedFolders = new Set<string>();

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visitedFolders.has(current.id)) continue;
    visitedFolders.add(current.id);

    const children = await listFolderChildren(current.id);
    for (const entry of children) {
      if (entry.mimeType === 'application/vnd.google-apps.folder') {
        if (current.depth < maxDepth) {
          queue.push({ id: entry.id, depth: current.depth + 1 });
        }
      } else {
        allEntries.push(entry);
      }
    }
  }

  const candidates: Array<{
    file: DriveListedFile;
    parsedTs: number;
    dayKey: string | null;
    seriesKey: string;
  }> = [];
  const skipped: DriveSkippedFile[] = [];

  for (const entry of allEntries) {
    const upperName = entry.name.toUpperCase();
    if (upperName.includes('RESUMEN')) {
      skipped.push({
        id: entry.id,
        name: entry.name,
        reason: 'Omitido por regla operativa (contiene "RESUMEN" en el nombre).',
      });
      continue;
    }

    if (!/\.(xls|xlsx)$/i.test(entry.name)) {
      skipped.push({
        id: entry.id,
        name: entry.name,
        reason: 'Formato no admitido (solo archivos .xls / .xlsx).',
      });
      continue;
    }

    const meta = parseRc60DateFromName(entry.name);
    const fallbackTs = entry.modifiedTime ? Date.parse(entry.modifiedTime) : 0;
    const parsedTs =
      meta.timestampMs ?? (Number.isFinite(fallbackTs) ? fallbackTs : 0);
    const effectiveDayKey =
      meta.dayKey ??
      (entry.modifiedTime ? entry.modifiedTime.slice(0, 10) : null);

    candidates.push({
      file: {
        id: entry.id,
        name: entry.name,
        modifiedTime: entry.modifiedTime ?? null,
        size: entry.size ? Number(entry.size) : null,
      },
      parsedTs,
      dayKey: effectiveDayKey,
      seriesKey: meta.seriesKey,
    });
  }

  // Sort newest first
  candidates.sort((a, b) => b.parsedTs - a.parsedTs);
  let minDayKey: string | null = null;
  let maxDayKey: string | null = null;
  for (const c of candidates) {
    if (!c.dayKey) continue;
    if (!minDayKey || c.dayKey < minDayKey) minDayKey = c.dayKey;
    if (!maxDayKey || c.dayKey > maxDayKey) maxDayKey = c.dayKey;
  }

  let selected = candidates;
  if (syncPreset === 'date_range') {
    const seenDaySeries = new Set<string>();
    selected = candidates.filter((c) => {
      if (dateFrom && c.dayKey && c.dayKey < dateFrom) return false;
      if (dateTo && c.dayKey && c.dayKey > dateTo) return false;
      if (dailyClosingOnly && c.dayKey) {
        const key = `${c.dayKey}::${c.seriesKey}`;
        if (seenDaySeries.has(key)) return false;
        seenDaySeries.add(key);
      }
      return true;
    });
  } else if (syncPreset === 'latest_3d' && maxDayKey) {
    const cutoffDay = subtractDaysFromDayKey(maxDayKey, 2);
    selected = candidates.filter((c) => !c.dayKey || c.dayKey >= cutoffDay);
  } else if (syncPreset === 'daily_30d' || syncPreset === 'daily_all') {
    const cutoffDay =
      syncPreset === 'daily_30d' && maxDayKey
        ? subtractDaysFromDayKey(maxDayKey, 29)
        : null;
    const seenDaySeries = new Set<string>();
    selected = candidates.filter((c) => {
      if (cutoffDay && c.dayKey && c.dayKey < cutoffDay) return false;
      if (!c.dayKey) return true;
      const key = `${c.dayKey}::${c.seriesKey}`;
      if (seenDaySeries.has(key)) return false;
      seenDaySeries.add(key);
      return true;
    });
  }

  return {
    ok: true,
    folderId,
    totalFound: allEntries.length,
    totalMatchingExtension: candidates.length,
    minDayKey,
    maxDayKey,
    syncPreset,
    files: selected.map((c) => c.file),
    skipped,
  };
}

const FILE_ID_REGEX = /^[a-zA-Z0-9_-]{10,128}$/;

export interface DriveDownloadDescriptor {
  id: string;
  name?: string;
  modifiedTime?: string | null;
  size?: number | null;
}

export async function downloadDriveFilesBatch(
  rawFileIds: unknown,
  rawFilesMeta?: unknown
): Promise<{
  ok: boolean;
  files: DriveSyncFilePayload[];
  errors: Array<{ id?: string; name?: string; message: string }>;
}> {
  const descriptors: DriveDownloadDescriptor[] = [];

  if (Array.isArray(rawFilesMeta) && rawFilesMeta.length > 0) {
    for (const item of rawFilesMeta) {
      if (
        item &&
        typeof item === 'object' &&
        typeof (item as DriveDownloadDescriptor).id === 'string' &&
        FILE_ID_REGEX.test((item as DriveDownloadDescriptor).id.trim())
      ) {
        const d = item as DriveDownloadDescriptor;
        descriptors.push({
          id: d.id.trim(),
          name: typeof d.name === 'string' ? d.name : undefined,
          modifiedTime: d.modifiedTime ?? null,
          size: typeof d.size === 'number' ? d.size : null,
        });
      }
      if (descriptors.length >= 15) break;
    }
  } else if (Array.isArray(rawFileIds) && rawFileIds.length > 0) {
    for (const id of rawFileIds) {
      if (typeof id === 'string' && FILE_ID_REGEX.test(id.trim())) {
        descriptors.push({ id: id.trim() });
      }
      if (descriptors.length >= 15) break;
    }
  } else {
    throw new Error('Se requiere al menos un ID de archivo para descargar.');
  }

  if (descriptors.length === 0) {
    throw new Error('Los IDs de archivo proporcionados tienen formato inválido.');
  }

  const { accessToken } = await getDriveAccessToken();
  const files: DriveSyncFilePayload[] = [];
  const errors: Array<{ id?: string; name?: string; message: string }> = [];

  await Promise.all(
    descriptors.map(async (desc) => {
      try {
        let name = desc.name;
        let modifiedTime = desc.modifiedTime ?? null;
        let size = desc.size ?? null;

        if (!name) {
          const metaUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
            desc.id
          )}?fields=id,name,modifiedTime,size&supportsAllDrives=true`;
          const metaRes = await fetch(metaUrl, {
            headers: { Authorization: `Bearer ${accessToken}` },
          });
          if (!metaRes.ok) {
            errors.push({
              id: desc.id,
              message: `Error HTTP ${metaRes.status} al leer metadatos del archivo.`,
            });
            return;
          }
          const metaText = await metaRes.text();
          if (metaText.trim().startsWith('<')) {
            errors.push({
              id: desc.id,
              message: `Google Drive devolvió HTML en lugar de JSON al leer metadatos (HTTP ${metaRes.status}).`,
            });
            return;
          }
          const meta = JSON.parse(metaText) as DriveFileEntry;
          name = meta.name;
          modifiedTime = meta.modifiedTime ?? null;
          size = meta.size ? Number(meta.size) : null;
        }

        const downloadUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
          desc.id
        )}?alt=media&supportsAllDrives=true`;
        const dlRes = await fetch(downloadUrl, {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!dlRes.ok) {
          errors.push({
            id: desc.id,
            name,
            message: `Error HTTP ${dlRes.status} al descargar el archivo desde Drive.`,
          });
          return;
        }

        const arrayBuffer = await dlRes.arrayBuffer();
        files.push({
          id: desc.id,
          name,
          modifiedTime,
          size: size ?? arrayBuffer.byteLength,
          contentBase64: Buffer.from(arrayBuffer).toString('base64'),
        });
      } catch (err) {
        errors.push({
          id: desc.id,
          name: desc.name,
          message:
            err instanceof Error
              ? err.message
              : 'Error desconocido al descargar el archivo.',
        });
      }
    })
  );

  return { ok: true, files, errors };
}

export async function syncDriveFolderFiles(
  requestedFolderId?: unknown
): Promise<DriveSyncResponse> {
  const listed = await listDriveFolderFiles(requestedFolderId);
  const files: DriveSyncFilePayload[] = [];
  const errors: Array<{ id?: string; name?: string; message: string }> = [];

  for (let i = 0; i < listed.files.length; i += 5) {
    const chunk = listed.files.slice(i, i + 5).map((f) => f.id);
    const batchResult = await downloadDriveFilesBatch(chunk);
    files.push(...batchResult.files);
    errors.push(...batchResult.errors);
  }

  return {
    ok: true,
    folderId: listed.folderId,
    totalFound: listed.totalFound,
    files,
    skipped: listed.skipped,
    errors,
    syncedAt: new Date().toISOString(),
  };
}
