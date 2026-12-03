import React, { useState } from 'react';
import { motion } from 'framer-motion';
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
    <div className="mx-auto flex h-full w-full max-w-5xl flex-col overflow-hidden px-8 py-7">
      <div className="mb-6">
        <h2 className="font-serif text-4xl italic tracking-tight text-white">Buscar</h2>
        <p className="mt-1 text-xs text-white/50">
          Busca cualquier canción, artista o pega un enlace directo de YouTube.
        </p>
      </div>

      {/* Borderless Underline Search Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          executeSearch(query);
        }}
        className="flex items-center gap-3 border-b border-white/15 py-3 transition-colors focus-within:border-white"
      >
        <Search className="h-5 w-5 shrink-0 text-white/40" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Luis Miguel La Incondicional, Bohemian Rhapsody, o URL..."
          className="min-w-0 flex-1 bg-transparent text-base text-white placeholder-white/35 outline-none sm:text-lg"
        />
        <button
          type="submit"
          disabled={loading}
          className="flex shrink-0 items-center gap-2 rounded-full bg-white px-5 py-2 text-xs font-bold text-black transition hover:scale-[1.02] disabled:opacity-50"
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Buscar'}
        </button>
      </form>

      {/* Underline Mode Tabs */}
      <div className="mt-4 flex items-center gap-6 border-b border-white/[0.07]">
        {[
          { id: 'original' as const, label: 'Canción Original (voz guía + IA)', icon: null },
          {
            id: 'karaoke' as const,
            label: 'Versión Karaoke / Instrumental',
            icon: <Sparkles className="h-3 w-3" />,
          },
        ].map((item) => {
          const active = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setMode(item.id);
                if (query.trim()) executeSearch(query, item.id);
              }}
              className={`relative flex items-center gap-1.5 pb-2.5 text-xs font-semibold transition ${
                active ? 'text-white' : 'text-white/45 hover:text-white/80'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
              {active && (
                <motion.span
                  layoutId="search-mode-underline"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="absolute inset-x-0 bottom-0 h-[2px] bg-white"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Minimal Genre Shortcuts */}
      {results.length === 0 && !loading && (
        <div className="mt-8">
          <div className="mb-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-white/35">
            Sugerencias
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2.5">
            {GENRE_SHORTCUTS.map((chip) => (
              <button
                key={chip}
                onClick={() => {
                  setQuery(chip);
                  executeSearch(chip);
                }}
                className="border-b border-transparent pb-0.5 text-sm text-white/55 transition hover:border-white/50 hover:text-white"
              >
                {chip}
              </button>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="mt-5 border-l-2 border-rose-400 pl-3 text-sm text-rose-200">{error}</div>
      )}

      {/* Open Full-Width Vertical Results List */}
      <div className="mt-4 flex-1 overflow-y-auto pr-1">
        {loading ? (
          <div className="divide-y divide-white/[0.06]">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="flex items-center gap-4 py-3.5">
                <div className="h-3 w-5 animate-pulse bg-white/10" />
                <div className="h-11 w-16 animate-pulse rounded-md bg-white/10" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-1/3 animate-pulse bg-white/10" />
                  <div className="h-2.5 w-1/4 animate-pulse bg-white/[0.06]" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {results.map((item, idx) => (
              <div
                key={item.id}
                className="group flex items-center gap-4 px-2 py-3 transition hover:bg-white/[0.04]"
              >
                <span className="w-6 shrink-0 font-mono text-xs tabular-nums text-white/30">
                  {String(idx + 1).padStart(2, '0')}
                </span>

                <img
                  src={item.thumbnail}
                  alt={item.title}
                  className="h-11 w-16 shrink-0 rounded-md bg-white/[0.05] object-cover"
                />

                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-white">{item.title}</div>
                  <div className="mt-0.5 flex items-center gap-2 truncate text-xs text-white/45">
                    <span className="truncate">{item.artist}</span>
                    {item.channel && item.channel !== item.artist && (
                      <>
                        <span className="text-white/25">·</span>
                        <span className="truncate">{item.channel}</span>
                      </>
                    )}
                  </div>
                </div>

                {item.duration > 0 && (
                  <span className="hidden shrink-0 font-mono text-xs tabular-nums text-white/40 sm:inline">
                    {formatTime(item.duration)}
                  </span>
                )}

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    onClick={() => onAddToQueue(item)}
                    title="Agregar a la cola"
                    className="p-2 text-white/45 transition hover:text-white"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => onPlayResult(item)}
                    className="flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-xs font-bold text-black transition hover:scale-105"
                  >
                    <Play className="h-3 w-3 fill-current" />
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
