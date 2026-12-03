import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Heart, Music, Play, Plus, Sparkles, Trash2 } from 'lucide-react';
import { Track } from '../types/karaoke';
import { formatTime } from '../utils/lrcParser';

interface LibraryViewProps {
  tracks: Track[];
  onPlayTrack: (track: Track) => void;
  onAddTrackToQueue: (track: Track) => void;
  onToggleFavorite: (track: Track) => void;
  onDeleteTrack: (track: Track) => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  tracks,
  onPlayTrack,
  onAddTrackToQueue,
  onToggleFavorite,
  onDeleteTrack,
}) => {
  const [filter, setFilter] = useState<'all' | 'favorites' | 'ai'>('all');

  const filtered = tracks.filter((t) => {
    if (filter === 'favorites') return t.favorite;
    if (filter === 'ai') return Boolean(t.stems?.instrumentalPath);
    return true;
  });

  return (
    <div className="mx-auto flex h-full w-full max-w-5xl flex-col overflow-hidden px-8 py-7">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-3">
        <div>
          <h2 className="font-serif text-4xl italic tracking-tight text-white">Biblioteca</h2>
          <p className="mt-1 text-xs text-white/50">
            Canciones guardadas y pistas separadas listas para cantar al instante.
          </p>
        </div>

        <div className="flex items-center gap-6">
          {[
            { id: 'all', label: `Todas (${tracks.length})` },
            { id: 'favorites', label: 'Favoritas' },
            { id: 'ai', label: 'Estudio IA' },
          ].map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setFilter(tab.id as typeof filter)}
                className={`relative pb-2 text-xs font-semibold transition ${
                  active ? 'text-white' : 'text-white/45 hover:text-white/80'
                }`}
              >
                {tab.label}
                {active && (
                  <motion.span
                    layoutId="library-filter-underline"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-x-0 -bottom-[13px] h-[2px] bg-white"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center text-center text-white/45">
          <Music className="mb-3 h-9 w-9 opacity-35" />
          <p className="font-serif text-2xl italic text-white/75">No hay canciones aquí todavía</p>
          <p className="mt-1 text-xs text-white/45">
            Busca una canción o abre un archivo local para guardarlo automáticamente.
          </p>
        </div>
      ) : (
        <>
          {/* Editorial Column Header */}
          <div className="grid grid-cols-[24px_1fr_90px_70px_140px] items-center gap-4 border-b border-white/[0.08] px-2 pb-2 text-[10px] font-semibold uppercase tracking-widest text-white/30">
            <span>#</span>
            <span>Título</span>
            <span className="hidden sm:block">Origen</span>
            <span className="hidden text-right sm:block">Duración</span>
            <span className="text-right">Acciones</span>
          </div>

          <div className="flex-1 divide-y divide-white/[0.06] overflow-y-auto pr-1">
            {filtered.map((track, idx) => (
              <div
                key={track.id}
                className="group grid grid-cols-[24px_1fr_auto] items-center gap-4 px-2 py-3 transition hover:bg-white/[0.04] sm:grid-cols-[24px_1fr_90px_70px_140px]"
              >
                <span className="font-mono text-xs tabular-nums text-white/30">
                  {String(idx + 1).padStart(2, '0')}
                </span>

                <div className="flex min-w-0 items-center gap-3">
                  {track.thumbnail ? (
                    <img
                      src={track.thumbnail}
                      alt={track.title}
                      className="h-10 w-10 shrink-0 rounded-md object-cover"
                    />
                  ) : (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-white/[0.06]">
                      <Music className="h-4 w-4 text-white/55" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold text-white">
                        {track.title}
                      </span>
                      {track.stems?.instrumentalPath && (
                        <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                          <Sparkles className="h-2.5 w-2.5" />
                          IA
                        </span>
                      )}
                    </div>
                    <div className="truncate text-xs text-white/45">{track.artist}</div>
                  </div>
                </div>

                <div className="hidden text-xs text-white/45 sm:block">
                  {track.source === 'local'
                    ? 'Local'
                    : track.source === 'spotify'
                      ? 'Spotify'
                      : 'YouTube'}
                </div>

                <div className="hidden text-right font-mono text-xs tabular-nums text-white/40 sm:block">
                  {track.duration > 0 ? formatTime(track.duration) : '--:--'}
                </div>

                <div className="flex items-center justify-end gap-1">
                  <button
                    onClick={() => onToggleFavorite(track)}
                    title="Favorita"
                    className={`p-1.5 transition ${
                      track.favorite ? 'text-white' : 'text-white/35 hover:text-white'
                    }`}
                  >
                    <Heart className={`h-4 w-4 ${track.favorite ? 'fill-current' : ''}`} />
                  </button>
                  <button
                    onClick={() => onAddTrackToQueue(track)}
                    title="Agregar a la cola"
                    className="p-1.5 text-white/45 transition hover:text-white"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => onDeleteTrack(track)}
                    title="Quitar de biblioteca"
                    className="p-1.5 text-white/30 opacity-0 transition hover:text-rose-300 group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => onPlayTrack(track)}
                    className="ml-1 flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-black transition hover:scale-105"
                  >
                    <Play className="h-3 w-3 fill-current" />
                    Cantar
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
