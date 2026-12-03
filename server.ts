import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  downloadDriveFilesBatch,
  getDriveConfigStatus,
  listDriveFolderFiles,
  syncDriveFolderFiles,
} from './api/_driveClient.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function createServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const port = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '2mb' }));

  app.get(/^\/assets\/aistudio\/.*\.json$/i, (_req, res) => {
    res.status(404).json({ ok: false, error: 'Recurso no disponible.' });
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'ocasa-rc60-analytics' });
  });

  app.get('/api/drive/status', (req, res) => {
    const folderId =
      typeof req.query.folderId === 'string' ? req.query.folderId : undefined;
    res.json(getDriveConfigStatus(folderId));
  });

  const handleDriveSync = async (req: express.Request, res: express.Response) => {
    try {
      const action = req.body?.action ?? req.query.action;
      const folderId =
        req.body?.folderId ??
        (typeof req.query.folderId === 'string' ? req.query.folderId : undefined);
      const syncPreset = req.body?.syncPreset ?? req.query.syncPreset;
      const dateFrom = req.body?.dateFrom ?? req.query.dateFrom;
      const dateTo = req.body?.dateTo ?? req.query.dateTo;
      const dailyClosingOnly =
        req.body?.dailyClosingOnly ?? req.query.dailyClosingOnly === 'true';
      const includeSubfolders =
        req.body?.includeSubfolders ?? req.query.includeSubfolders === 'true';

      if (action === 'list') {
        const result = await listDriveFolderFiles({
          folderId,
          syncPreset,
          dateFrom,
          dateTo,
          dailyClosingOnly,
          includeSubfolders,
        });
        res.json(result);
        return;
      }

      if (action === 'download') {
        const result = await downloadDriveFilesBatch(
          req.body?.fileIds,
          req.body?.filesMeta
        );
        res.json(result);
        return;
      }

      const result = await syncDriveFolderFiles(folderId);
      res.json(result);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'No se pudo sincronizar la carpeta de Google Drive.';
      const isClientError =
        message.includes('Service Account') ||
        message.includes('inválido') ||
        message.includes('no tiene acceso');
      res.status(isClientError ? 400 : 500).json({ ok: false, error: message });
    }
  };

  app.get('/api/drive/sync', handleDriveSync);
  app.post('/api/drive/sync', handleDriveSync);

  app.use('/api', (_req, res) => {
    res.status(404).json({ ok: false, error: 'Ruta API no encontrada.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`OCASA Control Operativo RC60 escuchando en http://localhost:${port}`);
  });
}

createServer().catch((err) => {
  console.error('Error al iniciar el servidor:', err);
  process.exit(1);
});
