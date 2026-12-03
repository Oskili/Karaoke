import React from 'react';
import * as Popover from '@radix-ui/react-popover';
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
import { EditorialSlider } from './ui/EditorialSlider';
import { EditorialSwitch } from './ui/EditorialSwitch';
import { EditorialTooltip } from './ui/Tooltip';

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
  accentColor?: string;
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
  accentColor,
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
  const hasStems = Boolean(track?.stems?.instrumentalPath && track?.stems?.vocalsPath);
  const isAiRunning = Boolean(aiProgress && aiProgress.pct < 100 && aiProgress.stage !== 'error');
  const toneActive = pitchSemitones !== 0 || tempo !== 1;

  return (
    <div
      className={`relative z-30 transition-opacity duration-500 ${
        idleDimmed ? 'opacity-20 hover:opacity-100' : 'opacity-100'
      }`}
    >
      {/* Visualizer gently anchored above the edge-to-edge transport */}
      <div className="pb-1">
        <AudioVisualizer
          analyser={analyser}
          visible={showVisualizer && Boolean(track)}
          playing={playing}
          accentColor={accentColor}
        />
      </div>

      {/* Edge-to-edge editorial transport strip */}
      <footer className="relative border-t border-white/[0.08] bg-[#060608]/85 backdrop-blur-2xl">
        {/* Integrated hairline scrub bar along top border */}
        <div className="absolute inset-x-0 -top-[6px] z-10">
          <EditorialSlider
            variant="hairline"
            value={Math.min(currentTime, duration || 0)}
            min={0}
            max={Math.max(1, duration)}
            step={0.1}
            disabled={!track}
            accentColor={accentColor}
            ariaLabel="Progreso de canción"
            onValueChange={onSeek}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3">
          {/* Left: Track badge & AI inline trigger */}
          <div className="flex min-w-[210px] max-w-[320px] flex-1 items-center gap-3">
            {track ? (
              <>
                {track.thumbnail ? (
                  <img
                    src={track.thumbnail}
                    alt=""
                    className="h-10 w-10 shrink-0 rounded-md object-cover"
                  />
                ) : (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-white/[0.06]">
                    <Music className="h-4 w-4 text-white/60" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-semibold text-white">{track.title}</div>
                  <div className="mt-0.5 flex items-center gap-2 text-[11px] text-white/50">
                    <span className="truncate">{track.artist}</span>
                    <span className="text-white/25">·</span>
                    <span className={hasStems ? 'font-medium text-emerald-400' : 'text-white/45'}>
                      {hasStems ? 'Estudio IA' : 'DSP'}
                    </span>
                    {!hasStems && (
                      <>
                        <span className="text-white/25">·</span>
                        <button
                          onClick={onRunAiSeparation}
                          disabled={isAiRunning}
                          title="Separar voz e instrumental con IA (se guarda en caché)"
                          className="inline-flex items-center gap-1 font-medium text-white/65 transition hover:text-white disabled:opacity-50"
                        >
                          <Sparkles className="h-3 w-3" />
                          {isAiRunning ? `IA ${aiProgress?.pct ?? 0}%` : 'Separar IA'}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className="text-xs text-white/40">Sin reproducción activa</div>
            )}
          </div>

          {/* Center: Transport + Monospace Timecode */}
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <EditorialTooltip label="Reiniciar / Anterior" side="top">
                <button
                  onClick={onPrev}
                  aria-label="Reiniciar o anterior"
                  className="p-2 text-white/60 transition hover:text-white"
                >
                  <SkipBack className="h-4 w-4" />
                </button>
              </EditorialTooltip>

              <button
                onClick={onTogglePlay}
                disabled={!track}
                aria-label={playing ? 'Pausar' : 'Reproducir'}
                title="Reproducir / Pausar (Espacio)"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-black transition hover:scale-105 active:scale-95 disabled:opacity-35"
              >
                {playing ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="ml-0.5 h-4 w-4 fill-current" />
                )}
              </button>

              <EditorialTooltip label="Siguiente en cola" side="top">
                <button
                  onClick={onNext}
                  aria-label="Siguiente"
                  className="p-2 text-white/60 transition hover:text-white"
                >
                  <SkipForward className="h-4 w-4" />
                </button>
              </EditorialTooltip>
            </div>

            <span className="hidden sm:inline font-mono text-[11px] tabular-nums text-white/45">
              {formatTime(currentTime)} <span className="text-white/25">/</span> {formatTime(duration)}
            </span>
          </div>

          {/* Right: Borderless Vocal Guide + Popover/Toggle Icons */}
          <div className="flex flex-1 items-center justify-end gap-3">
            {/* Inline borderless Vocal Guide */}
            <div
              className="flex items-center gap-2"
              title="Voz guía: 0% quita la voz original, 100% voz completa"
            >
              <Volume2 className="h-3.5 w-3.5 text-white/55" />
              <EditorialSlider
                value={Math.round(vocalGuide * 100)}
                min={0}
                max={100}
                step={1}
                ariaLabel="Voz guía"
                onValueChange={(val) => onVocalGuideChange(val / 100)}
                className="w-20"
              />
              <span className="w-8 font-mono text-[11px] tabular-nums text-white/50">
                {Math.round(vocalGuide * 100)}%
              </span>
            </div>

            <div className="h-4 w-px bg-white/10" />

            <div className="flex items-center gap-1">
              {/* Tone & Tempo Radix Popover */}
              <Popover.Root>
                <EditorialTooltip label="Tono y Velocidad" side="top">
                  <Popover.Trigger asChild>
                    <button
                      aria-label="Tono y Velocidad"
                      className={`relative flex items-center gap-1 p-2 transition ${
                        toneActive ? 'text-white' : 'text-white/45 hover:text-white'
                      }`}
                    >
                      <Sliders className="h-4 w-4" />
                      {pitchSemitones !== 0 && (
                        <span className="font-mono text-[11px] font-semibold">
                          {pitchSemitones > 0 ? `+${pitchSemitones}` : pitchSemitones}
                        </span>
                      )}
                      {toneActive && (
                        <span className="absolute bottom-0.5 left-1/2 h-[3px] w-[3px] -translate-x-1/2 rounded-full bg-white" />
                      )}
                    </button>
                  </Popover.Trigger>
                </EditorialTooltip>
                <Popover.Portal>
                  <Popover.Content
                    side="top"
                    align="end"
                    sideOffset={14}
                    className="z-50 w-72 rounded-xl border border-white/[0.1] bg-[#0b0b0e]/95 p-4 text-white shadow-2xl backdrop-blur-2xl focus:outline-none"
                  >
                    <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
                      <span className="text-[11px] font-semibold uppercase tracking-widest text-white/55">
                        Tono y Velocidad
                      </span>
                      <button
                        onClick={() => {
                          onPitchChange(0);
                          onTempoChange(1);
                        }}
                        className="flex items-center gap-1 text-[11px] font-medium text-white/60 transition hover:text-white"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Restablecer
                      </button>
                    </div>

                    <div className="space-y-4 pt-3.5">
                      <div>
                        <div className="mb-2 flex items-center justify-between text-xs">
                          <span className="text-white/70">Tono (Semitonos)</span>
                          <span className="font-mono font-bold text-white">
                            {pitchSemitones > 0 ? `+${pitchSemitones}` : pitchSemitones}
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <button
                            onClick={() => onPitchChange(Math.max(-6, pitchSemitones - 1))}
                            className="px-1.5 py-0.5 font-mono text-xs text-white/60 transition hover:text-white"
                          >
                            -1
                          </button>
                          <EditorialSlider
                            value={pitchSemitones}
                            min={-6}
                            max={6}
                            step={1}
                            ariaLabel="Semitonos"
                            onValueChange={onPitchChange}
                            className="flex-1"
                          />
                          <button
                            onClick={() => onPitchChange(Math.min(6, pitchSemitones + 1))}
                            className="px-1.5 py-0.5 font-mono text-xs text-white/60 transition hover:text-white"
                          >
                            +1
                          </button>
                        </div>
                      </div>

                      <div className="border-t border-white/[0.08] pt-3.5">
                        <div className="mb-2 flex items-center justify-between text-xs">
                          <span className="text-white/70">Velocidad (Tempo)</span>
                          <span className="font-mono font-bold text-white">{tempo.toFixed(2)}x</span>
                        </div>
                        <EditorialSlider
                          value={tempo}
                          min={0.75}
                          max={1.25}
                          step={0.05}
                          ariaLabel="Velocidad"
                          onValueChange={onTempoChange}
                          className="w-full"
                        />
                      </div>
                    </div>
                  </Popover.Content>
                </Popover.Portal>
              </Popover.Root>

              {/* Mic & Effects Radix Popover */}
              <Popover.Root>
                <EditorialTooltip label="Micrófono y Efectos" side="top">
                  <Popover.Trigger asChild>
                    <button
                      aria-label="Micrófono y Efectos"
                      className={`relative p-2 transition ${
                        micActive ? 'text-white' : 'text-white/45 hover:text-white'
                      }`}
                    >
                      {micActive ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
                      {micActive && (
                        <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      )}
                    </button>
                  </Popover.Trigger>
                </EditorialTooltip>
                <Popover.Portal>
                  <Popover.Content
                    side="top"
                    align="end"
                    sideOffset={14}
                    className="z-50 w-80 rounded-xl border border-white/[0.1] bg-[#0b0b0e]/95 p-4 text-white shadow-2xl backdrop-blur-2xl focus:outline-none"
                  >
                    <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
                      <span className="text-[11px] font-semibold uppercase tracking-widest text-white/55">
                        Micrófono y Efectos
                      </span>
                      <button
                        onClick={onToggleMic}
                        className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                          micActive
                            ? 'bg-emerald-400/20 text-emerald-300'
                            : 'bg-white text-black hover:bg-white/90'
                        }`}
                      >
                        {micActive ? 'Encendido' : 'Encender'}
                      </button>
                    </div>

                    <div className="divide-y divide-white/[0.08] text-xs">
                      {micDevices.length > 0 && (
                        <div className="py-3">
                          <label className="mb-1 block text-[11px] text-white/50">
                            Entrada de audio
                          </label>
                          <select
                            value={selectedMicId}
                            onChange={(e) => onSelectMic(e.target.value)}
                            className="w-full border-b border-white/15 bg-transparent py-1.5 text-xs text-white outline-none focus:border-white"
                          >
                            {micDevices.map((d, idx) => (
                              <option
                                key={d.deviceId || idx}
                                value={d.deviceId}
                                className="bg-[#0b0b0e] text-white"
                              >
                                {d.label || `Micrófono ${idx + 1}`}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      <div className="space-y-3 py-3.5">
                        <div>
                          <div className="mb-1.5 flex justify-between text-white/70">
                            <span>Volumen de retorno</span>
                            <span className="font-mono">{Math.round(micVolume * 100)}%</span>
                          </div>
                          <EditorialSlider
                            value={micVolume}
                            min={0}
                            max={1.4}
                            step={0.05}
                            ariaLabel="Volumen de retorno"
                            onValueChange={onMicVolumeChange}
                            className="w-full"
                          />
                        </div>

                        <div>
                          <div className="mb-1.5 flex justify-between text-white/70">
                            <span>Reverb de estudio</span>
                            <span className="font-mono">{Math.round(reverbAmount * 100)}%</span>
                          </div>
                          <EditorialSlider
                            value={reverbAmount}
                            min={0}
                            max={1}
                            step={0.05}
                            ariaLabel="Reverb de estudio"
                            onValueChange={onReverbChange}
                            className="w-full"
                          />
                        </div>

                        <div>
                          <div className="mb-1.5 flex justify-between text-white/70">
                            <span>Eco vocal</span>
                            <span className="font-mono">{Math.round(echoAmount * 100)}%</span>
                          </div>
                          <EditorialSlider
                            value={echoAmount}
                            min={0}
                            max={0.8}
                            step={0.05}
                            ariaLabel="Eco vocal"
                            onValueChange={onEchoChange}
                            className="w-full"
                          />
                        </div>
                      </div>

                      <div className="space-y-3 pt-3">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <div className="font-medium text-white/85">Escucharme en bocinas</div>
                            <div className="text-[10px] text-amber-300/75">
                              Usa audífonos para evitar acople
                            </div>
                          </div>
                          <EditorialSwitch
                            checked={micMonitor}
                            onCheckedChange={() => onToggleMicMonitor()}
                            ariaLabel="Escucharme en bocinas"
                          />
                        </div>

                        <div className="flex items-center justify-between gap-3">
                          <span className="flex items-center gap-1.5 font-medium text-white/85">
                            <Trophy className="h-3.5 w-3.5 text-white/60" />
                            Puntaje y detector de tono
                          </span>
                          <EditorialSwitch
                            checked={showPitchOverlay}
                            onCheckedChange={() => onTogglePitchOverlay()}
                            ariaLabel="Puntaje y detector de tono"
                          />
                        </div>
                      </div>
                    </div>
                  </Popover.Content>
                </Popover.Portal>
              </Popover.Root>

              <EditorialTooltip label="Visualizador de audio" side="top">
                <button
                  onClick={onToggleVisualizer}
                  aria-label="Visualizador"
                  className={`relative p-2 transition ${
                    showVisualizer ? 'text-white' : 'text-white/45 hover:text-white'
                  }`}
                >
                  <Activity className="h-4 w-4" />
                  {showVisualizer && (
                    <span className="absolute bottom-0.5 left-1/2 h-[3px] w-[3px] -translate-x-1/2 rounded-full bg-white" />
                  )}
                </button>
              </EditorialTooltip>

              <EditorialTooltip label="Video de fondo" side="top">
                <button
                  onClick={onToggleVideoBg}
                  aria-label="Video de fondo"
                  className={`relative p-2 transition ${
                    showVideoBackground ? 'text-white' : 'text-white/45 hover:text-white'
                  }`}
                >
                  <Film className="h-4 w-4" />
                  {showVideoBackground && (
                    <span className="absolute bottom-0.5 left-1/2 h-[3px] w-[3px] -translate-x-1/2 rounded-full bg-white" />
                  )}
                </button>
              </EditorialTooltip>

              <EditorialTooltip label="Cola Fiesta" side="top">
                <button
                  onClick={onToggleQueue}
                  aria-label="Cola Fiesta"
                  className="relative p-2 text-white/45 transition hover:text-white"
                >
                  <ListMusic className="h-4 w-4" />
                  {queueCount > 0 && (
                    <span className="absolute right-0.5 top-0.5 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-white px-1 font-mono text-[9px] font-bold text-black">
                      {queueCount}
                    </span>
                  )}
                </button>
              </EditorialTooltip>

              <EditorialTooltip label="Conectar celulares por QR" side="top">
                <button
                  onClick={onOpenPartyModal}
                  aria-label="Modo Fiesta QR"
                  className="p-2 text-white/45 transition hover:text-white"
                >
                  <QrCode className="h-4 w-4" />
                </button>
              </EditorialTooltip>

              <EditorialTooltip label="Pantalla completa (F11)" side="top">
                <button
                  onClick={onToggleFullscreen}
                  aria-label="Pantalla completa"
                  className="p-2 text-white/45 transition hover:text-white"
                >
                  {isFullscreen ? (
                    <Minimize2 className="h-4 w-4" />
                  ) : (
                    <Maximize2 className="h-4 w-4" />
                  )}
                </button>
              </EditorialTooltip>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};
