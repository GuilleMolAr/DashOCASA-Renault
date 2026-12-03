import { Database, FileSpreadsheet, RefreshCw, Upload } from 'lucide-react';

interface EmptyDataBannerProps {
  onLoadSample: () => void;
  onTriggerUpload: () => void;
  onSyncDrive: () => void;
  isSyncingDrive: boolean;
  driveConfigured: boolean | null;
  driveFolderId: string;
  driveDateFrom: string;
  onChangeDriveDateFrom: (val: string) => void;
  driveDateTo: string;
  onChangeDriveDateTo: (val: string) => void;
}

export function EmptyDataBanner({
  onLoadSample,
  onTriggerUpload,
  onSyncDrive,
  isSyncingDrive,
  driveConfigured,
  driveFolderId,
  driveDateFrom,
  onChangeDriveDateFrom,
  driveDateTo,
  onChangeDriveDateTo,
}: EmptyDataBannerProps) {
  return (
    <div className="mx-auto max-w-4xl rounded-md border border-[#DDE2E7] bg-white p-6 sm:p-8">
      <div className="flex flex-col gap-6">
        <div>
          <div className="text-xs font-semibold text-[#056572]">
            OCASA Logística General · Analítica de Reportes SAP RC60
          </div>
          <h2 className="mt-1 text-xl font-bold text-[#1A232C] sm:text-2xl">
            Cargá tus reportes RC60 o conectá Google Drive para iniciar el análisis
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#5A6877]">
            La plataforma lee archivos con patrón{' '}
            <span className="font-mono-tabular text-[#1A232C]">
              RC60_&lt;TIPO&gt;[_&lt;CENTRO&gt;]_&lt;dd-mm-yyyy&gt;_&lt;hhmmss&gt;.xls
            </span>{' '}
            (omitiendo automáticamente cualquier archivo que contenga{' '}
            <span className="font-semibold text-[#1A232C]">RESUMEN</span>) y
            consolida cada snapshot para auditar confirmaciones de bulto,
            fluctuación mensual y OTs de alto valor.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="flex flex-col justify-between rounded-md border border-[#DDE2E7] bg-[#F8FAFB] p-4">
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-[#1A232C]">
                <RefreshCw className="h-4 w-4 text-[#0099A8]" />
                <span>Carpeta Google Drive</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#5A6877]">
                Carpeta configurada:{' '}
                <span className="font-mono-tabular text-[#1A232C]">
                  {driveFolderId}
                </span>
                .{' '}
                {driveConfigured
                  ? 'Credenciales de Service Account detectadas en el servidor.'
                  : 'Pendiente de credenciales Service Account en variables de entorno.'}
              </p>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <label className="block text-[11px] font-medium text-[#5A6877]">
                  <span>Desde</span>
                  <input
                    type="date"
                    value={driveDateFrom}
                    onChange={(e) => onChangeDriveDateFrom(e.target.value)}
                    className="font-mono-tabular mt-0.5 w-full rounded border border-[#DDE2E7] bg-white px-2 py-1 text-[11px] text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
                  />
                </label>
                <label className="block text-[11px] font-medium text-[#5A6877]">
                  <span>Hasta</span>
                  <input
                    type="date"
                    value={driveDateTo}
                    onChange={(e) => onChangeDriveDateTo(e.target.value)}
                    className="font-mono-tabular mt-0.5 w-full rounded border border-[#DDE2E7] bg-white px-2 py-1 text-[11px] text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
                  />
                </label>
              </div>
            </div>
            <button
              type="button"
              onClick={onSyncDrive}
              disabled={isSyncingDrive}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#0099A8] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#056572] disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isSyncingDrive ? 'animate-spin' : ''}`}
              />
              <span>
                {driveDateFrom || driveDateTo
                  ? 'Sincronizar rango en Drive'
                  : 'Sincronizar Drive'}
              </span>
            </button>
          </div>

          <div className="flex flex-col justify-between rounded-md border border-[#DDE2E7] bg-[#F8FAFB] p-4">
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-[#1A232C]">
                <Upload className="h-4 w-4 text-[#056572]" />
                <span>Archivos .xls locales</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#5A6877]">
                Seleccioná uno o múltiples snapshots exportados desde SAP en tu
                equipo para evaluarlos al instante sin subir credenciales.
              </p>
            </div>
            <button
              type="button"
              onClick={onTriggerUpload}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-md border border-[#0099A8] bg-white px-3.5 py-2 text-xs font-semibold text-[#056572] transition-colors hover:bg-[#0099A8]/5"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Seleccionar archivos .xls</span>
            </button>
          </div>

          <div className="flex flex-col justify-between rounded-md border border-[#DDE2E7] bg-[#F8FAFB] p-4">
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-[#1A232C]">
                <FileSpreadsheet className="h-4 w-4 text-[#8FBF4C]" />
                <span>Set de prueba RC60</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#5A6877]">
                Genera 4 archivos .xls reales en memoria (LOCAL, GARANTIA y
                EXPORTACION) con las 41 columnas SAP para explorar la app.
              </p>
            </div>
            <button
              type="button"
              onClick={onLoadSample}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-md border border-[#DDE2E7] bg-white px-3.5 py-2 text-xs font-semibold text-[#1A232C] transition-colors hover:bg-[#EFEFEF]"
            >
              <Database className="h-3.5 w-3.5 text-[#056572]" />
              <span>Cargar lote de ejemplo</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
