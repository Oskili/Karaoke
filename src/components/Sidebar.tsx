import React from 'react';
import {
  Disc3,
  FolderOpen,
  Library,
  ListMusic,
  Mic2,
  QrCode,
  Search,
  Settings,
} from 'lucide-react';

export type NavTab = 'stage' | 'search' | 'accounts' | 'library';

interface SidebarProps {
  activeTab: NavTab;
  queueCount: number;
  connectedGuests: number;
  spotifyConnected: boolean;
  youtubeConnected: boolean;
  onSelectTab: (tab: NavTab) => void;
  onOpenLocalFile: () => void;
  onToggleQueue: () => void;
  onOpenPartyModal: () => void;
  onOpenSettings: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  queueCount,
  connectedGuests,
  spotifyConnected,
  youtubeConnected,
  onSelectTab,
  onOpenLocalFile,
  onToggleQueue,
  onOpenPartyModal,
  onOpenSettings,
}) => {
  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: React.ReactNode;
    dots?: React.ReactNode;
  }> = [
    { id: 'stage', label: 'Escenario', icon: <Mic2 className="h-4 w-4" /> },
    { id: 'search', label: 'Buscar', icon: <Search className="h-4 w-4" /> },
    {
      id: 'accounts',
      label: 'Mis Cuentas',
      icon: <Disc3 className="h-4 w-4" />,
      dots: (spotifyConnected || youtubeConnected) && (
        <span className="ml-auto flex items-center gap-1">
          {spotifyConnected && <span className="h-2 w-2 rounded-full bg-emerald-400" />}
          {youtubeConnected && <span className="h-2 w-2 rounded-full bg-red-400" />}
        </span>
      ),
    },
    { id: 'library', label: 'Biblioteca', icon: <Library className="h-4 w-4" /> },
  ];

  return (
    <aside className="flex w-56 shrink-0 flex-col justify-between border-r border-white/10 bg-black/30 p-3.5 backdrop-blur-2xl">
      <div>
        {/* Brand Header */}
        <div className="mb-6 flex items-center gap-2.5 px-2 pt-1">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#fa2d6d] to-[#7c3aed] shadow-lg shadow-pink-500/20">
            <Mic2 className="h-4 w-4 text-white" />
          </div>
          <div>
            <div className="text-base font-extrabold tracking-tight text-white">AuraSing</div>
            <div className="text-[10px] font-medium text-white/45">Karaoke Studio</div>
          </div>
        </div>

        {/* Main Navigation */}
        <nav className="space-y-1">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                  active
                    ? 'bg-white/15 text-white shadow-sm'
                    : 'text-white/65 hover:bg-white/8 hover:text-white'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                {item.dots}
              </button>
            );
          })}
        </nav>

        <div className="my-4 h-px bg-white/10" />

        {/* Secondary Actions */}
        <div className="space-y-1">
          <button
            onClick={onOpenLocalFile}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-white/70 transition hover:bg-white/8 hover:text-white"
          >
            <FolderOpen className="h-4 w-4" />
            <span>Subir Archivo</span>
          </button>

          <button
            onClick={onToggleQueue}
            className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-semibold text-white/70 transition hover:bg-white/8 hover:text-white"
          >
            <span className="flex items-center gap-3">
              <ListMusic className="h-4 w-4" />
              Cola Fiesta
            </span>
            {queueCount > 0 && (
              <span className="rounded-full bg-[#fa2d6d] px-2 py-0.5 text-[11px] font-bold text-white">
                {queueCount}
              </span>
            )}
          </button>

          <button
            onClick={onOpenSettings}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-white/70 transition hover:bg-white/8 hover:text-white"
          >
            <Settings className="h-4 w-4" />
            <span>Actualizaciones</span>
          </button>
        </div>
      </div>

      {/* Party QR Card */}
      <button
        onClick={onOpenPartyModal}
        className="group rounded-2xl border border-white/12 bg-gradient-to-br from-[#fa2d6d]/20 to-[#7c3aed]/20 p-3.5 text-left transition hover:border-pink-400/40"
      >
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-xs font-bold text-white">
            <QrCode className="h-4 w-4 text-[#fa2d6d]" />
            Modo Fiesta
          </span>
          {connectedGuests > 0 && (
            <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
          )}
        </div>
        <p className="mt-1 text-[11px] leading-snug text-white/60">
          {connectedGuests > 0
            ? `${connectedGuests} celular(es) conectado(s)`
            : 'Escanea el QR para pedir canciones desde el celular'}
        </p>
      </button>
    </aside>
  );
};
