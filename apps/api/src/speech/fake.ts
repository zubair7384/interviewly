// Offline provider for development and tests. Detects speech by energy in the real audio, emits partials
// while speech lasts and a scripted final line after a pause, like a real provider's endpointing.
// Fault options let tests simulate a provider that errors, stalls or cannot connect.
import { rms } from '@interviewly/contracts';
import { Emitter, msOf, type SpeechOpenOptions, type SpeechProvider, type SpeechStream } from './types';

export const DEFAULT_FAKE_SCRIPT = [
  'Tell me about a time you handled a production incident under pressure.',
  'Thanks, that makes sense.',
  'Why did you choose Postgres, and how did you migrate without downtime?',
  'How would you improve the performance of a slow React page?',
];

export interface FakeFaults {
  /** Reject open(). */
  openFails?: boolean;
  /** Emit an error event after this many frames. */
  errorAfterFrames?: number;
  /** Stop emitting anything after this many frames, without an error (a silent stall). */
  stallAfterFrames?: number;
  /** Delay before open() resolves. */
  openDelayMs?: number;
}

export class FakeSpeechProvider implements SpeechProvider {
  readonly opened: FakeSpeechStream[] = [];
  constructor(readonly name = 'fake', private readonly script = DEFAULT_FAKE_SCRIPT, private readonly faults: FakeFaults = {}, private readonly opts = { silenceMs: 500, finalDelayMs: 80 }) {}
  async open(o: SpeechOpenOptions): Promise<SpeechStream> {
    if (this.faults.openDelayMs) await new Promise((r) => setTimeout(r, this.faults.openDelayMs));
    if (this.faults.openFails) throw new Error(`${this.name}: connection refused`);
    const s = new FakeSpeechStream(o.channel === 2 ? ['I would start by measuring where the time goes.'] : this.script, this.faults, this.opts);
    this.opened.push(s);
    return s;
  }
}

export class FakeSpeechStream extends Emitter implements SpeechStream {
  frames = 0;
  receivedMs = 0;
  ended = false;
  private speechStart = -1;
  private lastSpeech = -1;
  private nextPartialAt = 0;
  private line = 0;
  private timers = new Set<NodeJS.Timeout>();
  constructor(private readonly script: string[], private readonly faults: FakeFaults, private readonly opts: { silenceMs: number; finalDelayMs: number }) { super(); }

  send(pcm: Int16Array) {
    if (this.ended) return;
    this.frames++;
    const now = this.receivedMs;
    this.receivedMs += msOf(pcm.length);
    if (this.faults.errorAfterFrames !== undefined && this.frames === this.faults.errorAfterFrames) { this.emit({ kind: 'error', message: 'fake provider failure' }); return; }
    if (this.faults.stallAfterFrames !== undefined && this.frames >= this.faults.stallAfterFrames) return;
    const speaking = rms(pcm) > 0.02;
    if (speaking) {
      if (this.speechStart < 0) { this.speechStart = now; this.nextPartialAt = now + 300; }
      this.lastSpeech = this.receivedMs;
      if (now >= this.nextPartialAt) {
        const words = this.current().split(' ');
        const share = Math.min(0.9, (now - this.speechStart) / 2000);
        this.emit({ kind: 'partial', text: words.slice(0, Math.max(1, Math.ceil(words.length * share))).join(' '), startMs: this.speechStart, endMs: now });
        this.nextPartialAt = now + 300;
      }
    } else if (this.speechStart >= 0 && this.receivedMs - this.lastSpeech >= this.opts.silenceMs) {
      const e = { kind: 'final' as const, text: this.current(), startMs: this.speechStart, endMs: this.lastSpeech };
      this.speechStart = -1;
      this.line++;
      const t = setTimeout(() => { this.timers.delete(t); if (!this.ended) this.emit(e); }, this.opts.finalDelayMs);
      this.timers.add(t);
    }
  }
  private current() { return this.script[this.line % this.script.length]; }
  async end() { this.ended = true; for (const t of this.timers) clearTimeout(t); this.timers.clear(); }
}
