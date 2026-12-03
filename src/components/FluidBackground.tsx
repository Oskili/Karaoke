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
  hasTrack?: boolean;
}

export const FluidBackground: React.FC<FluidBackgroundProps> = ({
  palette,
  bassEnergy,
  videoUrl,
  showVideoBackground,
  currentTime,
  playing,
  tempo,
  hasTrack = false,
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

  const pulseScale = 1 + bassEnergy * 0.14;
  const primaryColors: [string, string, string, string] = hasTrack
    ? palette
    : ['#26262c', '#16161a', '#2e2e36', '#121216'];

  return (
    <div className="fixed inset-0 -z-10 overflow-hidden bg-[#050506]">
      {/* Album cover-art ambient orbs (monochrome charcoal mist when idle) */}
      <div
        className="absolute inset-0 transition-transform duration-150 ease-out"
        style={{ transform: `scale(${pulseScale})` }}
      >
        <div
          className={`orb-1 absolute -top-[20%] -left-[12%] h-[68vh] w-[68vw] rounded-full blur-[125px] transition-all duration-1000 ${
            hasTrack ? 'opacity-45' : 'opacity-30'
          }`}
          style={{ background: primaryColors[0] }}
        />
        <div
          className={`orb-2 absolute -bottom-[22%] -right-[10%] h-[72vh] w-[66vw] rounded-full blur-[130px] transition-all duration-1000 ${
            hasTrack ? 'opacity-40' : 'opacity-25'
          }`}
          style={{ background: primaryColors[1] }}
        />
        <div
          className={`orb-3 absolute top-[18%] right-[12%] h-[52vh] w-[48vw] rounded-full blur-[120px] transition-all duration-1000 ${
            hasTrack ? 'opacity-35' : 'opacity-25'
          }`}
          style={{ background: primaryColors[2] }}
        />
        <div
          className={`orb-1 absolute bottom-[12%] left-[18%] h-[44vh] w-[44vw] rounded-full blur-[110px] transition-all duration-1000 ${
            hasTrack ? 'opacity-30' : 'opacity-20'
          }`}
          style={{ background: primaryColors[3] }}
        />
      </div>

      {/* Optional background music video */}
      {showVideoBackground && videoUrl && (
        <video
          ref={videoRef}
          src={videoUrl}
          muted
          playsInline
          className="absolute inset-0 h-full w-full object-cover opacity-28 transition-opacity duration-700"
        />
      )}

      {/* Deep editorial vignette */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, rgba(5,5,6,0.22) 0%, rgba(5,5,6,0.72) 72%, rgba(5,5,6,0.92) 100%)',
        }}
      />

      {/* Fine editorial film grain */}
      <div className="editorial-grain absolute inset-0" />
    </div>
  );
};
