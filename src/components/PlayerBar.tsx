import React, { useState } from 'react';
import {
  Activity,
  Film,
  ListMusic,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Music,
  Pause,
  Play,
  QrCode,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sliders,
  Sparkles,
  Trophy,
  Volume2,
} from 'lucide-react';
import { ProgressEvent, Track } from '../types/karaoke';
import { formatTime } from '../utils/lrcParser';
import { AudioVisualizer } from './AudioVisualizer';

interface PlayerBarProps {
  track: Track | null;
  playing: boolean;
  currentTime: number;
  duration: number;
  vocalGuide: number;
  pitchSemitones: number;
  tempo: number;
  micActive: boolean;
  micDevices: MediaDeviceInfo[];
  selectedMicId: string;
  micVolume: number;
  reverbAmount: number;
  echoAmount: number;
  micMonitor: boolean;
  showPitchOverlay: boolean;
  showVideoBackground: boolean;
  showVisualizer: boolean;
  isFullscreen: boolean;
  aiProgress: ProgressEvent | null;
  queueCount: number;
  analyser: AnalyserNode | null;
  idleDimmed: boolean;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (sec: number) => void;
  onVocalGuideChange: (val: number) => void;
  onPitchChange: (semitones: number) => void;
  onTempoChange: (tempo: number) => void;
  onToggleMic: () => void;
  onSelectMic: (deviceId: string) => void;
  onMicVolumeChange: (val: number) => void;
  onReverbChange: (val: number) => void;
  onEchoChange: (val: number) => void;
  onToggleMicMonitor: () => void;
  onTogglePitchOverlay: () => void;
  onToggleVideoBg: () => void;
  onToggleVisualizer: () => void;
  onToggleFullscreen: () => void;
  onRunAiSeparation: () => void;
  onToggleQueue: () => void;
  onOpenPartyModal: () => void;
}

