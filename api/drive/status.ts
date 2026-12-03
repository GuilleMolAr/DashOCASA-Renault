import { getDriveConfigStatus } from '../_driveClient.js';

interface ApiRequest {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
}

interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (payload: unknown) => void;
}

export default function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ ok: false, error: 'Método no permitido' });
    return;
  }

  const rawFolderId = Array.isArray(req.query?.folderId)
    ? req.query?.folderId[0]
    : req.query?.folderId;

  const status = getDriveConfigStatus(rawFolderId);
  res.status(200).json(status);
}
