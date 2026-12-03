import {
  Activity,
  AlertTriangle,
  BarChart3,
  Clock,
  FolderSync,
  GitBranch,
  X,
} from 'lucide-react';
import type { NavTab } from '../types/logistics';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  highValueAlertCount: number;
  snapshotCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  subtitle: string;
  icon: typeof BarChart3;
}> = [
  {
    id: 'overview',
    label: 'Resumen y Estadísticas',
    subtitle: 'KPIs y fluctuación mensual',
    icon: BarChart3,
  },
  {
    id: 'cycle-analysis',
    label: 'Ciclo y Mejora',
    subtitle: 'Fecha Ord.Vtas., errores y ahorros',
    icon: Clock,
  },
  {
    id: 'traceability',
    label: 'Trazabilidad y Pedidos',
    subtitle: 'Etapas, bultos e historial',
    icon: GitBranch,
  },
  {
    id: 'high-value',
    label: 'OTs de Alto Valor',
    subtitle: 'Demoras y umbral valorizado',
    icon: AlertTriangle,
  },
  {
    id: 'settings',
    label: 'Parámetros y Datos',
    subtitle: 'Google Drive, .xls y SLA',
    icon: FolderSync,
  },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  highValueAlertCount,
  snapshotCount,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-[#DDE2E7] bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-[#DDE2E7] px-5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#0099A8] text-white">
              <Activity className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-bold tracking-tight text-[#1A232C]">
                OCASA Control RC60
              </div>
              <div className="truncate text-xs text-[#5A6877]">
                Logística General
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded p-1.5 text-[#5A6877] hover:bg-[#EFEFEF] lg:hidden"
            aria-label="Cerrar menú"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label="Navegación operativa">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  onCloseMobile();
                }}
                className={`flex w-full items-start gap-3 rounded-md px-3 py-2.5 text-left transition-colors ${
                  isActive
                    ? 'bg-[#0099A8] text-white'
                    : 'text-[#1A232C] hover:bg-[#EFEFEF]'
                }`}
              >
                <Icon
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    isActive ? 'text-white' : 'text-[#056572]'
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold">
                      {item.label}
                    </span>
                    {item.id === 'high-value' && highValueAlertCount > 0 && (
                      <span
                        className={`font-mono-tabular text-xs font-semibold ${
                          isActive ? 'text-white' : 'text-[#B45309]'
                        }`}
                      >
                        {highValueAlertCount}
                      </span>
                    )}
                  </div>
                  <div
                    className={`truncate text-xs ${
                      isActive ? 'text-white/85' : 'text-[#5A6877]'
                    }`}
                  >
                    {item.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[#DDE2E7] p-4 text-xs text-[#5A6877]">
          <div className="flex items-center justify-between">
            <span>Snapshots en sesión</span>
            <span className="font-mono-tabular font-semibold text-[#1A232C]">
              {snapshotCount}
            </span>
          </div>
          <div className="mt-1 text-[11px] leading-relaxed text-[#5A6877]">
            Confirmación estricta: 100% de posiciones con Nro. Bulto y Ciclo
            control Finalizado.
          </div>
        </div>
      </aside>
    </>
  );
}
