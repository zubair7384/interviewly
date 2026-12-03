// One logical speech stream per audio channel, backed by a list of providers in priority order.
// Switches provider when the current one reports an error, closes, or stalls (speech audio sent but
// no transcript for `stallMs`). The last few seconds of audio are kept and replayed into the new
// provider so words spoken during the switch are not lost. Provider times are mapped back to the
// client's capture clock, which keeps running through pauses in the audio.
import { rms } from '@interviewly/contracts';
import { msOf, type SpeechEvent, type SpeechProvider, type SpeechStream } from './types';

export type SpeechStatus = { provider: string; state: 'ok' | 'failover' | 'down'; reason?: string; switchMs?: number };
export interface FailoverOptions {
  ref: string;
  language: string;
  channel: 1 | 2;
  stallMs: number;
  bufferMs?: number;
  /** Speech audio required since the last transcript before a silence counts as a stall. */
  minStallSpeechMs?: number;
  retryDownMs?: number;
  onEvent: (e: Exclude<SpeechEvent, { kind: 'error' }> & { provider: string }) => void;
  onStatus: (s: SpeechStatus) => void;
  log?: (msg: string) => void;
}

type Frame = { pcm: Int16Array; captureMs: number; sentMs: number };

export class FailoverSpeechStream {
  private idx = -1;
  private stream: SpeechStream | null = null;
  private generation = 0;
  private opening = false;
  private closed = false;
  private ring: Frame[] = [];
  private sentMs = 0;            // audio ms sent through this logical stream
  private streamBaseMs = 0;      // sentMs at which the current provider stream started (after replay start)
  private timeMap: [number, number][] = []; // [sentMs, captureMs] at frame starts, for mapping provider times
  private speechSinceEvent = 0;
  private finalizedToSentMs = 0;  // audio up to here is already in a final transcript; never replayed
  private firstUnansweredSpeechAt = 0;
  private failoverStartedAt = 0;
  private watchdog: NodeJS.Timeout;
  private downTimer: NodeJS.Timeout | null = null;
  readonly switches: SpeechStatus[] = [];

  constructor(private readonly providers: SpeechProvider[], private readonly o: FailoverOptions) {
    if (!providers.length) throw new Error('No speech providers configured.');
    this.watchdog = setInterval(() => this.checkStall(), 100);
    this.watchdog.unref();
  }

  get provider() { return this.idx >= 0 ? this.providers[this.idx].name : 'none'; }

  async start() { await this.switchTo(0, 'start'); }

  send(pcm: Int16Array, captureMs: number) {
    if (this.closed) return;
    const f: Frame = { pcm, captureMs, sentMs: this.sentMs };
    this.timeMap.push([this.sentMs, captureMs]);
    if (this.timeMap.length > 20_000) this.timeMap.splice(0, 5_000);
    this.sentMs += msOf(pcm.length);
    this.ring.push(f);
    const keep = this.o.bufferMs ?? 5000;
    while (this.ring.length && this.sentMs - this.ring[0].sentMs > keep) this.ring.shift();
    if (rms(pcm) > 0.02) {
      this.speechSinceEvent += msOf(pcm.length);
      if (!this.firstUnansweredSpeechAt) this.firstUnansweredSpeechAt = Date.now();
    }
    if (this.stream && !this.opening) this.stream.send(pcm);
  }

  async end() {
    this.closed = true;
    clearInterval(this.watchdog);
    if (this.downTimer) clearTimeout(this.downTimer);
    const s = this.stream;
    this.stream = null;
    await s?.end().catch(() => undefined);
  }

  private checkStall() {
    if (this.closed || this.opening || !this.stream) return;
    const minSpeech = this.o.minStallSpeechMs ?? 800;
    if (this.firstUnansweredSpeechAt && this.speechSinceEvent >= minSpeech && Date.now() - this.firstUnansweredSpeechAt > this.o.stallMs) {
      void this.failover(`no transcript for ${this.o.stallMs} ms`);
    }
  }

  private async failover(reason: string) {
    if (this.closed || this.opening) return;
    this.failoverStartedAt = Date.now();
    this.o.log?.(`speech ${this.o.ref} ch${this.o.channel}: ${this.provider} failed (${reason})`);
    await this.switchTo((this.idx + 1) % this.providers.length, reason);
  }

  /** Opens provider `start`, trying the following ones in turn; replays buffered audio into it. */
  private async switchTo(start: number, reason: string) {
    this.opening = true;
    const gen = ++this.generation;
    const old = this.stream;
    this.stream = null;
    void old?.end().catch(() => undefined);
    for (let n = 0; n < this.providers.length && !this.closed; n++) {
      const i = (start + n) % this.providers.length;
      const p = this.providers[i];
      try {
        const s = await p.open({ ref: this.o.ref, language: this.o.language, channel: this.o.channel });
        if (this.closed || gen !== this.generation) { void s.end(); return; }
        this.idx = i;
        this.stream = s;
        // Replay buffered audio not yet covered by a final transcript: audio that arrived while connecting,
        // and on failover what was said while switching. Skipping finalised audio avoids duplicate lines.
        const replay = this.ring.filter((f) => f.sentMs + msOf(f.pcm.length) > this.finalizedToSentMs);
        this.streamBaseMs = replay.length ? replay[0].sentMs : this.sentMs;
        s.onEvent((e) => this.onProviderEvent(gen, p.name, e));
        for (const f of replay) s.send(f.pcm);
        this.speechSinceEvent = 0;
        this.firstUnansweredSpeechAt = 0;
        this.opening = false;
        const st: SpeechStatus = reason === 'start'
          ? { provider: p.name, state: 'ok' }
          : { provider: p.name, state: 'failover', reason, switchMs: Date.now() - (this.failoverStartedAt || Date.now()) };
        if (reason !== 'start') this.switches.push(st);
        this.o.onStatus(st);
        return;
      } catch (e) {
        this.o.log?.(`speech ${this.o.ref} ch${this.o.channel}: ${p.name} unavailable (${(e as Error).message})`);
      }
    }
    if (this.closed) return;
    // Every provider failed to open: report and retry; audio keeps filling the ring buffer.
    this.opening = false;
    this.o.onStatus({ provider: 'none', state: 'down', reason: 'All speech providers are unavailable.' });
    this.downTimer = setTimeout(() => { this.downTimer = null; if (!this.stream && !this.closed) void this.switchTo(0, 'retry'); }, this.o.retryDownMs ?? 3000);
    this.downTimer.unref();
  }

  private onProviderEvent(gen: number, provider: string, e: SpeechEvent) {
    if (gen !== this.generation || this.closed) return;
    if (e.kind === 'error') { void this.failover(e.message); return; }
    this.speechSinceEvent = 0;
    this.firstUnansweredSpeechAt = 0;
    if (e.kind === 'final') this.finalizedToSentMs = Math.max(this.finalizedToSentMs, this.streamBaseMs + e.endMs);
    this.o.onEvent({ ...e, startMs: this.toCapture(e.startMs), endMs: this.toCapture(e.endMs), provider });
  }

  /** Maps a provider timestamp (ms of audio it received) to the client's capture clock. */
  private toCapture(providerMs: number) {
    const sent = this.streamBaseMs + providerMs;
    const m = this.timeMap;
    if (!m.length) return Math.round(sent);
    let lo = 0, hi = m.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (m[mid][0] <= sent) lo = mid; else hi = mid - 1; }
    const [s0, c0] = m[lo];
    return Math.round(c0 + Math.max(0, sent - s0));
  }
}
