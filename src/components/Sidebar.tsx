import React from 'react';
import { motion } from 'framer-motion';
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
import { EditorialTooltip } from './ui/Tooltip';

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
    { id: 'stage', label: 'Escenario', icon: <Mic2 className="h-[18px] w-[18px]" /> },
    { id: 'search', label: 'Buscar canción', icon: <Search className="h-[18px] w-[18px]" /> },
    {
      id: 'accounts',
      label: 'Mis Cuentas y Playlists',
      icon: <Disc3 className="h-[18px] w-[18px]" />,
      dots: (spotifyConnected || youtubeConnected) && (
        <span className="absolute right-2 top-2 flex items-center gap-0.5">
          {spotifyConnected && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />}
          {youtubeConnected && <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />}
        </span>
      ),
    },
    { id: 'library', label: 'Biblioteca', icon: <Library className="h-[18px] w-[18px]" /> },
  ];

  return (
    <aside className="flex w-16 shrink-0 flex-col items-center justify-between border-r border-white/[0.07] bg-black/35 py-4 backdrop-blur-2xl">
      {/* Top: Brand monogram + Main Nav */}
      <div className="flex w-full flex-col items-center">
        <EditorialTooltip label="AuraSing Estudio" side="right">
          <button
            onClick={() => onSelectTab('stage')}
            aria-label="AuraSing"
            className="mb-6 flex h-9 w-9 items-center justify-center rounded-full border border-white/15 text-white/90 transition hover:border-white/40 hover:text-white"
          >
            <Mic2 className="h-4 w-4" />
          </button>
        </EditorialTooltip>

        <nav className="flex w-full flex-col items-center gap-2">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <EditorialTooltip key={item.id} label={item.label} side="right">
                <button
                  onClick={() => onSelectTab(item.id)}
                  aria-label={item.label}
                  className={`relative flex h-11 w-full items-center justify-center transition-colors ${
                    active ? 'text-white' : 'text-white/40 hover:text-white/85'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="rail-active-bar"
                      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                      className="absolute left-0 top-1/2 h-5 w-[2px] -translate-y-1/2 rounded-r bg-white"
                    />
                  )}
                  {item.icon}
                  {item.dots}
                </button>
              </EditorialTooltip>
            );
          })}
        </nav>
      </div>

      {/* Bottom: Utility actions separated by crisp hairline */}
      <div className="flex w-full flex-col items-center gap-2">
        <div className="mb-1 h-px w-5 bg-white/10" />

        <EditorialTooltip label="Subir archivo MP3 / MP4" side="right">
          <button
            onClick={onOpenLocalFile}
            aria-label="Subir archivo"
            className="flex h-10 w-full items-center justify-center text-white/45 transition hover:text-white"
          >
            <FolderOpen className="h-[18px] w-[18px]" />
          </button>
        </EditorialTooltip>

        <EditorialTooltip label="Cola Fiesta" side="right">
          <button
            onClick={onToggleQueue}
            aria-label="Cola Fiesta"
            className="relative flex h-10 w-full items-center justify-center text-white/45 transition hover:text-white"
          >
            <ListMusic className="h-[18px] w-[18px]" />
            {queueCount > 0 && (
              <span className="absolute right-2.5 top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-white px-1 font-mono text-[10px] font-bold text-black">
                {queueCount}
              </span>
            )}
          </button>
        </EditorialTooltip>

        <EditorialTooltip
          label={
            connectedGuests > 0
              ? `Modo Fiesta (${connectedGuests} conectado${connectedGuests === 1 ? '' : 's'})`
              : 'Modo Fiesta (QR)'
          }
          side="right"
        >
          <button
            onClick={onOpenPartyModal}
            aria-label="Modo Fiesta"
            className="relative flex h-10 w-full items-center justify-center text-white/45 transition hover:text-white"
          >
            <QrCode className="h-[18px] w-[18px]" />
            {connectedGuests > 0 && (
              <span className="absolute right-3 top-2 h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
            )}
          </button>
        </EditorialTooltip>

        <EditorialTooltip label="Actualizaciones y motor" side="right">
          <button
            onClick={onOpenSettings}
            aria-label="Actualizaciones"
            className="flex h-10 w-full items-center justify-center text-white/45 transition hover:text-white"
          >
            <Settings className="h-[18px] w-[18px]" />
          </button>
        </EditorialTooltip>
      </div>
    </aside>
  );
};
