const WORKLET_CODE = `
class AuraSingPitchShifterProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      {
        name: 'pitchFactor',
        defaultValue: 1.0,
        minValue: 0.5,
        maxValue: 2.0,
        automationRate: 'k-rate',
      },
    ];
  }

  constructor() {
    super();
    this.bufSize = 8192;
    this.bufMask = this.bufSize - 1;
    this.winSize = 2048;
    this.buffers = [new Float32Array(this.bufSize), new Float32Array(this.bufSize)];
    this.writeIndex = 0;
    this.phase = 0;
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!input || !output || input.length === 0 || output.length === 0) {
      return true;
    }

    const pitchParam = parameters.pitchFactor;
    const pitchFactor = pitchParam.length > 0 ? pitchParam[0] : 1.0;
    const isBypass = Math.abs(pitchFactor - 1.0) < 0.0005;

    const numChannels = Math.min(2, output.length);
    const frameCount = output[0].length;

    if (isBypass) {
      for (let ch = 0; ch < numChannels; ch++) {
        const inCh = input[ch] || input[0];
        const outCh = output[ch];
        const buf = this.buffers[ch];
        let w = this.writeIndex;
        for (let i = 0; i < frameCount; i++) {
          const s = inCh[i];
          buf[w] = s;
          outCh[i] = s;
          w = (w + 1) & this.bufMask;
        }
      }
      this.writeIndex = (this.writeIndex + frameCount) & this.bufMask;
      return true;
    }

    const phaseStep = (1.0 - pitchFactor) / this.winSize;
    const winSize = this.winSize;
    const mask = this.bufMask;

    for (let i = 0; i < frameCount; i++) {
      this.phase += phaseStep;
      if (this.phase >= 1.0) this.phase -= 1.0;
      if (this.phase < 0.0) this.phase += 1.0;

      const p1 = this.phase;
      const p2 = p1 >= 0.5 ? p1 - 0.5 : p1 + 0.5;

      const d1 = p1 * winSize;
      const d2 = p2 * winSize;

      const g1 = Math.sin(Math.PI * p1);
      const g2 = Math.sin(Math.PI * p2);
      const w1 = g1 * g1;
      const w2 = g2 * g2;

      const w = this.writeIndex;

      for (let ch = 0; ch < numChannels; ch++) {
        const inCh = input[ch] || input[0];
        const buf = this.buffers[ch];
        buf[w] = inCh[i];

        const r1 = w - d1;
        const idx1A = Math.floor(r1) & mask;
        const idx1B = (idx1A + 1) & mask;
        const frac1 = r1 - Math.floor(r1);
        const s1 = buf[idx1A] + (buf[idx1B] - buf[idx1A]) * frac1;

        const r2 = w - d2;
        const idx2A = Math.floor(r2) & mask;
        const idx2B = (idx2A + 1) & mask;
        const frac2 = r2 - Math.floor(r2);
        const s2 = buf[idx2A] + (buf[idx2B] - buf[idx2A]) * frac2;

        output[ch][i] = s1 * w1 + s2 * w2;
      }

      this.writeIndex = (w + 1) & mask;
    }

    return true;
  }
}

registerProcessor('aurasing-pitch-shifter', AuraSingPitchShifterProcessor);
`;

let cachedUrl: string | null = null;

export function getPitchWorkletUrl(): string {
  if (!cachedUrl) {
    const blob = new Blob([WORKLET_CODE], { type: 'application/javascript' });
    cachedUrl = URL.createObjectURL(blob);
  }
  return cachedUrl;
}