export const PlayerBar: React.FC<PlayerBarProps> = ({
  track,
  playing,
  currentTime,
  duration,
  vocalGuide,
  pitchSemitones,
  tempo,
  micActive,
  micDevices,
  selectedMicId,
  micVolume,
  reverbAmount,
  echoAmount,
  micMonitor,
  showPitchOverlay,
  showVideoBackground,
  showVisualizer,
  isFullscreen,
  aiProgress,
  queueCount,
  analyser,
  idleDimmed,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onVocalGuideChange,
  onPitchChange,
  onTempoChange,
  onToggleMic,
  onSelectMic,
  onMicVolumeChange,
  onReverbChange,
  onEchoChange,
  onToggleMicMonitor,
  onTogglePitchOverlay,
  onToggleVideoBg,
  onToggleVisualizer,
  onToggleFullscreen,
  onRunAiSeparation,
  onToggleQueue,
  onOpenPartyModal,
}) => {
  const [openPopover, setOpenPopover] = useState<'tone' | 'mic' | null>(null);

  const hasStems = Boolean(track?.stems?.instrumentalPath && track?.stems?.vocalsPath);
  const isAiRunning = Boolean(aiProgress && aiProgress.pct < 100 && aiProgress.stage !== 'error');

  return (
    <div
      className={`relative z-30 px-4 pb-4 pt-1 transition-opacity duration-500 ${
        idleDimmed ? 'opacity-20 hover:opacity-100' : 'opacity-100'
      }`}
    >
      {/* Audio Visualizer above dock */}
      <div className="mb-1.5">
        <AudioVisualizer analyser={analyser} visible={showVisualizer && Boolean(track)} playing={playing} />
      </div>

      {/* Popovers */}
      {openPopover === 'tone' && (
        <div className="absolute bottom-28 right-24 z-40 w-72 rounded-2xl border border-white/15 bg-[#12121a]/95 p-4 shadow-2xl backdrop-blur-2xl">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-white/70">
              Tono y Velocidad
            </span>
            <button
              onClick={() => {
                onPitchChange(0);
                onTempoChange(1);
              }}
              className="flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[11px] font-medium text-white/80 hover:bg-white/20"
            >
              <RotateCcw className="h-3 w-3" />
              Restablecer
            </button>
          </div>

          <div className="mb-4">
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="text-white/75">Tono (Semitonos)</span>
              <span className="font-mono font-bold text-[#fa2d6d]">
                {pitchSemitones > 0 ? `+${pitchSemitones}` : pitchSemitones}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => onPitchChange(Math.max(-6, pitchSemitones - 1))}
                className="rounded-lg bg-white/10 px-3 py-1 text-sm font-bold hover:bg-white/20"
              >
                -1
              </button>
              <input
                type="range"
                min={-6}
                max={6}
                step={1}
                value={pitchSemitones}
                onChange={(e) => onPitchChange(Number(e.target.value))}
                className="sing-slider flex-1"
              />
              <button
                onClick={() => onPitchChange(Math.min(6, pitchSemitones + 1))}
                className="rounded-lg bg-white/10 px-3 py-1 text-sm font-bold hover:bg-white/20"
              >
                +1
              </button>
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="text-white/75">Velocidad (Tempo)</span>
              <span className="font-mono font-bold text-white">{tempo.toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min={0.75}
              max={1.25}
              step={0.05}
              value={tempo}
              onChange={(e) => onTempoChange(Number(e.target.value))}
              className="sing-slider w-full"
            />
          </div>
        </div>
      )}

      {openPopover === 'mic' && (
        <div className="absolute bottom-28 right-10 z-40 w-80 rounded-2xl border border-white/15 bg-[#12121a]/95 p-4 shadow-2xl backdrop-blur-2xl">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-white/70">
              Micrófono y Efectos
            </span>
            <button
              onClick={onToggleMic}
              className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                micActive
                  ? 'bg-emerald-500/25 text-emerald-300 ring-1 ring-emerald-400/40'
                  : 'bg-white/10 text-white/75 hover:bg-white/20'
              }`}
            >
              {micActive ? 'Encendido' : 'Apagado'}
            </button>
          </div>

          {micDevices.length > 0 && (
            <div className="mb-3">
              <label className="mb-1 block text-[11px] text-white/60">Entrada de audio</label>
              <select
                value={selectedMicId}
                onChange={(e) => onSelectMic(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-black/50 px-2.5 py-1.5 text-xs text-white outline-none"
              >
                {micDevices.map((d, idx) => (
                  <option key={d.deviceId || idx} value={d.deviceId}>
                    {d.label || `Micrófono ${idx + 1}`}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-3 text-xs">
            <div>
              <div className="mb-1 flex justify-between text-white/75">
                <span>Volumen de retorno</span>
                <span>{Math.round(micVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1.4}
                step={0.05}
                value={micVolume}
                onChange={(e) => onMicVolumeChange(Number(e.target.value))}
                className="sing-slider w-full"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-white/75">
                <span>Reverb de estudio</span>
                <span>{Math.round(reverbAmount * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={reverbAmount}
                onChange={(e) => onReverbChange(Number(e.target.value))}
                className="sing-slider w-full"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-white/75">
                <span>Eco vocal</span>
                <span>{Math.round(echoAmount * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.8}
                step={0.05}
                value={echoAmount}
                onChange={(e) => onEchoChange(Number(e.target.value))}
                className="sing-slider w-full"
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <div>
                <div className="font-medium text-white/85">Escucharme en bocinas</div>
                <div className="text-[10px] text-amber-300/80">Usa audífonos para evitar acople</div>
              </div>
              <button
                onClick={onToggleMicMonitor}
                className={`h-6 w-11 rounded-full p-0.5 transition ${
                  micMonitor ? 'bg-[#fa2d6d]' : 'bg-white/20'
                }`}
              >
                <div
                  className={`h-5 w-5 rounded-full bg-white transition-transform ${
                    micMonitor ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between border-t border-white/10 pt-2">
              <span className="flex items-center gap-1.5 font-medium text-white/85">
                <Trophy className="h-3.5 w-3.5 text-amber-400" />
                Puntaje y detector de tono
              </span>
              <button
                onClick={onTogglePitchOverlay}
                className={`h-6 w-11 rounded-full p-0.5 transition ${
                  showPitchOverlay ? 'bg-emerald-500' : 'bg-white/20'
                }`}
              >
                <div
                  className={`h-5 w-5 rounded-full bg-white transition-transform ${
                    showPitchOverlay ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Frosted Glass Dock */}
      <div className="mx-auto flex max-w-6xl flex-col gap-2 rounded-3xl border border-white/12 bg-black/50 px-5 py-3 shadow-2xl backdrop-blur-2xl">
        {/* Progress Seekbar */}
        <div className="flex items-center gap-3">
          <span className="w-10 text-right font-mono text-[11px] text-white/60">
            {formatTime(currentTime)}
          </span>
          <input
            type="range"
            min={0}
            max={Math.max(1, duration)}
            step={0.1}
            value={Math.min(currentTime, duration || 0)}
            disabled={!track}
            onChange={(e) => onSeek(Number(e.target.value))}
            className="sing-slider flex-1"
          />
          <span className="w-10 font-mono text-[11px] text-white/60">
            {formatTime(duration)}
          </span>
        </div>

        {/* Bottom Row: Info + Transport + Sing Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Track badge & AI button */}
          <div className="flex min-w-[210px] max-w-[300px] items-center gap-3">
            {track ? (
              <>
                {track.thumbnail ? (
                  <img
                    src={track.thumbnail}
                    alt=""
                    className="h-11 w-11 rounded-xl object-cover ring-1 ring-white/15 shrink-0"
                  />
                ) : (
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 shrink-0">
                    <Music className="h-5 w-5 text-white/70" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold text-white">{track.title}</div>
                  <div className="mt-0.5 flex items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        hasStems
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-white/10 text-white/70'
                      }`}
                    >
                      {hasStems ? 'Estudio IA' : 'DSP Instantáneo'}
                    </span>
                    {!hasStems && (
                      <button
                        onClick={onRunAiSeparation}
                        disabled={isAiRunning}
                        title="Separar voz e instrumental con Inteligencia Artificial (se guarda en caché)"
                        className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#fa2d6d]/30 to-[#7c3aed]/30 px-2 py-0.5 text-[10px] font-bold text-pink-200 ring-1 ring-pink-400/30 transition hover:from-[#fa2d6d]/50 hover:to-[#7c3aed]/50 disabled:opacity-60"
                      >
                        <Sparkles className="h-2.5 w-2.5" />
                        {isAiRunning ? `IA ${aiProgress?.pct ?? 0}%` : 'Separar IA'}
                      </button>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className="text-xs text-white/45">Ninguna canción seleccionada</div>
            )}
          </div>

          {/* Center: Transport */}
          <div className="flex items-center gap-3">
            <button
              onClick={onPrev}
              title="Reiniciar / Anterior"
              className="rounded-full p-2 text-white/75 transition hover:bg-white/10 hover:text-white"
            >
              <SkipBack className="h-5 w-5" />
            </button>
            <button
              onClick={onTogglePlay}
              disabled={!track}
              title="Reproducir / Pausar (Espacio)"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-black shadow-lg transition hover:scale-105 active:scale-95 disabled:opacity-40"
            >
              {playing ? (
                <Pause className="h-5 w-5 fill-current" />
              ) : (
                <Play className="ml-0.5 h-5 w-5 fill-current" />
              )}
            </button>
            <button
              onClick={onNext}
              title="Siguiente en cola"
              className="rounded-full p-2 text-white/75 transition hover:bg-white/10 hover:text-white"
            >
              <SkipForward className="h-5 w-5" />
            </button>
          </div>

          {/* Right: Vocal Guide + Tools */}
          <div className="flex items-center gap-2">
            {/* Apple Music Sing Vocal Guide Slider */}
            <div
              className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-3 py-1.5"
              title="Control de Voz Guía: 0% quita la voz original, 100% voz completa"
            >
              <Volume2 className="h-3.5 w-3.5 text-[#fa2d6d]" />
              <span className="hidden xl:inline text-[11px] font-semibold text-white/75">Voz</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(vocalGuide * 100)}
                onChange={(e) => onVocalGuideChange(Number(e.target.value) / 100)}
                className="sing-slider w-20 sm:w-24"
              />
              <span className="w-7 text-right font-mono text-[11px] text-white/75">
                {Math.round(vocalGuide * 100)}%
              </span>
            </div>

            <button
              onClick={() => setOpenPopover(openPopover === 'tone' ? null : 'tone')}
              title="Tono y Velocidad"
              className={`flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-semibold transition ${
                openPopover === 'tone' || pitchSemitones !== 0 || tempo !== 1
                  ? 'bg-[#fa2d6d]/25 text-pink-200 ring-1 ring-pink-400/40'
                  : 'bg-white/5 text-white/75 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Sliders className="h-4 w-4" />
              {pitchSemitones !== 0 && (
                <span className="font-mono text-[11px]">
                  {pitchSemitones > 0 ? `+${pitchSemitones}` : pitchSemitones}
                </span>
              )}
            </button>

            <button
              onClick={() => setOpenPopover(openPopover === 'mic' ? null : 'mic')}
              title="Micrófono y Efectos"
              className={`rounded-xl p-2 transition ${
                micActive
                  ? 'bg-emerald-500/25 text-emerald-300 ring-1 ring-emerald-400/40'
                  : 'bg-white/5 text-white/75 hover:bg-white/10 hover:text-white'
              }`}
            >
              {micActive ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
            </button>

            <button
              onClick={onToggleVisualizer}
              title="Visualizador de audio"
              className={`rounded-xl p-2 transition ${
                showVisualizer ? 'bg-white/15 text-white' : 'bg-white/5 text-white/55 hover:bg-white/10'
              }`}
            >
              <Activity className="h-4 w-4" />
            </button>

            <button
              onClick={onToggleVideoBg}
              title="Video de fondo"
              className={`rounded-xl p-2 transition ${
                showVideoBackground
                  ? 'bg-violet-500/25 text-violet-200 ring-1 ring-violet-400/40'
                  : 'bg-white/5 text-white/55 hover:bg-white/10'
              }`}
            >
              <Film className="h-4 w-4" />
            </button>

            <button
              onClick={onToggleQueue}
              title="Cola del Modo Fiesta"
              className="relative rounded-xl bg-white/5 p-2 text-white/75 transition hover:bg-white/10 hover:text-white"
            >
              <ListMusic className="h-4 w-4" />
              {queueCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#fa2d6d] px-1 text-[10px] font-bold text-white">
                  {queueCount}
                </span>
              )}
            </button>

            <button
              onClick={onOpenPartyModal}
              title="Conectar celulares por QR"
              className="rounded-xl bg-white/5 p-2 text-white/75 transition hover:bg-white/10 hover:text-white"
            >
              <QrCode className="h-4 w-4" />
            </button>

            <button
              onClick={onToggleFullscreen}
              title="Pantalla completa (F11)"
              className="rounded-xl bg-white/5 p-2 text-white/75 transition hover:bg-white/10 hover:text-white"
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
