import React, { useEffect, useState } from 'react';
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

  if (!open || !track) return null;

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md">
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-3xl border border-white/15 bg-[#12121b]/95 p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
          <div>
            <h3 className="text-lg font-extrabold text-white">Letras y Sincronización</h3>
            <p className="text-xs text-white/60">
              {track.title} — {track.artist}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-1.5 text-white/60 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Sync Offset Bar */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3">
          <span className="text-xs font-semibold text-white/80">
            Ajuste fino de sincronización:
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => onOffsetChange(Number((offsetSec - 0.5).toFixed(1)))}
              className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-bold hover:bg-white/20"
            >
              -0.5s
            </button>
            <button
              onClick={() => onOffsetChange(Number((offsetSec - 0.1).toFixed(1)))}
              className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-bold hover:bg-white/20"
            >
              -0.1s
            </button>
            <span className="w-16 text-center font-mono text-sm font-bold text-[#fa2d6d]">
              {offsetSec >= 0 ? `+${offsetSec.toFixed(1)}s` : `${offsetSec.toFixed(1)}s`}
            </span>
            <button
              onClick={() => onOffsetChange(Number((offsetSec + 0.1).toFixed(1)))}
              className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-bold hover:bg-white/20"
            >
              +0.1s
            </button>
            <button
              onClick={() => onOffsetChange(Number((offsetSec + 0.5).toFixed(1)))}
              className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-bold hover:bg-white/20"
            >
              +0.5s
            </button>
            <button
              onClick={() => onOffsetChange(0)}
              className="rounded-lg bg-white/5 px-2.5 py-1 text-xs text-white/60 hover:bg-white/15"
            >
              0s
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="mt-4 flex items-center justify-between gap-2">
          <div className="inline-flex rounded-full bg-white/8 p-1">
            <button
              onClick={() => setTab('search')}
              className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                tab === 'search' ? 'bg-white text-black' : 'text-white/70'
              }`}
            >
              Buscar en LRCLIB
            </button>
            <button
              onClick={() => setTab('edit')}
              className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                tab === 'edit' ? 'bg-white text-black' : 'text-white/70'
              }`}
            >
              Editar / Pegar LRC
            </button>
          </div>

          <button
            onClick={handleLoadLrcFile}
            className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/15"
          >
            <Upload className="h-3.5 w-3.5" />
            Importar .lrc
          </button>
        </div>

        {tab === 'search' ? (
          <div className="mt-4 flex flex-1 flex-col overflow-hidden">
            <form onSubmit={handleManualSearch} className="flex gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar título o artista..."
                className="flex-1 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-sm text-white outline-none"
              />
              <button
                type="submit"
                disabled={searching}
                className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#fa2d6d] to-[#7c3aed] px-4 py-2 text-xs font-bold text-white"
              >
                {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
                Buscar
              </button>
            </form>

            <div className="mt-3 flex-1 space-y-2 overflow-y-auto pr-1">
              {searchResults.length === 0 ? (
                <p className="py-10 text-center text-sm text-white/50">
                  No hay resultados todavía. Prueba otra búsqueda.
                </p>
              ) : (
                searchResults.map((cand) => (
                  <div
                    key={cand.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 p-3 hover:bg-white/10"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-bold text-white">
                          {cand.trackName}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            cand.syncedLyrics
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-amber-500/20 text-amber-300'
                          }`}
                        >
                          {cand.syncedLyrics ? 'Sincronizada' : 'Texto plano'}
                        </span>
                      </div>
                      <div className="text-xs text-white/60">
                        {cand.artistName} {cand.duration > 0 ? `· ${formatTime(cand.duration)}` : ''}
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        onSelectCandidate(cand);
                        onClose();
                      }}
                      className="rounded-xl bg-white px-3.5 py-1.5 text-xs font-bold text-black hover:scale-105"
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
              className="flex-1 resize-none rounded-2xl border border-white/15 bg-black/45 p-4 font-mono text-xs text-white/90 outline-none"
            />
            <div className="mt-3 flex justify-end gap-2">
              <button
                onClick={onClose}
                className="rounded-xl bg-white/10 px-4 py-2 text-xs font-semibold text-white/80 hover:bg-white/15"
              >
                Cancelar
              </button>
              <button
                onClick={() => {
                  onSaveCustomLyrics(draftText, offsetSec);
                  onClose();
                }}
                className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#fa2d6d] to-[#7c3aed] px-5 py-2 text-xs font-bold text-white"
              >
                <FileText className="h-3.5 w-3.5" />
                Guardar letra
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
