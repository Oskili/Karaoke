import { getPitchWorkletUrl } from './pitch-worklet';

export interface AudioLoadOptions {
  mediaUrl: string;
  instrumentalUrl?: string;
  vocalsUrl?: string;
}

export class KaraokeAudioEngine {
  private ctx: AudioContext | null = null;
  private primaryEl: HTMLAudioElement;
  private vocalsEl: HTMLAudioElement;

  private primarySource: MediaElementAudioSourceNode | null = null;
  private vocalsSource: MediaElementAudioSourceNode | null = null;

  // Instant DSP nodes
  private dspBusGain: GainNode | null = null;
  private dspBypassGain: GainNode | null = null;
  private dspCancelGain: GainNode | null = null;
  private dspVocalBandGain: GainNode | null = null;

  // AI dual-stem nodes
  private stemsInstGain: GainNode | null = null;
  private stemsVocalsGain: GainNode | null = null;

  // Shared post-mix chain
  private pitchNode: AudioWorkletNode | null = null;
  private masterGain: GainNode | null = null;
  private musicAnalyser: AnalyserNode | null = null;
  private vocalRefAnalyser: AnalyserNode | null = null;

  private isStemsMode = false;
  private vocalGuide = 0.25;
  private pitchSemitones = 0;
  private tempo = 1.0;
  private syncRafId: number | null = null;
  private initialized = false;
  private freqBuf = new Uint8Array(256);
  private lastRawAudioTime = 0;
  private lastPreciseTime = 0;
  private lastPerfNow = 0;

  private onTimeUpdateCb?: (time: number, duration: number) => void;
  private onEndedCb?: () => void;
  private onPlayStateCb?: (playing: boolean) => void;

  constructor() {
    this.primaryEl = new Audio();
    this.primaryEl.crossOrigin = 'anonymous';
    this.primaryEl.preload = 'auto';
    this.primaryEl.preservesPitch = true;

    this.vocalsEl = new Audio();
    this.vocalsEl.crossOrigin = 'anonymous';
    this.vocalsEl.preload = 'auto';
    this.vocalsEl.preservesPitch = true;

    this.primaryEl.addEventListener('timeupdate', () => {
      this.onTimeUpdateCb?.(this.primaryEl.currentTime, this.primaryEl.duration || 0);
    });
    this.primaryEl.addEventListener('loadedmetadata', () => {
      this.onTimeUpdateCb?.(this.primaryEl.currentTime, this.primaryEl.duration || 0);
    });
    this.primaryEl.addEventListener('ended', () => {
      this.stopSyncLoop();
      this.resetClockAnchor(this.primaryEl.currentTime);
      this.onPlayStateCb?.(false);
      this.onEndedCb?.();
    });
    this.primaryEl.addEventListener('play', () => {
      this.resetClockAnchor(this.primaryEl.currentTime);
      this.onPlayStateCb?.(true);
    });
    this.primaryEl.addEventListener('pause', () => {
      this.resetClockAnchor(this.primaryEl.currentTime);
      this.onPlayStateCb?.(false);
    });
    this.primaryEl.addEventListener('seeked', () => {
      this.resetClockAnchor(this.primaryEl.currentTime);
    });
  }

  private resetClockAnchor(audioTime?: number) {
    const t = Math.max(0, audioTime ?? (this.primaryEl.currentTime || 0));
    this.lastRawAudioTime = t;
    this.lastPreciseTime = t;
    this.lastPerfNow = performance.now();
  }

  setCallbacks(cbs: {
    onTimeUpdate?: (time: number, duration: number) => void;
    onEnded?: () => void;
    onPlayState?: (playing: boolean) => void;
  }) {
    this.onTimeUpdateCb = cbs.onTimeUpdate;
    this.onEndedCb = cbs.onEnded;
    this.onPlayStateCb = cbs.onPlayState;
  }

  getAudioContext(): AudioContext | null {
    return this.ctx;
  }

  getVocalRefAnalyser(): AnalyserNode | null {
    return this.vocalRefAnalyser;
  }

  getMusicAnalyser(): AnalyserNode | null {
    return this.musicAnalyser;
  }

  async ensureInitialized() {
    if (this.initialized && this.ctx) {
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      return;
    }

    const ctx = new AudioContext({ latencyHint: 'interactive' });
    this.ctx = ctx;

    try {
      await ctx.audioWorklet.addModule(getPitchWorkletUrl());
      this.pitchNode = new AudioWorkletNode(ctx, 'aurasing-pitch-shifter', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [2],
      });
    } catch {
      this.pitchNode = null;
    }

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = 1.0;

