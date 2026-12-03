import React, { useEffect, useRef } from 'react';

interface AudioVisualizerProps {
  analyser: AnalyserNode | null;
  visible: boolean;
  playing: boolean;
  accentColor?: string;
}

function accentWithAlpha(hex: string | undefined, alpha: number): string {
  if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex)) {
    return `rgba(255, 255, 255, ${alpha})`;
  }
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export const AudioVisualizer: React.FC<AudioVisualizerProps> = ({
  analyser,
  visible,
  playing,
  accentColor,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!visible) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const data = new Uint8Array(analyser ? analyser.frequencyBinCount : 128);
    let rafId = 0;

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      if (analyser && playing) {
        analyser.getByteFrequencyData(data);
      } else {
        data.fill(0);
      }

      const barCount = 56;
      const gap = 4;
      const barW = (w - gap * (barCount - 1)) / barCount;

      const grad = ctx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.18)');
      grad.addColorStop(0.5, accentWithAlpha(accentColor, 0.7));
      grad.addColorStop(1, 'rgba(255, 255, 255, 0.18)');
      ctx.fillStyle = grad;

      for (let i = 0; i < barCount; i++) {
        const binIdx = Math.floor((i / barCount) * (data.length * 0.45));
        const val = data[binIdx] / 255;
        const barH = Math.max(1.5, val * (h - 2));
        const x = i * (barW + gap);
        const y = h - barH;
        ctx.beginPath();
        ctx.roundRect(x, y, Math.min(3, barW), barH, 1.5);
        ctx.fill();
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [analyser, visible, playing, accentColor]);

  if (!visible) return null;

  return (
    <canvas
      ref={canvasRef}
      width={640}
      height={20}
      className="pointer-events-none mx-auto block h-5 w-full max-w-xl opacity-75"
    />
  );
};
