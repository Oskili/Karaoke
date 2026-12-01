import React, { useState } from 'react';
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
    <div className="mx-auto flex h-full max-w-5xl flex-col overflow-hidden px-6 py-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-white">Tu Biblioteca</h2>
          <p className="mt-1 text-sm text-white/60">
            Canciones guardadas y pistas separadas listas para cantar al instante sin esperar.
          </p>
        </div>

        <div className="inline-flex rounded-full border border-white/12 bg-black/35 p-1 backdrop-blur-xl">
          {[
            { id: 'all', label: `Todas (${tracks.length})` },
            { id: 'favorites', label: 'Favoritas' },
            { id: 'ai', label: 'Estudio IA' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id as typeof filter)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                filter === tab.id ? 'bg-white text-black' : 'text-white/65 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center text-center text-white/50">
          <Music className="mb-3 h-10 w-10 opacity-40" />
          <p className="text-base font-semibold text-white/75">No hay canciones aquí todavía</p>
          <p className="mt-1 text-xs">
            Busca una canción o abre un archivo local para guardarlo automáticamente.
          </p>
        </div>
      ) : (
        <div className="flex-1 space-y-2.5 overflow-y-auto pr-1">
          {filtered.map((track) => (
            <div
              key={track.id}
              className="flex items-center gap-3.5 rounded-2xl border border-white/10 bg-white/[0.06] p-3 backdrop-blur-xl transition hover:bg-white/[0.11]"
            >
              {track.thumbnail ? (
                <img
                  src={track.thumbnail}
                  alt={track.title}
                  className="h-12 w-12 rounded-xl object-cover shrink-0"
                />
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/10 shrink-0">
                  <Music className="h-5 w-5 text-white/65" />
                </div>
              )}

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-bold text-white">{track.title}</span>
                  {track.stems?.instrumentalPath && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                      <Sparkles className="h-2.5 w-2.5" />
                      IA
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex items-center gap-2 text-xs text-white/55">
                  <span className="truncate">{track.artist}</span>
                  {track.duration > 0 && <span>· {formatTime(track.duration)}</span>}
                  <span>
                    ·{' '}
                    {track.source === 'local'
                      ? 'Local'
                      : track.source === 'spotify'
                        ? 'Spotify'
                        : 'YouTube'}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => onToggleFavorite(track)}
                  title="Favorita"
                  className={`rounded-xl p-2 transition ${
                    track.favorite ? 'text-[#fa2d6d]' : 'text-white/50 hover:text-white'
                  }`}
                >
                  <Heart className={`h-4 w-4 ${track.favorite ? 'fill-current' : ''}`} />
                </button>
                <button
                  onClick={() => onAddTrackToQueue(track)}
                  title="Agregar a la cola"
                  className="rounded-xl bg-white/10 p-2 text-white/80 hover:bg-white/20"
                >
                  <Plus className="h-4 w-4" />
                </button>
                <button
                  onClick={() => onDeleteTrack(track)}
                  title="Quitar de biblioteca"
                  className="rounded-xl p-2 text-white/40 hover:bg-red-500/15 hover:text-red-300"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                <button
                  onClick={() => onPlayTrack(track)}
                  className="flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-black hover:scale-105"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Cantar
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
