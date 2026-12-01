import React, { useEffect, useState } from 'react';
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

const GRADE_STYLE: Record<ScoreSummary['grade'], { gradient: string; label: string }> = {
  S: { gradient: 'from-amber-300 via-pink-400 to-violet-400', label: '¡Estrella Absoluta!' },
  A: { gradient: 'from-emerald-300 to-cyan-400', label: '¡Increíble interpretación!' },
  B: { gradient: 'from-sky-300 to-indigo-400', label: '¡Muy buen ritmo!' },
  C: { gradient: 'from-rose-300 to-orange-300', label: '¡Gran energía en el escenario!' },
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

  if (!open || !track || !summary) return null;

  const gradeInfo = GRADE_STYLE[summary.grade];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
      <div className="relative w-full max-w-md rounded-3xl border border-white/15 bg-[#12121b]/95 p-7 text-center shadow-2xl">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 rounded-xl p-1.5 text-white/50 hover:bg-white/10 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10">
          <Award className="h-6 w-6 text-amber-300" />
        </div>
        <h3 className="text-sm font-semibold uppercase tracking-widest text-white/55">
          Presentación Finalizada
        </h3>
        <div className="mt-1 truncate text-lg font-extrabold text-white">{track.title}</div>

        {/* Big Grade */}
        <div
          className={`my-5 bg-gradient-to-br ${gradeInfo.gradient} bg-clip-text text-7xl font-black tracking-tight text-transparent drop-shadow`}
        >
          {summary.grade}
        </div>
        <p className="flex items-center justify-center gap-1.5 text-sm font-bold text-white/90">
          <Sparkles className="h-4 w-4 text-amber-300" />
          {gradeInfo.label}
        </p>

        {/* Stats */}
        <div className="mt-5 grid grid-cols-3 gap-2.5">
          <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
            <div className="text-[11px] text-white/50">Puntaje</div>
            <div className="mt-0.5 font-mono text-base font-extrabold text-white">
              {summary.totalScore.toLocaleString('es-MX')}
            </div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
            <div className="text-[11px] text-white/50">Afinación</div>
            <div className="mt-0.5 font-mono text-base font-extrabold text-emerald-300">
              {summary.accuracyPct}%
            </div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
            <div className="text-[11px] text-white/50">Racha Máx.</div>
            <div className="mt-0.5 font-mono text-base font-extrabold text-[#fa2d6d]">
              {summary.maxCombo}
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2.5">
          {nextInQueue && (
            <button
              onClick={onPlayNext}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#fa2d6d] to-[#7c3aed] py-3 text-sm font-bold text-white shadow-lg"
            >
              <SkipForward className="h-4 w-4" />
              Siguiente ({nextInQueue.singerName}): {nextInQueue.title} · {countdown}s
            </button>
          )}
          <button
            onClick={onReplay}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/10 py-3 text-sm font-semibold text-white hover:bg-white/15"
          >
            <RotateCcw className="h-4 w-4" />
            Cantar de nuevo
          </button>
        </div>
      </div>
    </div>
  );
};
