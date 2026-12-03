import React, { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Award, RotateCcw, SkipForward, Sparkles, X } from 'lucide-react';
import { QueueItem, ScoreSummary, Track } from '../types/karaoke';

interface ScorecardModalProps {
  open: boolean;
  track: Track | null;
  summary: ScoreSummary | null;
  nextInQueue: QueueItem | null;
  onReplay: () => void;
  onPlayNext: () => void;
  onClose: () => void;
}

const GRADE_LABEL: Record<ScoreSummary['grade'], string> = {
  S: '¡Estrella Absoluta!',
  A: '¡Increíble interpretación!',
  B: '¡Muy buen ritmo!',
  C: '¡Gran energía en el escenario!',
};

export const ScorecardModal: React.FC<ScorecardModalProps> = ({
  open,
  track,
  summary,
  nextInQueue,
  onReplay,
  onPlayNext,
  onClose,
}) => {
  const [countdown, setCountdown] = useState(8);

  useEffect(() => {
    if (!open || !nextInQueue) return;
    setCountdown(8);
    const id = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(id);
          onPlayNext();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [open, nextInQueue, onPlayNext]);

  if (!track || !summary) return null;

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-white/[0.1] bg-[#0a0a0c]/95 p-7 text-center text-white shadow-2xl backdrop-blur-2xl focus:outline-none">
          <Dialog.Close asChild>
            <button
              aria-label="Cerrar"
              className="absolute right-4 top-4 p-1.5 text-white/45 transition hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </Dialog.Close>

          <div className="mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-full border border-white/15 text-white/80">
            <Award className="h-4 w-4" />
          </div>
          <Dialog.Title className="text-[10px] font-semibold uppercase tracking-[0.22em] text-white/45">
            Presentación Finalizada
          </Dialog.Title>
          <Dialog.Description className="mt-1 truncate text-base font-bold text-white">
            {track.title}
          </Dialog.Description>

          {/* Editorial Serif Grade */}
          <div className="my-4 font-serif text-8xl italic leading-none tracking-tight text-white">
            {summary.grade}
          </div>
          <p className="flex items-center justify-center gap-1.5 text-xs font-medium text-white/75">
            <Sparkles className="h-3.5 w-3.5 text-white/70" />
            {GRADE_LABEL[summary.grade]}
          </p>

          {/* Hairline-Divided 3-Column Metrics Strip (zero inner boxes) */}
          <div className="mt-6 grid grid-cols-3 divide-x divide-white/[0.08] border-y border-white/[0.08] py-4">
            <div className="px-2">
              <div className="text-[10px] uppercase tracking-wider text-white/45">Puntaje</div>
              <div className="mt-1 font-mono text-base font-bold text-white">
                {summary.totalScore.toLocaleString('es-MX')}
              </div>
            </div>
            <div className="px-2">
              <div className="text-[10px] uppercase tracking-wider text-white/45">Afinación</div>
              <div className="mt-1 font-mono text-base font-bold text-emerald-300">
                {summary.accuracyPct}%
              </div>
            </div>
            <div className="px-2">
              <div className="text-[10px] uppercase tracking-wider text-white/45">Racha Máx.</div>
              <div className="mt-1 font-mono text-base font-bold text-white">
                {summary.maxCombo}
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-3">
            {nextInQueue && (
              <button
                onClick={onPlayNext}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-white py-2.5 text-xs font-bold text-black transition hover:scale-[1.02]"
              >
                <SkipForward className="h-3.5 w-3.5" />
                Siguiente ({nextInQueue.singerName}): {nextInQueue.title} · {countdown}s
              </button>
            )}
            <button
              onClick={onReplay}
              className={`flex w-full items-center justify-center gap-2 rounded-full py-2.5 text-xs font-bold transition ${
                nextInQueue
                  ? 'border border-white/20 text-white hover:border-white'
                  : 'bg-white text-black hover:scale-[1.02]'
              }`}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Cantar de nuevo
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