    this.musicAnalyser = ctx.createAnalyser();
    this.musicAnalyser.fftSize = 1024;
    this.musicAnalyser.smoothingTimeConstant = 0.78;

    this.vocalRefAnalyser = ctx.createAnalyser();
    this.vocalRefAnalyser.fftSize = 2048;
    this.vocalRefAnalyser.smoothingTimeConstant = 0.5;

    const mixOut: AudioNode = this.pitchNode ?? this.masterGain;
    if (this.pitchNode) {
      this.pitchNode.connect(this.masterGain);
    }
    this.masterGain.connect(this.musicAnalyser);
    this.musicAnalyser.connect(ctx.destination);

    // Sources
    this.primarySource = ctx.createMediaElementSource(this.primaryEl);
    this.vocalsSource = ctx.createMediaElementSource(this.vocalsEl);

    // === 1) Instant DSP Chain (Mid/Side + 3-band vocal center attenuation) ===
    this.dspBusGain = ctx.createGain();
    this.dspBusGain.gain.value = 1.0;

    this.dspBypassGain = ctx.createGain();
    this.dspCancelGain = ctx.createGain();

    // Direct bypass branch (used when vocalGuide == 1.0 or blended smoothly)
    this.primarySource.connect(this.dspBypassGain);
    this.dspBypassGain.connect(this.dspBusGain);

    // Mid/Side cancellation branch (preserves stereo instruments + sub-bass + top air)
    const splitter = ctx.createChannelSplitter(2);
    this.primarySource.connect(splitter);

    // Side = (L - R) routed to both channels via merger
    const sideGainL = ctx.createGain();
    const sideGainR = ctx.createGain();
    sideGainL.gain.value = 0.75;
    sideGainR.gain.value = -0.75;
    splitter.connect(sideGainL, 0);
    splitter.connect(sideGainR, 1);

    const sideSum = ctx.createGain();
    sideGainL.connect(sideSum);
    sideGainR.connect(sideSum);

    // Mid = (L + R) * 0.5
    const midL = ctx.createGain();
    const midR = ctx.createGain();
    midL.gain.value = 0.5;
    midR.gain.value = 0.5;
    splitter.connect(midL, 0);
    splitter.connect(midR, 1);
    const midSum = ctx.createGain();
    midL.connect(midSum);
    midR.connect(midSum);

    // Sub-bass preserved (< 210 Hz)
    const bassFilter = ctx.createBiquadFilter();
    bassFilter.type = 'lowpass';
    bassFilter.frequency.value = 210;
    bassFilter.Q.value = 0.7;
    midSum.connect(bassFilter);

    // Vocal core band (210 Hz - 4200 Hz)
    const vocalBandLow = ctx.createBiquadFilter();
    vocalBandLow.type = 'highpass';
    vocalBandLow.frequency.value = 210;
    const vocalBandHigh = ctx.createBiquadFilter();
    vocalBandHigh.type = 'lowpass';
    vocalBandHigh.frequency.value = 4200;
    midSum.connect(vocalBandLow);
    vocalBandLow.connect(vocalBandHigh);

    this.dspVocalBandGain = ctx.createGain();
    this.dspVocalBandGain.gain.value = 0.15;
    vocalBandHigh.connect(this.dspVocalBandGain);

    // Connect vocal band to reference analyser when in DSP mode
    vocalBandHigh.connect(this.vocalRefAnalyser);

    // High air (> 4500 Hz) partially kept for hi-hats/cymbals
    const airFilter = ctx.createBiquadFilter();
    airFilter.type = 'highpass';
    airFilter.frequency.value = 4500;
    const airGain = ctx.createGain();
    airGain.gain.value = 0.55;
    midSum.connect(airFilter);
    airFilter.connect(airGain);

    // Recombine to stereo L/R
    const merger = ctx.createChannelMerger(2);
    const invSide = ctx.createGain();
    invSide.gain.value = -1;
    sideSum.connect(invSide);

    // Left = Side + Bass + VocalBand + Air
    sideSum.connect(merger, 0, 0);
    bassFilter.connect(merger, 0, 0);
    this.dspVocalBandGain.connect(merger, 0, 0);
    airGain.connect(merger, 0, 0);

    // Right = -Side + Bass + VocalBand + Air
    invSide.connect(merger, 0, 1);
    bassFilter.connect(merger, 0, 1);
    this.dspVocalBandGain.connect(merger, 0, 1);
    airGain.connect(merger, 0, 1);

