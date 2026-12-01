import React, { useEffect, useRef } from 'react';
import { Flame, Sparkles } from 'lucide-react';
import { PitchReading } from '../audio/MicrophoneEngine';

interface PitchSample {
  t: number;
  micMidi: number | null;
  refMidi: number | null;
}

interface PitchOverlayProps {
  visible: boolean;
  micActive: boolean;
  micPitch: PitchReading | null;
  refPitch: PitchReading | null;
  score: number;
  combo: number;
  multiplier: number;
  feedback: string;
}

export const PitchOverlay: React.FC<PitchOverlayProps> = ({
  visible,
  micActive,
  micPitch,
  refPitch,
  score,
  combo,
  multiplier,
  feedback,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const historyRef = useRef<PitchSample[]>([]);

  useEffect(() => {
    if (!visible) return;
    const now = performance.now();
    historyRef.current.push({
      t: now,
      micMidi: micPitch ? micPitch.midi % 12 : null,
      refMidi: refPitch ? refPitch.midi % 12 : null,
    });
    // Keep last 4 seconds
    historyRef.current = historyRef.current.filter((s) => now - s.t <= 4000);

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle horizontal note guide lines
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 3; i++) {
      const y = (h / 4) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const toY = (midiMod: number) => h - 8 - (midiMod / 12) * (h - 16);

    // Draw reference pitch ribbon
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    let startedRef = false;
    for (const s of historyRef.current) {
      if (s.refMidi === null) {
        startedRef = false;
        continue;
      }
      const x = w - ((now - s.t) / 4000) * w;
      const y = toY(s.refMidi);
      if (!startedRef) {
        ctx.moveTo(x, y);
        startedRef = true;
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();

    // Draw singer pitch ribbon
    ctx.strokeStyle = '#fa2d6d';
    ctx.shadowColor = '#fa2d6d';
    ctx.shadowBlur = 10;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    let startedMic = false;
    for (const s of historyRef.current) {
      if (s.micMidi === null) {
        startedMic = false;
        continue;
      }
      const x = w - ((now - s.t) / 4000) * w;
      const y = toY(s.micMidi);
      if (!startedMic) {
        ctx.moveTo(x, y);
        startedMic = true;
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
  }, [visible, micPitch, refPitch, score]);

  if (!visible || !micActive) return null;

  return (
    <div className="mx-auto mt-2 flex w-full max-w-3xl items-center gap-4 rounded-2xl border border-white/12 bg-black/40 px-4 py-2 backdrop-blur-2xl shadow-lg">
      {/* Score & Combo */}
      <div className="flex items-center gap-3 shrink-0">
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wider text-white/50">
            Puntaje
          </div>
          <div className="font-mono text-lg font-extrabold text-white">
            {score.toLocaleString('es-MX')}
          </div>
        </div>
        {combo >= 4 && (
          <div className="flex items-center gap-1 rounded-full bg-gradient-to-r from-[#fa2d6d] to-[#f59e0b] px-2.5 py-0.5 text-xs font-extrabold text-white shadow">
            <Flame className="h-3.5 w-3.5" />
            x{multiplier}
          </div>
        )}
      </div>

      {/* Live Pitch Ribbon */}
      <div className="relative flex-1 overflow-hidden rounded-xl bg-white/5">
        <canvas ref={canvasRef} width={440} height={42} className="h-[42px] w-full block" />
      </div>

      {/* Note & Live Feedback */}
      <div className="flex items-center gap-2.5 shrink-0 min-w-[125px] justify-end">
        {feedback && (
          <span className="flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-bold text-emerald-300">
            <Sparkles className="h-3 w-3" />
            {feedback}
          </span>
        )}
        <div className="rounded-lg bg-white/10 px-2.5 py-1 text-center font-mono text-xs font-bold text-white min-w-[46px]">
          {micPitch ? micPitch.noteName : '--'}
        </div>
      </div>
    </div>
  );
};
