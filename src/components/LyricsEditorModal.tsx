import React, { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { FileText, Loader2, Search, Upload, X } from 'lucide-react';
import { LyricsCandidate, Track } from '../types/karaoke';
import { formatTime } from '../utils/lrcParser';

interface LyricsEditorModalProps {
  open: boolean;
  track: Track | null;
  candidates: LyricsCandidate[];
  offsetSec: number;
  rawLyricsText: string;
  onClose: () => void;
  onSelectCandidate: (cand: LyricsCandidate) => void;
  onSaveCustomLyrics: (text: string, offsetSec: number) => void;
  onOffsetChange: (offsetSec: number) => void;
}

export const LyricsEditorModal: React.FC<LyricsEditorModalProps> = ({
  open,
  track,
  candidates,
  offsetSec,
  rawLyricsText,
  onClose,
  onSelectCandidate,
  onSaveCustomLyrics,
  onOffsetChange,
}) => {
  const [tab, setTab] = useState<'search' | 'edit'>('search');
  const [searchQuery, setSearchQuery] = useState(() =>
    track ? `${track.title} ${track.artist}` : ''
  );
  const [searchResults, setSearchResults] = useState<LyricsCandidate[]>(candidates);
  const [searching, setSearching] = useState(false);
  const [draftText, setDraftText] = useState(rawLyricsText);

  useEffect(() => {
    if (open) {
      setSearchQuery(track ? `${track.title} ${track.artist}` : '');
      setSearchResults(candidates);
      setDraftText(rawLyricsText);
    }
  }, [open, track, candidates, rawLyricsText]);

  if (!track) return null;

  const handleManualSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearching(true);
    try {
      const list = await window.aurasing.searchLyricsManual(searchQuery);
      setSearchResults(list);
    } finally {
      setSearching(false);
    }
  };

  const handleLoadLrcFile = async () => {
    const content = await window.aurasing.openLrcDialog();
    if (content) {
      setDraftText(content);
      setTab('edit');
    }
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 flex max-h-[85vh] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 flex-col rounded-2xl border border-white/[0.1] bg-[#0a0a0c]/95 p-6 text-white shadow-2xl backdrop-blur-2xl focus:outline-none">
          <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-3.5">
            <div className="min-w-0">
              <Dialog.Title className="font-serif text-3xl italic tracking-tight text-white">
                Letras y Sincronización
              </Dialog.Title>
              <Dialog.Description className="truncate text-xs text-white/50">
                {track.title} — {track.artist}
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button
                aria-label="Cerrar"
                className="p-1.5 text-white/45 transition hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </Dialog.Close>
          </div>

          {/* Hairline-separated Sync Offset Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] py-3">
            <span className="text-xs font-medium text-white/65">Ajuste de sincronización</span>
            <div className="flex items-center gap-3 font-mono text-xs">
              <button
                onClick={() => onOffsetChange(Number((offsetSec - 0.5).toFixed(1)))}
                className="text-white/60 transition hover:text-white"
              >
                -0.5s
              </button>
              <button
                onClick={() => onOffsetChange(Number((offsetSec - 0.1).toFixed(1)))}
                className="text-white/60 transition hover:text-white"
              >
                -0.1s
              </button>
              <span className="w-14 text-center font-bold text-white">
                {offsetSec >= 0 ? `+${offsetSec.toFixed(1)}s` : `${offsetSec.toFixed(1)}s`}
              </span>
              <button
                onClick={() => onOffsetChange(Number((offsetSec + 0.1).toFixed(1)))}
                className="text-white/60 transition hover:text-white"
              >
                +0.1s
              </button>
              <button
                onClick={() => onOffsetChange(Number((offsetSec + 0.5).toFixed(1)))}
                className="text-white/60 transition hover:text-white"
              >
                +0.5s
              </button>
              <button
                onClick={() => onOffsetChange(0)}
                className="border-l border-white/15 pl-3 text-[11px] text-white/45 transition hover:text-white"
              >
                Reset
              </button>
            </div>
          </div>

          {/* Underline Tabs + Import .lrc */}
          <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] pt-3">
            <div className="flex items-center gap-5">
              <button
                onClick={() => setTab('search')}
                className={`border-b-2 pb-2.5 text-xs font-semibold transition ${
                  tab === 'search'
                    ? 'border-white text-white'
                    : 'border-transparent text-white/45 hover:text-white'
                }`}
              >
                Buscar en LRCLIB
              </button>
              <button
                onClick={() => setTab('edit')}
                className={`border-b-2 pb-2.5 text-xs font-semibold transition ${
                  tab === 'edit'
                    ? 'border-white text-white'
                    : 'border-transparent text-white/45 hover:text-white'
                }`}
              >
                Editar / Pegar LRC
              </button>
            </div>

            <button
              onClick={handleLoadLrcFile}
              className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-white/70 transition hover:text-white"
            >
              <Upload className="h-3.5 w-3.5" />
              Importar .lrc
            </button>
          </div>

          {tab === 'search' ? (
            <div className="mt-4 flex flex-1 flex-col overflow-hidden">
              <form
                onSubmit={handleManualSearch}
                className="flex items-center gap-3 border-b border-white/15 pb-2 focus-within:border-white"
              >
                <Search className="h-4 w-4 text-white/40" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar título o artista..."
                  className="flex-1 bg-transparent text-sm text-white placeholder-white/35 outline-none"
                />
                <button
                  type="submit"
                  disabled={searching}
                  className="flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-xs font-bold text-black transition hover:scale-105 disabled:opacity-50"
                >
                  {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Buscar'}
                </button>
              </form>

              <div className="mt-2 flex-1 divide-y divide-white/[0.07] overflow-y-auto pr-1">
                {searchResults.length === 0 ? (
                  <p className="py-12 text-center text-xs text-white/45">
                    No hay resultados todavía. Prueba otra búsqueda.
                  </p>
                ) : (
                  searchResults.map((cand) => (
                    <div
                      key={cand.id}
                      className="flex items-center justify-between gap-3 px-1 py-3 transition hover:bg-white/[0.04]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold text-white">
                            {cand.trackName}
                          </span>
                          <span
                            className={`text-[10px] font-semibold uppercase tracking-wider ${
                              cand.syncedLyrics ? 'text-emerald-400' : 'text-amber-300'
                            }`}
                          >
                            {cand.syncedLyrics ? 'Sincronizada' : 'Plana'}
                          </span>
                        </div>
                        <div className="text-xs text-white/45">
                          {cand.artistName}{' '}
                          {cand.duration > 0 ? `· ${formatTime(cand.duration)}` : ''}
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          onSelectCandidate(cand);
                          onClose();
                        }}
                        className="shrink-0 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-black transition hover:scale-105"
                      >
                        Usar letra
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
            <div className="mt-4 flex flex-1 flex-col overflow-hidden">
              <textarea
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                placeholder="[00:12.50] Pega aquí una letra en formato LRC o texto normal..."
                className="flex-1 resize-none border-b border-white/[0.1] bg-transparent p-2 font-mono text-xs leading-relaxed text-white/90 placeholder-white/30 outline-none"
              />
              <div className="mt-4 flex justify-end gap-4">
                <button
                  onClick={onClose}
                  className="px-3 py-1.5 text-xs font-semibold text-white/60 transition hover:text-white"
                >
                  Cancelar
                </button>
                <button
                  onClick={() => {
                    onSaveCustomLyrics(draftText, offsetSec);
                    onClose();
                  }}
                  className="flex items-center gap-1.5 rounded-full bg-white px-5 py-2 text-xs font-bold text-black transition hover:scale-105"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Guardar letra
                </button>
              </div>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