    merger.connect(this.dspCancelGain);
    this.dspCancelGain.connect(this.dspBusGain);
    this.dspBusGain.connect(mixOut);

    // === 2) AI Dual Stems Chain ===
    this.stemsInstGain = ctx.createGain();
    this.stemsInstGain.gain.value = 0;
    this.primarySource.connect(this.stemsInstGain);
    this.stemsInstGain.connect(mixOut);

    this.stemsVocalsGain = ctx.createGain();
    this.stemsVocalsGain.gain.value = 0;
    this.vocalsSource.connect(this.stemsVocalsGain);
    this.stemsVocalsGain.connect(mixOut);
    this.vocalsSource.connect(this.vocalRefAnalyser);

    this.initialized = true;
    this.applyRouting();
    this.applyPitch();
  }

  async load(options: AudioLoadOptions) {
    await this.ensureInitialized();
    this.pause();

    const useStems = Boolean(options.instrumentalUrl && options.vocalsUrl);
    this.isStemsMode = useStems;

    if (useStems && options.instrumentalUrl && options.vocalsUrl) {
      this.primaryEl.src = options.instrumentalUrl;
      this.vocalsEl.src = options.vocalsUrl;
      this.primaryEl.load();
      this.vocalsEl.load();
    } else {
      this.primaryEl.src = options.mediaUrl;
      this.vocalsEl.removeAttribute('src');
      this.vocalsEl.load();
      this.primaryEl.load();
    }

    this.primaryEl.playbackRate = this.tempo;
    this.vocalsEl.playbackRate = this.tempo;
    this.resetClockAnchor(0);
    this.applyRouting();
  }

  async upgradeToStems(instrumentalUrl: string, vocalsUrl: string) {
    await this.ensureInitialized();
    const wasPlaying = !this.primaryEl.paused;
    const savedTime = this.primaryEl.currentTime || 0;

    this.primaryEl.pause();
    this.vocalsEl.pause();

    this.isStemsMode = true;
    this.primaryEl.src = instrumentalUrl;
    this.vocalsEl.src = vocalsUrl;
    this.primaryEl.load();
    this.vocalsEl.load();

    await new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        resolve();
      };
      this.primaryEl.addEventListener('canplay', finish, { once: true });
      setTimeout(finish, 1500);
    });

    this.primaryEl.currentTime = savedTime;
    this.vocalsEl.currentTime = savedTime;
    this.primaryEl.playbackRate = this.tempo;
    this.vocalsEl.playbackRate = this.tempo;
    this.resetClockAnchor(savedTime);
    this.applyRouting();

    if (wasPlaying) {
      await this.play();
    }
  }

  private applyRouting() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const vg = Math.max(0, Math.min(1, this.vocalGuide));

    if (this.isStemsMode) {
      this.dspBusGain?.gain.setTargetAtTime(0, now, 0.02);
      this.stemsInstGain?.gain.setTargetAtTime(1, now, 0.02);
      this.stemsVocalsGain?.gain.setTargetAtTime(vg, now, 0.02);
    } else {
      this.stemsInstGain?.gain.setTargetAtTime(0, now, 0.02);
      this.stemsVocalsGain?.gain.setTargetAtTime(0, now, 0.02);
      this.dspBusGain?.gain.setTargetAtTime(1, now, 0.02);
      // Crossfade between vocal-cancelled signal and clean bypass
      this.dspBypassGain?.gain.setTargetAtTime(vg, now, 0.02);
      this.dspCancelGain?.gain.setTargetAtTime(1 - vg, now, 0.02);
      this.dspVocalBandGain?.gain.setTargetAtTime(0.06 + vg * 0.2, now, 0.02);
    }
  }

  private applyPitch() {
    if (!this.ctx || !this.pitchNode) return;
    const factor = Math.pow(2, this.pitchSemitones / 12);
    const param = this.pitchNode.parameters.get('pitchFactor');
    param?.setValueAtTime(factor, this.ctx.currentTime);
  }

  async play() {
    await this.ensureInitialized();
    if (this.isStemsMode) {
      this.vocalsEl.currentTime = this.primaryEl.currentTime;
      await Promise.all([this.primaryEl.play(), this.vocalsEl.play().catch(() => {})]);
      this.resetClockAnchor(this.primaryEl.currentTime);
      this.startSyncLoop();
    } else {
      await this.primaryEl.play();
      this.resetClockAnchor(this.primaryEl.currentTime);
    }
  }

  pause() {
    this.primaryEl.pause();
    this.vocalsEl.pause();
    this.stopSyncLoop();
    this.resetClockAnchor(this.primaryEl.currentTime);
  }

  async togglePlay(): Promise<boolean> {
    if (this.primaryEl.paused) {
      await this.play();
      return true;
    }
    this.pause();
    return false;
  }

  seek(timeSec: number) {
    const safe = Math.max(0, Math.min(timeSec, this.primaryEl.duration || timeSec));
    this.primaryEl.currentTime = safe;
    if (this.isStemsMode) {
      this.vocalsEl.currentTime = safe;
    }
    this.resetClockAnchor(safe);
    this.onTimeUpdateCb?.(safe, this.primaryEl.duration || 0);
  }

  setVocalGuide(val: number) {
    this.vocalGuide = Math.max(0, Math.min(1, val));
    this.applyRouting();
  }

  setPitchSemitones(semitones: number) {
    this.pitchSemitones = Math.max(-6, Math.min(6, Math.round(semitones)));
    this.applyPitch();
  }

  setTempo(rate: number) {
    this.tempo = Math.max(0.75, Math.min(1.25, rate));
    this.primaryEl.playbackRate = this.tempo;
    this.vocalsEl.playbackRate = this.tempo;
    this.resetClockAnchor(this.primaryEl.currentTime);
  }

  getCurrentTime(): number {
    return this.primaryEl.currentTime || 0;
  }

  getPreciseTime(): number {
    const raw = this.primaryEl.currentTime || 0;
    const now = performance.now();
    if (this.primaryEl.paused || this.primaryEl.ended || this.primaryEl.readyState < 2) {
      this.lastRawAudioTime = raw;
      this.lastPreciseTime = raw;
      this.lastPerfNow = now;
      return raw;
    }

    const dt = Math.max(0, Math.min(0.1, (now - this.lastPerfNow) / 1000));
    this.lastPerfNow = now;

    // Snap immediately on external seeks or big jumps
    if (Math.abs(raw - this.lastPreciseTime) > 0.35) {
      this.lastRawAudioTime = raw;
      this.lastPreciseTime = raw;
      return raw;
    }

    let next = this.lastPreciseTime + dt * this.tempo;

    // Gently phase-lock toward hardware audio clock whenever it ticks, without backwards jitter
    if (Math.abs(raw - this.lastRawAudioTime) > 0.0005) {
      this.lastRawAudioTime = raw;
      const err = raw - next;
      next = Math.max(this.lastPreciseTime, next + err * 0.35);
    }

    // Prevent runaway drift if audio buffers/stalls, while allowing smooth interpolation between 150-250ms ticks
    next = Math.min(next, raw + 0.28 * this.tempo);
    this.lastPreciseTime = Math.max(0, next);
    return this.lastPreciseTime;
  }

  getDuration(): number {
    return this.primaryEl.duration || 0;
  }

  isPlaying(): boolean {
    return !this.primaryEl.paused;
  }

  getBassEnergy(): number {
    if (!this.musicAnalyser) return 0;
    this.musicAnalyser.getByteFrequencyData(this.freqBuf);
    let sum = 0;
    const count = 12;
    for (let i = 0; i < count; i++) sum += this.freqBuf[i];
    return sum / (count * 255);
  }

  playApplause() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const duration = 2.4;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(2, bufferSize, ctx.sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < bufferSize; i++) {
        const t = i / ctx.sampleRate;
        const env = Math.sin(Math.min(1, t / 0.25) * (Math.PI / 2)) * Math.exp(-t * 1.15);
        const burst = 0.65 + 0.35 * Math.sin(t * 28 + ch * 1.3);
        data[i] = (Math.random() * 2 - 1) * env * burst * 0.28;
      }
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    filter.Q.value = 0.65;
    src.connect(filter);
    filter.connect(ctx.destination);
    src.start();
  }

  private startSyncLoop() {
    this.stopSyncLoop();
    const tick = () => {
      if (this.isStemsMode && !this.primaryEl.paused) {
        const drift = Math.abs(this.vocalsEl.currentTime - this.primaryEl.currentTime);
        if (drift > 0.035) {
          this.vocalsEl.currentTime = this.primaryEl.currentTime;
        }
      }
      this.syncRafId = requestAnimationFrame(tick);
    };
    this.syncRafId = requestAnimationFrame(tick);
  }

  private stopSyncLoop() {
    if (this.syncRafId !== null) {
      cancelAnimationFrame(this.syncRafId);
      this.syncRafId = null;
    }
  }
}
