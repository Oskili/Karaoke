import { ScoreSummary } from '../types/karaoke';

const NOTE_NAMES_ES = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];

export interface PitchReading {
  frequency: number;
  midi: number;
  noteName: string;
  cents: number;
  rms: number;
  clarity: number;
}

export function midiToNoteName(midi: number): string {
  const rounded = Math.round(midi);
  const note = NOTE_NAMES_ES[((rounded % 12) + 12) % 12];
  const octave = Math.floor(rounded / 12) - 1;
  return `${note}${octave}`;
}

/**
 * YIN fundamental frequency detector for real-time vocal pitch tracking.
 */
export function detectPitchYIN(
  buffer: Float32Array,
  sampleRate: number,
  minRms = 0.014
): PitchReading | null {
  const n = buffer.length;
  let sumSq = 0;
  for (let i = 0; i < n; i++) {
    sumSq += buffer[i] * buffer[i];
  }
  const rms = Math.sqrt(sumSq / n);
  if (rms < minRms) return null;

  const halfN = Math.floor(n / 2);
  const minPeriod = Math.floor(sampleRate / 950); // ~950 Hz max vocal
  const maxPeriod = Math.min(halfN - 2, Math.floor(sampleRate / 70)); // ~70 Hz min vocal
  if (maxPeriod <= minPeriod) return null;

  const diff = new Float32Array(maxPeriod + 1);
  for (let tau = minPeriod; tau <= maxPeriod; tau++) {
    let s = 0;
    for (let i = 0; i < halfN; i++) {
      const d = buffer[i] - buffer[i + tau];
      s += d * d;
    }
    diff[tau] = s;
  }

  const cmndf = new Float32Array(maxPeriod + 1);
  cmndf[0] = 1;
  let runningSum = 0;
  for (let tau = 1; tau <= maxPeriod; tau++) {
    runningSum += diff[tau];
    cmndf[tau] = runningSum > 0 ? (diff[tau] * tau) / runningSum : 1;
  }

  const threshold = 0.16;
  let bestTau = -1;
  for (let tau = minPeriod; tau < maxPeriod; tau++) {
    if (cmndf[tau] < threshold) {
      while (tau + 1 < maxPeriod && cmndf[tau + 1] < cmndf[tau]) {
        tau++;
      }
      bestTau = tau;
      break;
    }
  }

  if (bestTau === -1) return null;

  // Parabolic interpolation
  let refinedTau = bestTau;
  if (bestTau > minPeriod && bestTau < maxPeriod) {
    const s0 = cmndf[bestTau - 1];
    const s1 = cmndf[bestTau];
    const s2 = cmndf[bestTau + 1];
    const denom = 2 * (2 * s1 - s2 - s0);
    if (Math.abs(denom) > 1e-6) {
      refinedTau = bestTau + (s2 - s0) / denom;
    }
  }

  const frequency = sampleRate / refinedTau;
  if (frequency < 70 || frequency > 950) return null;

  const midi = 69 + 12 * Math.log2(frequency / 440);
  const cents = Math.round((midi - Math.round(midi)) * 100);
  return {
    frequency,
    midi,
    noteName: midiToNoteName(midi),
    cents,
    rms,
    clarity: 1 - cmndf[bestTau],
  };
}

export class PitchScorer {
  private totalScore = 0;
  private combo = 0;
  private maxCombo = 0;
  private hitFrames = 0;
  private totalVocalFrames = 0;
  private lastFeedback = '';

  reset() {
    this.totalScore = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.hitFrames = 0;
    this.totalVocalFrames = 0;
    this.lastFeedback = '';
  }

