import { Menu, RefreshCw, Upload } from 'lucide-react';
import type { NavTab, SnapshotMeta } from '../types/logistics';
import { formatShortDateTime } from '../lib/analytics';

interface TopBarProps {
  activeTab: NavTab;
  snapshots: SnapshotMeta[];
  selectedSnapshotId: string;
  onSelectSnapshot: (id: string) => void;
  onOpenMobileMenu: () => void;
  onTriggerLocalUpload: () => void;
  onSyncDrive: () => void;
  isSyncingDrive: boolean;
}

const TAB_TITLES: Record<NavTab, { title: string; context: string }> = {
  overview: {
    title: 'Resumen y Estadísticas Operativas',
    context: 'Estado consolidado de pedidos, confirmación de bultos y evolución mensual',
  },
  'cycle-analysis': {
    title: 'Análisis de Ciclo, Errores y Oportunidad de Mejora',
    context:
      'Tiempos desde Fecha Ord.Vtas. hasta corrección de error OT, inicio de trabajo y ahorro potencial',
  },
  traceability: {
    title: 'Trazabilidad de Pedidos y Bultos',
    context: 'Seguimiento por Orden de Venta, Entrega, OT, Picking y comparativa de snapshots',
  },
  'high-value': {
    title: 'OTs de Alto Valor no Trabajadas a Tiempo',
    context: 'Detección configurable por importe de referencia, umbral y SLA operativo',
  },
  settings: {
    title: 'Parámetros y Fuente de Datos',
    context: 'Conexión Google Drive, carga manual .xls y reglas de vencimiento',
  },
};

export function TopBar({
  activeTab,
  snapshots,
  selectedSnapshotId,
  onSelectSnapshot,
  onOpenMobileMenu,
  onTriggerLocalUpload,
  onSyncDrive,
  isSyncingDrive,
}: TopBarProps) {
  const info = TAB_TITLES[activeTab];

  return (
    <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-4 border-b border-[#DDE2E7] bg-white px-4 py-3 sm:px-6">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="rounded-md border border-[#DDE2E7] p-2 text-[#1A232C] hover:bg-[#EFEFEF] lg:hidden"
          aria-label="Abrir navegación"
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="min-w-0">
          <h1 className="truncate text-base font-bold text-[#1A232C] sm:text-lg">
            {info.title}
          </h1>
          <p className="truncate text-xs text-[#5A6877]">{info.context}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
        {snapshots.length > 0 && (
          <div className="flex items-center gap-2">
            <label
              htmlFor="snapshot-scope"
              className="hidden text-xs font-medium text-[#5A6877] xl:inline"
            >
              Corte:
            </label>
            <select
              id="snapshot-scope"
              value={selectedSnapshotId}
              onChange={(e) => onSelectSnapshot(e.target.value)}
              className="max-w-[260px] rounded-md border border-[#DDE2E7] bg-white px-2.5 py-2 text-xs font-medium text-[#1A232C] focus:border-[#0099A8] focus:outline-none"
            >
              <option value="ALL_LATEST">
                Consolidado último estado ({snapshots.length} snapshots)
              </option>
              {snapshots.map((snap) => (
                <option key={snap.id} value={snap.id}>
                  {snap.tipo}
                  {snap.centro ? ` (${snap.centro})` : ''} ·{' '}
                  {formatShortDateTime(snap.timestamp_snapshot)}
                </option>
              ))}
            </select>
          </div>
        )}

        <button
          type="button"
          onClick={onTriggerLocalUpload}
          className="inline-flex items-center gap-2 rounded-md border border-[#DDE2E7] bg-white px-3.5 py-2 text-xs font-semibold text-[#1A232C] transition-colors hover:bg-[#EFEFEF] whitespace-nowrap shrink-0"
        >
          <Upload className="h-3.5 w-3.5 text-[#056572]" />
          <span>Cargar .xls</span>
        </button>

        <button
          type="button"
          onClick={onSyncDrive}
          disabled={isSyncingDrive}
          className="inline-flex items-center gap-2 rounded-md bg-[#0099A8] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#056572] disabled:opacity-60 whitespace-nowrap shrink-0"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isSyncingDrive ? 'animate-spin' : ''}`}
          />
          <span>{isSyncingDrive ? 'Sincronizando...' : 'Sincronizar Drive'}</span>
        </button>
      </div>
    </header>
  );
}
