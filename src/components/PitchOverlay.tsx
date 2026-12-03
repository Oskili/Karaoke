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
  accentColor?: string;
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
  accentColor,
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
    historyRef.current = historyRef.current.filter((s) => now - s.t <= 4000);

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle horizontal note guide lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 3; i++) {
      const y = (h / 4) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const toY = (midiMod: number) => h - 6 - (midiMod / 12) * (h - 12);

    // Reference vocal pitch ribbon
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 3;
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

    // Singer pitch ribbon tinted with cover accent or crisp white
    const lineColor = accentColor || '#ffffff';
    ctx.strokeStyle = lineColor;
    ctx.shadowColor = lineColor;
    ctx.shadowBlur = 10;
    ctx.lineWidth = 2.5;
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
  }, [visible, micPitch, refPitch, score, accentColor]);

  if (!visible || !micActive) return null;

  return (
    <div className="flex w-full items-center gap-6 border-b border-white/[0.07] bg-black/25 px-8 py-2 backdrop-blur-md">
      {/* Score & Combo */}
      <div className="flex shrink-0 items-center gap-3">
        <div>
          <div className="text-[10px] font-medium uppercase tracking-widest text-white/40">
            Puntaje
          </div>
          <div className="font-mono text-base font-bold text-white">
            {score.toLocaleString('es-MX')}
          </div>
        </div>
        {combo >= 4 && (
          <div className="flex items-center gap-1 font-mono text-xs font-bold text-white">
            <Flame className="h-3.5 w-3.5 text-white/80" />
            x{multiplier}
          </div>
        )}
      </div>

      {/* Live Pitch Ribbon (borderless open canvas) */}
      <div className="relative flex-1 overflow-hidden">
        <canvas ref={canvasRef} width={520} height={36} className="block h-[36px] w-full" />
      </div>

      {/* Note & Live Feedback */}
      <div className="flex min-w-[120px] shrink-0 items-center justify-end gap-3">
        {feedback && (
          <span className="flex items-center gap-1 text-xs font-semibold text-emerald-300">
            <Sparkles className="h-3 w-3" />
            {feedback}
          </span>
        )}
        <div className="min-w-[36px] text-right font-mono text-xs font-bold text-white">
          {micPitch ? micPitch.noteName : '--'}
        </div>
      </div>
    </div>
  );
};
