import React, { useEffect, useRef } from 'react';
import { ColorPalette } from '../audio/colorExtractor';

interface FluidBackgroundProps {
  palette: ColorPalette;
  bassEnergy: number;
  videoUrl?: string;
  showVideoBackground: boolean;
  currentTime: number;
  playing: boolean;
  tempo: number;
}

export const FluidBackground: React.FC<FluidBackgroundProps> = ({
  palette,
  bassEnergy,
  videoUrl,
  showVideoBackground,
  currentTime,
  playing,
  tempo,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const v = videoRef.current;
    if (!v || !videoUrl || !showVideoBackground) return;
    v.playbackRate = tempo;
    if (playing && v.paused) {
      v.play().catch(() => {});
    } else if (!playing && !v.paused) {
      v.pause();
    }
  }, [playing, tempo, videoUrl, showVideoBackground]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v || !videoUrl || !showVideoBackground) return;
    if (Math.abs(v.currentTime - currentTime) > 0.35) {
      v.currentTime = currentTime;
    }
  }, [currentTime, videoUrl, showVideoBackground]);

  const pulseScale = 1 + bassEnergy * 0.16;

  return (
    <div className="fixed inset-0 -z-10 overflow-hidden bg-[#07070c]">
      {/* Fluid Apple Music Sing style color orbs */}
      <div
        className="absolute inset-0 transition-transform duration-150 ease-out"
        style={{ transform: `scale(${pulseScale})` }}
      >
        <div
          className="orb-1 absolute -top-[20%] -left-[12%] h-[68vh] w-[68vw] rounded-full opacity-55 blur-[110px] transition-colors duration-1000"
          style={{ background: palette[0] }}
        />
        <div
          className="orb-2 absolute -bottom-[22%] -right-[10%] h-[72vh] w-[66vw] rounded-full opacity-50 blur-[120px] transition-colors duration-1000"
          style={{ background: palette[1] }}
        />
        <div
          className="orb-3 absolute top-[18%] right-[12%] h-[52vh] w-[48vw] rounded-full opacity-40 blur-[110px] transition-colors duration-1000"
          style={{ background: palette[2] }}
        />
        <div
          className="orb-1 absolute bottom-[12%] left-[18%] h-[44vh] w-[44vw] rounded-full opacity-35 blur-[100px] transition-colors duration-1000"
          style={{ background: palette[3] }}
        />
      </div>

      {/* Optional background music video */}
      {showVideoBackground && videoUrl && (
        <video
          ref={videoRef}
          src={videoUrl}
          muted
          playsInline
          className="absolute inset-0 h-full w-full object-cover opacity-30 transition-opacity duration-700"
        />
      )}

      {/* Subtle glass vignette & grain overlay for crisp lyric contrast */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, rgba(8,8,14,0.22) 0%, rgba(7,7,12,0.68) 72%, rgba(5,5,9,0.88) 100%)',
        }}
      />
    </div>
  );
};
