import {
  downloadDriveFilesBatch,
  listDriveFolderFiles,
  syncDriveFolderFiles,
} from '../_driveClient.js';

interface ApiRequest {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  body?:
    | {
        action?: unknown;
        folderId?: unknown;
        fileIds?: unknown;
        filesMeta?: unknown;
        syncPreset?: unknown;
        dateFrom?: unknown;
        dateTo?: unknown;
        dailyClosingOnly?: unknown;
        includeSubfolders?: unknown;
      }
    | string;
}

interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (payload: unknown) => void;
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method && req.method !== 'GET' && req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Método no permitido' });
    return;
  }

  try {
    let parsedBody: {
      action?: unknown;
      folderId?: unknown;
      fileIds?: unknown;
      filesMeta?: unknown;
      syncPreset?: unknown;
      dateFrom?: unknown;
      dateTo?: unknown;
      dailyClosingOnly?: unknown;
      includeSubfolders?: unknown;
    } = {};
    if (typeof req.body === 'string' && req.body.trim().length > 0) {
      try {
        parsedBody = JSON.parse(req.body) as typeof parsedBody;
      } catch {
        parsedBody = {};
      }
    } else if (req.body && typeof req.body === 'object') {
      parsedBody = req.body;
    }

    const queryFolderId = Array.isArray(req.query?.folderId)
      ? req.query?.folderId[0]
      : req.query?.folderId;
    const queryAction = Array.isArray(req.query?.action)
      ? req.query?.action[0]
      : req.query?.action;
    const queryPreset = Array.isArray(req.query?.syncPreset)
      ? req.query?.syncPreset[0]
      : req.query?.syncPreset;

    const action = parsedBody.action ?? queryAction;
    const folderId = parsedBody.folderId ?? queryFolderId;
    const syncPreset = parsedBody.syncPreset ?? queryPreset;

    if (action === 'list') {
      const result = await listDriveFolderFiles({
        folderId,
        syncPreset,
        dateFrom: parsedBody.dateFrom,
        dateTo: parsedBody.dateTo,
        dailyClosingOnly: parsedBody.dailyClosingOnly,
        includeSubfolders: parsedBody.includeSubfolders,
      });
      res.status(200).json(result);
      return;
    }

    if (action === 'download') {
      const result = await downloadDriveFilesBatch(
        parsedBody.fileIds,
        parsedBody.filesMeta
      );
      res.status(200).json(result);
      return;
    }

    const result = await syncDriveFolderFiles(folderId);
    res.status(200).json(result);
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'No se pudo sincronizar la carpeta de Google Drive.';
    const isClientError =
      message.includes('Service Account') ||
      message.includes('inválido') ||
      message.includes('no tiene acceso');
    res.status(isClientError ? 400 : 500).json({
      ok: false,
      error: message,
    });
  }
}