  step(
    micPitch: PitchReading | null,
    refPitch: PitchReading | null,
    isLyricActive: boolean
  ): {
    score: number;
    combo: number;
    multiplier: number;
    feedback: string;
    accuracyPct: number;
  } {
    if (!isLyricActive) {
      return {
        score: Math.round(this.totalScore),
        combo: this.combo,
        multiplier: this.getMultiplier(),
        feedback: '',
        accuracyPct: this.getAccuracyPct(),
      };
    }

    if (refPitch) {
      this.totalVocalFrames++;
    }

    if (micPitch && refPitch) {
      // Octave-invariant distance in semitones (0..6)
      const diffMod = Math.abs((((micPitch.midi - refPitch.midi) % 12) + 12) % 12);
      const semitoneDist = Math.min(diffMod, 12 - diffMod);

      if (semitoneDist <= 0.85) {
        this.hitFrames++;
        this.combo++;
        this.maxCombo = Math.max(this.maxCombo, this.combo);
        const mult = this.getMultiplier();
        this.totalScore = Math.min(100000, this.totalScore + 42 * mult);
        this.lastFeedback = '¡Perfecto!';
      } else if (semitoneDist <= 1.75) {
        this.hitFrames++;
        this.combo++;
        this.maxCombo = Math.max(this.maxCombo, this.combo);
        const mult = this.getMultiplier();
        this.totalScore = Math.min(100000, this.totalScore + 26 * mult);
        this.lastFeedback = '¡Genial!';
      } else if (semitoneDist <= 2.6) {
        this.totalScore = Math.min(100000, this.totalScore + 10);
        this.lastFeedback = 'Bien';
      } else {
        this.combo = 0;
        this.lastFeedback = '';
      }
    } else if (micPitch && !refPitch && micPitch.rms > 0.025) {
      // Singing during active lyric line without strong reference detected
      this.totalVocalFrames++;
      this.hitFrames += 0.6;
      this.combo++;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      this.totalScore = Math.min(100000, this.totalScore + 18 * this.getMultiplier());
      this.lastFeedback = '¡Sigue así!';
    } else if (!micPitch && refPitch) {
      this.combo = Math.max(0, this.combo - 1);
      if (this.combo === 0) this.lastFeedback = '';
    }

    return {
      score: Math.round(this.totalScore),
      combo: this.combo,
      multiplier: this.getMultiplier(),
      feedback: this.lastFeedback,
      accuracyPct: this.getAccuracyPct(),
    };
  }

  private getMultiplier(): number {
    if (this.combo >= 45) return 4;
    if (this.combo >= 25) return 3;
    if (this.combo >= 10) return 2;
    return 1;
  }

  private getAccuracyPct(): number {
    if (this.totalVocalFrames === 0) return 0;
    return Math.min(100, Math.round((this.hitFrames / this.totalVocalFrames) * 100));
  }

  getSummary(): ScoreSummary {
    const accuracyPct = this.getAccuracyPct();
    let grade: ScoreSummary['grade'] = 'C';
    if (accuracyPct >= 82 || this.totalScore >= 60000) grade = 'S';
    else if (accuracyPct >= 64 || this.totalScore >= 35000) grade = 'A';
    else if (accuracyPct >= 40 || this.totalScore >= 15000) grade = 'B';

    return {
      totalScore: Math.round(this.totalScore),
      accuracyPct,
      maxCombo: this.maxCombo,
      grade,
      hitFrames: Math.round(this.hitFrames),
      totalVocalFrames: this.totalVocalFrames,
    };
  }
}

export class MicrophoneEngine {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;

  private dryGain: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private echoSend: GainNode | null = null;
  private monitorGain: GainNode | null = null;

  private micBuffer = new Float32Array(2048);
  private refBuffer = new Float32Array(2048);

  private active = false;
  private volume = 0.85;
  private reverbAmount = 0.28;
  private echoAmount = 0.14;
  private monitorEnabled = false;

  async listInputDevices(): Promise<MediaDeviceInfo[]> {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter((d) => d.kind === 'audioinput');
  }

  isActive(): boolean {
    return this.active;
  }

