import React, { useEffect, useRef } from 'react';

interface AudioVisualizerProps {
  analyser: AnalyserNode | null;
  visible: boolean;
  playing: boolean;
}

export const AudioVisualizer: React.FC<AudioVisualizerProps> = ({
  analyser,
  visible,
  playing,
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

      const barCount = 48;
      const gap = 3;
      const barW = (w - gap * (barCount - 1)) / barCount;

      const grad = ctx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, 'rgba(250, 45, 109, 0.75)');
      grad.addColorStop(0.5, 'rgba(168, 85, 247, 0.75)');
      grad.addColorStop(1, 'rgba(56, 189, 248, 0.75)');
      ctx.fillStyle = grad;

      for (let i = 0; i < barCount; i++) {
        const binIdx = Math.floor((i / barCount) * (data.length * 0.45));
        const val = data[binIdx] / 255;
        const barH = Math.max(2, val * (h - 2));
        const x = i * (barW + gap);
        const y = h - barH;
        ctx.beginPath();
        ctx.roundRect(x, y, barW, barH, 2);
        ctx.fill();
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [analyser, visible, playing]);

  if (!visible) return null;

  return (
    <canvas
      ref={canvasRef}
      width={680}
      height={24}
      className="pointer-events-none mx-auto h-6 w-full max-w-2xl opacity-75"
    />
  );
};
