import React, { useState } from 'react';
import { Loader2, Play, Plus, Search, Sparkles } from 'lucide-react';
import { SearchResult } from '../types/karaoke';
import { formatTime } from '../utils/lrcParser';

interface SearchViewProps {
  onPlayResult: (item: SearchResult) => void;
  onAddToQueue: (item: SearchResult) => void;
}

const GENRE_SHORTCUTS = [
  'Pop Latino éxitos',
  'Rock en Español clásicos',
  'Baladas románticas',
  'Reggaetón karaoke',
  'Clásicos 80s y 90s',
  'Pop en Inglés hits',
];

export const SearchView: React.FC<SearchViewProps> = ({ onPlayResult, onAddToQueue }) => {
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<'original' | 'karaoke'>('original');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<SearchResult[]>([]);

  const executeSearch = async (text: string, targetMode = mode) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setLoading(true);
    setError(null);
    try {
      const list = await window.aurasing.searchYouTube(trimmed, targetMode);
      setResults(list);
      if (list.length === 0) {
        setError('No se encontraron canciones para esa búsqueda.');
      }
    } catch (err) {
      setError((err as Error).message || 'Error al buscar canciones');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto flex h-full max-w-5xl flex-col overflow-hidden px-6 py-6">
      <div className="mb-5">
        <h2 className="text-2xl font-extrabold tracking-tight text-white">Buscar Canción</h2>
        <p className="mt-1 text-sm text-white/60">
          Busca cualquier canción, artista o pega un enlace directo de YouTube.
        </p>
      </div>

      {/* Search Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          executeSearch(query);
        }}
        className="flex flex-col gap-3 sm:flex-row sm:items-center"
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-white/45" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ej. Luis Miguel La Incondicional, Bohemian Rhapsody, o URL..."
            className="w-full rounded-2xl border border-white/15 bg-white/10 py-3.5 pl-12 pr-4 text-sm text-white placeholder-white/40 backdrop-blur-xl outline-none transition focus:border-[#fa2d6d]/60 focus:bg-white/12"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#fa2d6d] to-[#7c3aed] px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-pink-500/20 transition hover:scale-[1.02] disabled:opacity-60"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
          Buscar
        </button>
      </form>

      {/* Mode Selector Pills */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-full border border-white/12 bg-black/35 p-1 backdrop-blur-xl">
          <button
            type="button"
            onClick={() => {
              setMode('original');
              if (query.trim()) executeSearch(query, 'original');
            }}
            className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
              mode === 'original' ? 'bg-white text-black' : 'text-white/65 hover:text-white'
            }`}
          >
            Canción Original (con voz guía + IA)
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('karaoke');
              if (query.trim()) executeSearch(query, 'karaoke');
            }}
            className={`flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold transition ${
              mode === 'karaoke'
                ? 'bg-gradient-to-r from-[#fa2d6d] to-[#7c3aed] text-white'
                : 'text-white/65 hover:text-white'
            }`}
          >
            <Sparkles className="h-3 w-3" />
            Versión Karaoke / Instrumental
          </button>
        </div>
      </div>

      {/* Quick Genre Chips */}
      {results.length === 0 && !loading && (
        <div className="mt-6">
          <div className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-white/45">
            Sugerencias rápidas
          </div>
          <div className="flex flex-wrap gap-2">
            {GENRE_SHORTCUTS.map((chip) => (
              <button
                key={chip}
                onClick={() => {
                  setQuery(chip);
                  executeSearch(chip);
                }}
                className="rounded-full border border-white/12 bg-white/8 px-3.5 py-1.5 text-xs font-medium text-white/80 transition hover:bg-white/15 hover:text-white"
              >
                {chip}
              </button>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="mt-5 rounded-2xl border border-red-400/25 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      )}

      {/* Results List */}
      <div className="mt-5 flex-1 overflow-y-auto pr-1">
        {loading ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {[...Array(6)].map((_, i) => (
              <div
                key={i}
                className="h-20 animate-pulse rounded-2xl border border-white/10 bg-white/5"
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {results.map((item) => (
              <div
                key={item.id}
                className="group flex items-center gap-3.5 rounded-2xl border border-white/10 bg-white/[0.06] p-3 backdrop-blur-xl transition hover:border-white/25 hover:bg-white/[0.11]"
              >
                <div className="relative h-16 w-24 shrink-0 overflow-hidden rounded-xl bg-black/40">
                  <img
                    src={item.thumbnail}
                    alt={item.title}
                    className="h-full w-full object-cover"
                  />
                  {item.duration > 0 && (
                    <span className="absolute bottom-1 right-1 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                      {formatTime(item.duration)}
                    </span>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold text-white">{item.title}</div>
                  <div className="truncate text-xs text-white/60">{item.artist}</div>
                  <div className="mt-1 truncate text-[11px] text-white/40">{item.channel}</div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    onClick={() => onAddToQueue(item)}
                    title="Agregar a la cola"
                    className="rounded-xl border border-white/15 bg-white/10 p-2 text-white/85 transition hover:bg-white/20"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => onPlayResult(item)}
                    className="flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-black transition hover:scale-105"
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
    </div>
  );
};