  async start(audioCtx: AudioContext, deviceId?: string) {
    this.stop();
    this.ctx = audioCtx;
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume();
    }

    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: deviceId ? { exact: deviceId } : undefined,
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });

    this.source = audioCtx.createMediaStreamSource(this.stream);

    const hp = audioCtx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 85;

    const compressor = audioCtx.createDynamicsCompressor();
    compressor.threshold.value = -20;
    compressor.knee.value = 18;
    compressor.ratio.value = 3.5;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.18;

    this.analyser = audioCtx.createAnalyser();
    this.analyser.fftSize = 2048;

    this.source.connect(hp);
    hp.connect(compressor);
    compressor.connect(this.analyser);

    // Monitor + FX bus
    this.monitorGain = audioCtx.createGain();
    this.monitorGain.gain.value = this.monitorEnabled ? this.volume : 0;

    this.dryGain = audioCtx.createGain();
    this.dryGain.gain.value = 0.88;
    compressor.connect(this.dryGain);
    this.dryGain.connect(this.monitorGain);

    // Reverb (procedural stereo impulse)
    this.reverbSend = audioCtx.createGain();
    this.reverbSend.gain.value = this.reverbAmount;
    const convolver = audioCtx.createConvolver();
    convolver.buffer = this.createImpulseResponse(audioCtx, 1.8, 2.8);
    compressor.connect(this.reverbSend);
    this.reverbSend.connect(convolver);
    convolver.connect(this.monitorGain);

    // Echo (260ms slapback/vocal delay)
    this.echoSend = audioCtx.createGain();
    this.echoSend.gain.value = this.echoAmount;
    const delay = audioCtx.createDelay(1.0);
    delay.delayTime.value = 0.26;
    const feedback = audioCtx.createGain();
    feedback.gain.value = 0.26;
    const delayFilter = audioCtx.createBiquadFilter();
    delayFilter.type = 'lowpass';
    delayFilter.frequency.value = 2800;

    compressor.connect(this.echoSend);
    this.echoSend.connect(delay);
    delay.connect(delayFilter);
    delayFilter.connect(feedback);
    feedback.connect(delay);
    delayFilter.connect(this.monitorGain);

    this.monitorGain.connect(audioCtx.destination);
    this.active = true;
  }

  stop() {
    this.active = false;
    try {
      this.source?.disconnect();
      this.monitorGain?.disconnect();
    } catch {
      // Ignore disconnect errors
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.source = null;
    this.analyser = null;
    this.monitorGain = null;
  }

  setVolume(val: number) {
    this.volume = Math.max(0, Math.min(1.5, val));
    if (this.monitorGain && this.ctx) {
      this.monitorGain.gain.setTargetAtTime(
        this.monitorEnabled ? this.volume : 0,
        this.ctx.currentTime,
        0.02
      );
    }
  }

  setReverb(val: number) {
    this.reverbAmount = Math.max(0, Math.min(1, val));
    if (this.reverbSend && this.ctx) {
      this.reverbSend.gain.setTargetAtTime(this.reverbAmount, this.ctx.currentTime, 0.02);
    }
  }

  setEcho(val: number) {
    this.echoAmount = Math.max(0, Math.min(1, val));
    if (this.echoSend && this.ctx) {
      this.echoSend.gain.setTargetAtTime(this.echoAmount, this.ctx.currentTime, 0.02);
    }
  }

  setMonitorEnabled(enabled: boolean) {
    this.monitorEnabled = enabled;
    if (this.monitorGain && this.ctx) {
      this.monitorGain.gain.setTargetAtTime(enabled ? this.volume : 0, this.ctx.currentTime, 0.02);
    }
  }

  readPitch(): PitchReading | null {
    if (!this.active || !this.analyser || !this.ctx) return null;
    this.analyser.getFloatTimeDomainData(this.micBuffer);
    return detectPitchYIN(this.micBuffer, this.ctx.sampleRate, 0.015);
  }

  readReferencePitch(refAnalyser: AnalyserNode | null): PitchReading | null {
    if (!refAnalyser || !this.ctx) return null;
    refAnalyser.getFloatTimeDomainData(this.refBuffer);
    return detectPitchYIN(this.refBuffer, this.ctx.sampleRate, 0.018);
  }

  private createImpulseResponse(ctx: AudioContext, durationSec: number, decay: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        data[i] = (Math.random() * 2 - 1) * env;
      }
    }
    return impulse;
  }
}
