// Audio processing for the capture window, kept free of browser APIs so it can be unit tested.
// Frames are 16 kHz mono. Voice activity detection decides which frames are sent: speech, a short
// lead-in before it (so first syllables are not clipped) and a tail after it (so the speech provider
// can detect the end of the sentence). Long silences are not sent, which saves bandwidth and cost.

export const RATE = 16_000;
export const FRAME_MS = 40;
export const FRAME_SAMPLES = (RATE / 1000) * FRAME_MS; // 640

export function floatToPcm16(f: Float32Array): Int16Array {
  const out = new Int16Array(f.length);
  for (let i = 0; i < f.length; i++) {
    const s = Math.max(-1, Math.min(1, f[i]));
    out[i] = s < 0 ? Math.round(s * 32768) : Math.round(s * 32767);
  }
  return out;
}

export function rms(pcm: Int16Array): number {
  if (!pcm.length) return 0;
  let sum = 0;
  for (let i = 0; i < pcm.length; i++) { const s = pcm[i] / 32768; sum += s * s; }
  return Math.sqrt(sum / pcm.length);
}

/** Collects worklet blocks (any size) into fixed 40 ms frames. */
export class FrameBatcher {
  private buf = new Int16Array(FRAME_SAMPLES);
  private fill = 0;
  constructor(private readonly onFrame: (pcm: Int16Array) => void) {}
  push(pcm: Int16Array) {
    let i = 0;
    while (i < pcm.length) {
      const n = Math.min(FRAME_SAMPLES - this.fill, pcm.length - i);
      this.buf.set(pcm.subarray(i, i + n), this.fill);
      this.fill += n; i += n;
      if (this.fill === FRAME_SAMPLES) { this.onFrame(this.buf); this.buf = new Int16Array(FRAME_SAMPLES); this.fill = 0; }
    }
  }
}

export interface VadOptions {
  /** Minimum level counted as speech, whatever the noise floor. */
  minLevel?: number;
  /** Speech must be this many times louder than the tracked noise floor. */
  ratio?: number;
  /** Frames kept and sent before detected speech. */
  prerollFrames?: number;
  /** Keep sending this long after the last speech frame. */
  hangoverMs?: number;
}

export type VadOutput = { send: { pcm: Int16Array; captureMs: number }[]; change?: 'speech' | 'silence'; level: number };

/**
 * Energy-based voice activity detection with an adaptive noise floor. Feed every 40 ms frame in capture
 * order; the capture clock advances for every frame, sent or not, so server timestamps stay aligned.
 */
export class Vad {
  private floor = 0.004;
  /** Frame levels over the last 5 seconds. The noise floor is their minimum: speech has gaps between
   *  words, so the minimum follows the room noise, and a steady fan or hum stops counting as speech. */
  private levels: number[] = new Array(125).fill(0.004);
  private active = false;
  private lastSpeechMs = -Infinity;
  private clockMs = 0;
  private preroll: { pcm: Int16Array; captureMs: number }[] = [];
  private readonly o: Required<VadOptions>;
  constructor(o: VadOptions = {}) {
    this.o = { minLevel: 0.012, ratio: 3, prerollFrames: 8, hangoverMs: 1200, ...o };
  }
  get speaking() { return this.active; }
  get noiseFloor() { return this.floor; }

  push(pcm: Int16Array): VadOutput {
    const captureMs = this.clockMs;
    this.clockMs += (pcm.length / RATE) * 1000;
    const level = rms(pcm);
    this.levels.push(level);
    this.levels.shift();
    let min = Infinity;
    for (const l of this.levels) if (l < min) min = l;
    this.floor = Math.max(0.001, min);
    const isSpeech = level > Math.max(this.o.minLevel, this.floor * this.o.ratio);
    const frame = { pcm, captureMs };
    if (isSpeech) this.lastSpeechMs = captureMs;
    if (!this.active) {
      if (isSpeech) {
        this.active = true;
        const send = [...this.preroll, frame];
        this.preroll = [];
        return { send, change: 'speech', level };
      }
      this.preroll.push(frame);
      if (this.preroll.length > this.o.prerollFrames) this.preroll.shift();
      return { send: [], level };
    }
    if (captureMs - this.lastSpeechMs > this.o.hangoverMs) {
      this.active = false;
      this.preroll = [frame];
      return { send: [], change: 'silence', level };
    }
    return { send: [frame], level };
  }
}
