import React, { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { FileAudio, Music2, QrCode, Search, SlidersHorizontal } from 'lucide-react';
import { LyricLine, Track } from '../types/karaoke';

const VISUAL_LEAD_SEC = 0.14;

interface LyricsStageProps {
  track: Track | null;
  lines: LyricLine[];
  isSynced: boolean;
  activeIndex: number;
  effectiveTime: number;
  offsetSec: number;
  fontScale: number;
  playing: boolean;
  getPreciseTime: () => number;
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
  playing,
  getPreciseTime,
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
  const activeWordRefs = useRef<Array<HTMLSpanElement | null>>([]);

  useEffect(() => {
    if (activeIndex < 0) return;
    const el = lineRefs.current[activeIndex];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeIndex]);

  const paintWords = useCallback(
    (rawTime: number) => {
      const activeLine = activeIndex >= 0 ? lines[activeIndex] : undefined;
      if (!activeLine) return;

      activeWordRefs.current.length = activeLine.words.length;
      const t = rawTime + offsetSec + VISUAL_LEAD_SEC;
      const words = activeLine.words;

      for (let i = 0; i < words.length; i++) {
        const el = activeWordRefs.current[i];
        if (!el) continue;
        const word = words[i];
        const dur = Math.max(0.06, word.endTime - word.time);
        const overlap = Math.min(0.035, dur * 0.1);
        const start = word.time - overlap * 0.5;
        const span = dur + overlap;
        const raw = (t - start) / span;
        const p = raw <= 0 ? 0 : raw >= 1 ? 1 : raw;
        const eased = p <= 0 ? 0 : p >= 1 ? 1 : Math.pow(p, 0.88);

        const bgX = 95 - eased * 89;
        const lift = -Math.sin(eased * Math.PI) * 2.2;
        const glow =
          eased <= 0
            ? 0
            : eased < 0.7
              ? (eased / 0.7) * 0.36
              : 0.36 - ((eased - 0.7) / 0.3) * 0.1;

        el.style.backgroundPosition = `${bgX.toFixed(2)}% 0%`;
        el.style.transform =
          lift < -0.04 ? `translate3d(0, ${lift.toFixed(2)}px, 0)` : 'translate3d(0, 0, 0)';
        el.style.filter =
          glow > 0.01 ? `drop-shadow(0 0 14px rgba(255, 255, 255, ${glow.toFixed(3)}))` : 'none';
      }
    },
    [activeIndex, lines, offsetSec]
  );

  // Continuous 60fps word sweep loop while playing (decoupled from effectiveTime to avoid RAF churn)
  useLayoutEffect(() => {
    const activeLine = activeIndex >= 0 ? lines[activeIndex] : undefined;
    if (!activeLine) return;

    paintWords(getPreciseTime());

    if (!playing) return;

    let rafId = 0;
    const tick = () => {
      paintWords(getPreciseTime());
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [activeIndex, lines, offsetSec, playing, getPreciseTime, paintWords]);

  // Immediate repaint when scrubbing while paused
  useLayoutEffect(() => {
    if (playing) return;
    paintWords(getPreciseTime());
  }, [playing, effectiveTime, getPreciseTime, paintWords]);

  // Welcome state when no song is loaded
  if (!track && !loadingStatus) {
    return (
      <div className="flex h-full flex-col items-center justify-center px-8 text-center">
        <div className="mb-3 text-[11px] font-semibold uppercase tracking-[0.28em] text-white/40">
          AuraSing · Estudio de Karaoke
        </div>

        <h1 className="font-serif text-7xl italic tracking-tight text-white sm:text-8xl">
          AuraSing
        </h1>

        <p className="mt-4 max-w-md text-sm leading-relaxed text-white/50">
          Canta cualquier canción al instante. Busca en YouTube, arrastra un archivo MP3/MP4 o invita a tus amigos desde su celular.
        </p>

        <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
          <button
            onClick={onOpenSearch}
            className="flex items-center gap-2 rounded-full bg-white px-6 py-3 text-xs font-bold uppercase tracking-wider text-black transition hover:scale-[1.03] active:scale-[0.98]"
          >
            <Search className="h-3.5 w-3.5" />
            Buscar canción
          </button>

          <button
            onClick={onOpenLocalFile}
            className="flex items-center gap-2 border-b border-white/25 px-1 py-2 text-xs font-semibold text-white/75 transition hover:border-white hover:text-white"
          >
            <FileAudio className="h-3.5 w-3.5" />
            Archivo local
          </button>

          <button
            onClick={onOpenPartyModal}
            className="flex items-center gap-2 border-b border-white/25 px-1 py-2 text-xs font-semibold text-white/75 transition hover:border-white hover:text-white"
          >
            <QrCode className="h-3.5 w-3.5" />
            Modo Fiesta
          </button>
        </div>

        <p className="mt-10 text-[11px] text-white/35">
          También puedes arrastrar un archivo de audio, video o letra (.lrc) directamente a esta ventana.
        </p>
      </div>
    );
  }

  // Loading track overlay
  if (loadingStatus) {
    return (
      <div className="flex h-full flex-col items-center justify-center px-6 text-center">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-white/15 border-t-white" />
        <p className="mt-5 text-base font-semibold text-white">{loadingStatus}</p>
        <p className="mt-1 text-xs text-white/45">Preparando audio y letras sincronizadas...</p>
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
      {/* Borderless Top Track Strip + Inline Micro-Controls */}
      {track && (
        <div className="flex items-center justify-between gap-4 px-8 pb-2 pt-4">
          <div className="flex min-w-0 items-center gap-3">
            {track.thumbnail ? (
              <img
                src={track.thumbnail}
                alt={track.title}
                className="h-10 w-10 shrink-0 rounded-md object-cover shadow-lg"
              />
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-white/[0.07]">
                <Music2 className="h-4 w-4 text-white/60" />
              </div>
            )}
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-white">{track.title}</div>
              <div className="truncate text-xs text-white/50">{track.artist}</div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 text-[11px] text-white/75 opacity-40 transition-opacity duration-200 group-hover:opacity-100 hover:opacity-100">
            <button
              onClick={() => onAdjustFontScale(-0.1)}
              title="Reducir tamaño de letra"
              className="px-1 py-0.5 font-semibold text-white/65 transition hover:text-white"
            >
              A-
            </button>
            <button
              onClick={() => onAdjustFontScale(0.1)}
              title="Aumentar tamaño de letra"
              className="px-1 py-0.5 font-semibold text-white/65 transition hover:text-white"
            >
              A+
            </button>
            <span className="text-white/25">·</span>
            <button
              onClick={() => onAdjustOffset(-0.1)}
              title="Retrasar letra 0.1s"
              className="px-1 py-0.5 font-mono text-white/65 transition hover:text-white"
            >
              -0.1s
            </button>
            <span className="font-mono text-white/50">
              {offsetSec >= 0 ? `+${offsetSec.toFixed(1)}s` : `${offsetSec.toFixed(1)}s`}
            </span>
            <button
              onClick={() => onAdjustOffset(0.1)}
              title="Adelantar letra 0.1s"
              className="px-1 py-0.5 font-mono text-white/65 transition hover:text-white"
            >
              +0.1s
            </button>
            <span className="text-white/25">·</span>
            <button
              onClick={onOpenLyricsModal}
              className="flex items-center gap-1 border-b border-transparent px-0.5 py-0.5 font-medium text-white/80 transition hover:border-white/50 hover:text-white"
            >
              <SlidersHorizontal className="h-3 w-3" />
              Letra
            </button>
          </div>
        </div>
      )}

      {/* Main Open Lyrics Scroller */}
      {lines.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <p className="font-serif text-3xl italic text-white/85">
            No encontramos letra automática para esta canción
          </p>
          <p className="mt-2 max-w-md text-xs text-white/50">
            Puedes buscar manualmente en LRCLIB, cargar un archivo .lrc o pegar la letra tú mismo.
          </p>
          <button
            onClick={onOpenLyricsModal}
            className="mt-6 rounded-full bg-white px-5 py-2.5 text-xs font-bold text-black transition hover:scale-105"
          >
            Buscar o pegar letra
          </button>
        </div>
      ) : (
        <div
          ref={containerRef}
          className="lyrics-fade-mask relative flex-1 overflow-y-auto overflow-x-hidden scroll-smooth px-6 py-[26vh] sm:px-14 lg:px-24"
        >
          {!isSynced && (
            <div className="mb-8 border-l-2 border-amber-300/70 pl-3 text-xs font-medium text-amber-200/85">
              Letra sin marcas de tiempo exactas (desplazamiento automático)
            </div>
          )}

          {showBreathingDots && (
            <div className="mb-8 flex items-center gap-2.5 pl-1">
              {[0, 1, 2].map((dot) => {
                const remaining = Math.max(0, gapTargetTime - effectiveTime);
                return (
                  <span
                    key={dot}
                    className="lyric-breath-dot h-3.5 w-3.5 rounded-full bg-white"
                    style={{
                      animationDelay: `${dot * 0.24}s`,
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
                  className={`w-full max-w-full overflow-visible pr-4 text-left transition-all duration-500 ease-out focus:outline-none sm:pr-8 ${
                    isActive
                      ? 'origin-left scale-[1.015] opacity-100'
                      : isPast
                        ? 'opacity-30 hover:opacity-80'
                        : distance <= 2
                          ? 'opacity-55 hover:opacity-90'
                          : 'opacity-28 blur-[0.6px] hover:opacity-85 hover:blur-0'
                  }`}
                >
                  <div
                    className="flex flex-wrap gap-x-[0.3em] gap-y-1.5 break-words font-extrabold tracking-tight"
                    style={{
                      fontSize: `clamp(1.25rem, ${vwSize}vw, ${maxRem}rem)`,
                      lineHeight: 1.34,
                    }}
                  >
                    {line.words.map((word, wIdx) => {
                      if (!isActive) {
                        return (
                          <span
                            key={wIdx}
                            className={`inline-block -my-[0.14em] py-[0.14em] ${
                              isPast ? 'text-white/90' : 'text-white/75'
                            }`}
                          >
                            {word.text}
                          </span>
                        );
                      }

                      return (
                        <span
                          key={wIdx}
                          ref={(el) => {
                            activeWordRefs.current[wIdx] = el;
                          }}
                          className="lyric-word-active"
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
