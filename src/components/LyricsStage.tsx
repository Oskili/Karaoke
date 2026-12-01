import React, { useEffect, useRef } from 'react';
import { FileAudio, Mic2, Music2, QrCode, Search, SlidersHorizontal } from 'lucide-react';
import { LyricLine, Track } from '../types/karaoke';

interface LyricsStageProps {
  track: Track | null;
  lines: LyricLine[];
  isSynced: boolean;
  activeIndex: number;
  effectiveTime: number;
  offsetSec: number;
  fontScale: number;
  loadingStatus: string | null;
  onSeek: (timeSec: number) => void;
  onAdjustOffset: (delta: number) => void;
  onAdjustFontScale: (delta: number) => void;
  onOpenLyricsModal: () => void;
  onOpenSearch: () => void;
  onOpenLocalFile: () => void;
  onOpenPartyModal: () => void;
}

export const LyricsStage: React.FC<LyricsStageProps> = ({
  track,
  lines,
  isSynced,
  activeIndex,
  effectiveTime,
  offsetSec,
  fontScale,
  loadingStatus,
  onSeek,
  onAdjustOffset,
  onAdjustFontScale,
  onOpenLyricsModal,
  onOpenSearch,
  onOpenLocalFile,
  onOpenPartyModal,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const lineRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (activeIndex < 0) return;
    const el = lineRefs.current[activeIndex];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeIndex]);

  // Welcome state when no song is loaded
  if (!track && !loadingStatus) {
    return (
      <div className="flex h-full flex-col items-center justify-center px-8 text-center">
        <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-[#fa2d6d] via-[#9333ea] to-[#3b82f6] shadow-2xl shadow-pink-500/30">
          <Mic2 className="h-10 w-10 text-white" />
        </div>
        <h1 className="bg-gradient-to-b from-white to-white/75 bg-clip-text text-5xl font-extrabold tracking-tight text-transparent">
          AuraSing
        </h1>
        <p className="mt-3 max-w-lg text-base text-white/70">
          Canta cualquier canción al instante. Busca en YouTube, arrastra un archivo MP3/MP4 o invita a tus amigos desde su celular.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={onOpenSearch}
            className="flex items-center gap-2.5 rounded-2xl bg-gradient-to-r from-[#fa2d6d] to-[#7c3aed] px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-pink-500/25 transition hover:scale-[1.03] active:scale-[0.98]"
          >
            <Search className="h-4 w-4" />
            Buscar cualquier canción
          </button>
          <button
            onClick={onOpenLocalFile}
            className="flex items-center gap-2.5 rounded-2xl border border-white/15 bg-white/10 px-5 py-3.5 text-sm font-semibold text-white backdrop-blur-xl transition hover:bg-white/15"
          >
            <FileAudio className="h-4 w-4" />
            Abrir MP3 / MP4 local
          </button>
          <button
            onClick={onOpenPartyModal}
            className="flex items-center gap-2.5 rounded-2xl border border-white/15 bg-white/10 px-5 py-3.5 text-sm font-semibold text-white backdrop-blur-xl transition hover:bg-white/15"
          >
            <QrCode className="h-4 w-4" />
            Modo Fiesta (QR)
          </button>
        </div>

        <p className="mt-8 text-xs text-white/40">
          Consejo: también puedes arrastrar cualquier archivo de audio, video o letra (.lrc) directamente a esta ventana.
        </p>
      </div>
    );
  }

  // Loading track overlay
  if (loadingStatus) {
    return (
      <div className="flex h-full flex-col items-center justify-center px-6 text-center">
        <div className="h-14 w-14 animate-spin rounded-full border-4 border-white/15 border-t-[#fa2d6d]" />
        <p className="mt-5 text-lg font-semibold text-white">{loadingStatus}</p>
        <p className="mt-1 text-sm text-white/55">Preparando audio y letras sincronizadas...</p>
      </div>
    );
  }

  // Instrumental interlude breathing dots before next line
  const nextLine = activeIndex >= -1 && activeIndex + 1 < lines.length ? lines[activeIndex + 1] : null;
  const currentLine = activeIndex >= 0 ? lines[activeIndex] : null;
  const inIntroGap = activeIndex === -1 && lines.length > 0 && effectiveTime < lines[0].time;
  const inLongGap =
    Boolean(currentLine && nextLine && effectiveTime > currentLine.endTime + 0.8 && nextLine.time - effectiveTime > 2.5);
  const gapTargetTime = inIntroGap ? lines[0].time : nextLine?.time ?? 0;
  const showBreathingDots = (inIntroGap || inLongGap) && gapTargetTime - effectiveTime > 1.2;

  return (
    <div className="group relative flex h-full flex-col overflow-hidden">
      {/* Top Song Banner + Quick Sync Pill */}
      {track && (
        <div className="flex items-center justify-between px-8 pt-4 pb-2">
          <div className="flex items-center gap-3 min-w-0">
            {track.thumbnail ? (
              <img
                src={track.thumbnail}
                alt={track.title}
                className="h-11 w-11 rounded-xl object-cover shadow-lg ring-1 ring-white/15"
              />
            ) : (
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
                <Music2 className="h-5 w-5 text-white/70" />
              </div>
            )}
            <div className="min-w-0">
              <div className="truncate text-sm font-bold text-white">{track.title}</div>
              <div className="truncate text-xs text-white/60">{track.artist}</div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 rounded-full border border-white/10 bg-black/35 px-2.5 py-1 text-xs text-white/75 opacity-75 backdrop-blur-xl transition group-hover:opacity-100">
            <button
              onClick={() => onAdjustFontScale(-0.1)}
              title="Reducir tamaño de letra"
              className="rounded-full px-1.5 py-0.5 font-bold hover:bg-white/15"
            >
              A-
            </button>
            <button
              onClick={() => onAdjustFontScale(0.1)}
              title="Aumentar tamaño de letra"
              className="rounded-full px-1.5 py-0.5 font-bold hover:bg-white/15"
            >
              A+
            </button>
            <span className="mx-0.5 h-3 w-px bg-white/15" />
            <button
              onClick={() => onAdjustOffset(-0.2)}
              title="Adelantar letra 0.2s"
              className="rounded-full px-2 py-0.5 hover:bg-white/15"
            >
              -0.2s
            </button>
            <span className="font-mono text-[11px] text-white/60">
              {offsetSec >= 0 ? `+${offsetSec.toFixed(1)}s` : `${offsetSec.toFixed(1)}s`}
            </span>
            <button
              onClick={() => onAdjustOffset(0.2)}
              title="Retrasar letra 0.2s"
              className="rounded-full px-2 py-0.5 hover:bg-white/15"
            >
              +0.2s
            </button>
            <span className="mx-1 h-3 w-px bg-white/15" />
            <button
              onClick={onOpenLyricsModal}
              className="flex items-center gap-1 rounded-full px-2 py-0.5 font-medium text-white hover:bg-white/15"
            >
              <SlidersHorizontal className="h-3 w-3" />
              Letra
            </button>
          </div>
        </div>
      )}

      {/* Main Lyrics Scroller */}
      {lines.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <p className="text-2xl font-bold text-white/85">No encontramos letra automática para esta canción</p>
          <p className="mt-2 max-w-md text-sm text-white/55">
            Puedes buscar manualmente en LRCLIB, cargar un archivo .lrc o pegar la letra tú mismo.
          </p>
          <button
            onClick={onOpenLyricsModal}
            className="mt-5 rounded-2xl bg-white/15 px-5 py-2.5 text-sm font-semibold text-white backdrop-blur-xl transition hover:bg-white/25"
          >
            Buscar o pegar letra
          </button>
        </div>
      ) : (
        <div
          ref={containerRef}
          className="relative flex-1 overflow-y-auto overflow-x-hidden px-6 sm:px-14 lg:px-24 py-[26vh] scroll-smooth"
        >
          {!isSynced && (
            <div className="mb-8 inline-flex items-center gap-2 rounded-full border border-amber-400/25 bg-amber-400/10 px-3.5 py-1 text-xs font-medium text-amber-200">
              Letra sin marcas de tiempo exactas (modo desplazamiento automático)
            </div>
          )}

          {showBreathingDots && (
            <div className="mb-8 flex items-center gap-2.5 pl-1">
              {[0, 1, 2].map((dot) => {
                const remaining = Math.max(0, gapTargetTime - effectiveTime);
                const pulse = Math.sin(effectiveTime * 3.5 - dot * 0.9) * 0.5 + 0.5;
                return (
                  <span
                    key={dot}
                    className="h-3.5 w-3.5 rounded-full bg-white transition-transform duration-150"
                    style={{
                      opacity: 0.3 + pulse * 0.65,
                      transform: `scale(${0.85 + pulse * 0.3})`,
                    }}
                    title={`Siguiente verso en ${Math.ceil(remaining)}s`}
                  />
                );
              })}
            </div>
          )}

          <div className="flex flex-col gap-6">
            {lines.map((line, idx) => {
              const isActive = idx === activeIndex;
              const isPast = activeIndex >= 0 && idx < activeIndex;
              const distance = activeIndex >= 0 ? Math.abs(idx - activeIndex) : idx;
              const lengthFactor =
                line.text.length > 68 ? 0.74 : line.text.length > 44 ? 0.86 : 1.0;
              const vwSize = (2.75 * fontScale * lengthFactor).toFixed(2);
              const maxRem = (2.55 * fontScale * lengthFactor).toFixed(2);

              return (
                <button
                  key={`${line.index}-${line.time}`}
                  ref={(el) => {
                    lineRefs.current[idx] = el;
                  }}
                  onClick={() => onSeek(Math.max(0, line.time - offsetSec))}
                  className={`w-full max-w-full overflow-visible pr-4 sm:pr-8 text-left transition-all duration-500 ease-out focus:outline-none ${
                    isActive
                      ? 'origin-left scale-[1.015] opacity-100'
                      : isPast
                        ? 'opacity-30 hover:opacity-80'
                        : distance <= 2
                          ? 'opacity-55 hover:opacity-90'
                          : 'opacity-30 blur-[0.6px] hover:opacity-85 hover:blur-0'
                  }`}
                >
                  <div
                    className="flex flex-wrap gap-x-[0.3em] gap-y-1.5 font-extrabold tracking-tight break-words"
                    style={{
                      fontSize: `clamp(1.25rem, ${vwSize}vw, ${maxRem}rem)`,
                      lineHeight: 1.34,
                    }}
                  >
                    {line.words.map((word, wIdx) => {
                      let fillPct = 0;
                      if (isPast) {
                        fillPct = 100;
                      } else if (isActive) {
                        const dur = Math.max(0.12, word.endTime - word.time);
                        fillPct = Math.max(
                          0,
                          Math.min(100, ((effectiveTime - word.time) / dur) * 100)
                        );
                      }

                      if (!isActive) {
                        return (
                          <span
                            key={wIdx}
                            className={`inline-block py-[0.14em] -my-[0.14em] ${
                              isPast ? 'text-white/90' : 'text-white/75'
                            }`}
                          >
                            {word.text}
                          </span>
                        );
                      }

                      if (fillPct <= 0.5) {
                        return (
                          <span
                            key={wIdx}
                            className="inline-block py-[0.14em] -my-[0.14em] px-[0.04em] text-white/40 transition-transform duration-150"
                          >
                            {word.text}
                          </span>
                        );
                      }

                      if (fillPct >= 99.5) {
                        return (
                          <span
                            key={wIdx}
                            className="inline-block py-[0.14em] -my-[0.14em] px-[0.04em] text-white transition-transform duration-150"
                            style={{
                              textShadow: '0 0 18px rgba(255,255,255,0.35)',
                            }}
                          >
                            {word.text}
                          </span>
                        );
                      }

                      const leadStop = Math.max(0, fillPct - 5);
                      const trailStop = Math.min(100, fillPct + 5);

                      return (
                        <span
                          key={wIdx}
                          className="relative inline-block py-[0.14em] -my-[0.14em] px-[0.04em] transition-transform duration-150"
                          style={{
                            transform: 'translateY(-1.5px)',
                            backgroundImage: `linear-gradient(90deg, rgba(255,255,255,1) ${leadStop}%, rgba(255,255,255,0.38) ${trailStop}%)`,
                            WebkitBackgroundClip: 'text',
                            backgroundClip: 'text',
                            color: 'transparent',
                            filter: 'drop-shadow(0 0 14px rgba(255,255,255,0.32))',
                          }}
                        >
                          {word.text}
                        </span>
                      );
                    })}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
