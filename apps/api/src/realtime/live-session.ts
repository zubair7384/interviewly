// State of one interview session while it is live. Survives reconnects: the socket can be replaced
// (new ticket, `session.start` with `lastServerSeq`) and missed server events are replayed.
// Protocol: docs/milestone-2/websocket-protocol.md.
import { randomUUID } from 'node:crypto';
import WebSocket from 'ws';
import { CLOSE, ClientMessage, PROTOCOL_VERSION, SPEAKER_BY_CHANNEL, decodeAudioFrame, type Channel, type Envelope } from '@interviewly/contracts';
import type { FailoverSpeechStream, SpeechStatus } from '../speech/failover';
import { detectQuestion } from './question-detector';

export type EndReason = 'USER' | 'QUOTA' | 'REPLACED' | 'IDLE' | 'ERROR' | 'SUSPENDED';

export interface LiveSessionDeps {
  openSpeech(channel: Channel, onEvent: (e: { kind: 'partial' | 'final'; text: string; startMs: number; endMs: number; provider: string }) => void, onStatus: (s: SpeechStatus) => void): FailoverSpeechStream;
  saveUtterance(u: { seq: number; speaker: 'INTERVIEWER' | 'CANDIDATE'; text: string; startedMs: number; endedMs: number; isQuestion: boolean; confidence: number | null }): Promise<void>;
  markActive(provider: string | null): Promise<void>;
  setStatus(status: 'ACTIVE' | 'PAUSED'): Promise<void>;
  finish(billableSeconds: number, reason: EndReason): Promise<void>;
  /** Second-stage check for utterances the rules could not decide (milestone 8). */
  classify?(text: string): Promise<{ isQuestion: boolean; type: string }>;
  onClosed(): void;
  log(msg: string): void;
}

export const LIMITS = { answersPerHour: 90, maxConcurrentAnswers: 1 };
const REPLAY_MS = 5 * 60_000;
const DISCONNECT_END_MS = 2 * 60_000;
const START_TIMEOUT_MS = 10_000;
const BACKPRESSURE_BYTES = 1_048_576;

export class LiveSession {
  private ws: WebSocket | null = null;
  private seq = 0;
  private outbox: Envelope[] = [];
  private speech = new Map<Channel, FailoverSpeechStream>();
  private lastFrameSeq = new Map<Channel, number>();
  private utteranceSeq: number;
  /** Utterance number reserved when a speculative question is raised from partial text, per channel. */
  private speculative = new Map<Channel, { seq: number; text: string }>();
  private paused = false;
  private ended = false;
  private started = false;
  private meterFrom = 0;
  private activeMs = 0;
  /** Per channel: audio received on this connection and when the connection started, to spot clients sending faster than real time. */
  private audioIn = new Map<Channel, number>();
  private connectedAt = 0;
  private disconnectTimer: NodeJS.Timeout | null = null;
  private startTimer: NodeJS.Timeout | null = null;
  private lastProvider: string | null = null;
  privacy: unknown = null;

  constructor(readonly sessionId: string, readonly userId: string, initialUtteranceSeq: number, private readonly deps: LiveSessionDeps, private readonly maxAudioAheadMs = 5000) {
    this.utteranceSeq = initialUtteranceSeq;
  }

  get isEnded() { return this.ended; }
  get billableSeconds() { return Math.ceil(this.meteredMs() / 15_000) * 15; }
  private meteredMs() { return this.activeMs + (this.meterFrom ? Date.now() - this.meterFrom : 0); }

  // ------------------------------------------------------------ socket lifecycle
  /** `early` holds messages that arrived while the gateway was still checking the ticket and session. */
  attach(ws: WebSocket, early: [WebSocket.RawData, boolean][] = []) {
    if (this.ws && this.ws !== ws) this.closeSocket(this.ws, 4000, 'superseded');
    this.ws = ws;
    this.started = false;
    // A reconnecting app may restart its frame numbering and capture clock.
    this.lastFrameSeq.clear();
    this.audioIn.clear();
    this.connectedAt = Date.now();
    if (this.disconnectTimer) { clearTimeout(this.disconnectTimer); this.disconnectTimer = null; }
    this.startTimer = setTimeout(() => { if (!this.started && this.ws === ws) this.closeSocket(ws, CLOSE.PROTOCOL, 'session.start expected'); }, START_TIMEOUT_MS);
    const onMessage = (data: WebSocket.RawData, isBinary: boolean) => {
      if (this.ws !== ws || this.ended) return;
      if (isBinary) this.onAudio(data as Buffer);
      else this.onText(String(data));
    };
    ws.on('message', onMessage);
    for (const [data, isBinary] of early) onMessage(data, isBinary);
    ws.on('close', () => { if (this.ws === ws) this.detach(); });
    ws.on('error', () => undefined);
  }

  private detach() {
    this.ws = null;
    if (this.startTimer) clearTimeout(this.startTimer);
    this.stopMeter();
    if (this.ended) return;
    // Audio during a gap is not replayed; end the session if the app does not return.
    this.disconnectTimer = setTimeout(() => void this.end('IDLE'), DISCONNECT_END_MS);
    this.disconnectTimer.unref();
  }

  /** Another connection for the same account took over. */
  replace() {
    if (this.ws) { this.send('session.ended', { reason: 'REPLACED' }); this.closeSocket(this.ws, CLOSE.REPLACED, 'replaced'); }
    void this.end('REPLACED', false);
  }

  // ------------------------------------------------------------ messages
  private onText(raw: string) {
    let json: unknown;
    try { json = JSON.parse(raw); } catch { return this.protocolError('Messages must be JSON.'); }
    const parsed = ClientMessage.safeParse(json);
    if (!parsed.success) {
      const type = (json as { type?: unknown })?.type;
      // Unknown types are ignored so newer apps work with this server.
      if (typeof type === 'string' && !ClientMessage.options.some((o) => o.shape.type.value === type)) return;
      return this.protocolError(`Invalid ${String(type ?? 'message')}.`);
    }
    const m = parsed.data;
    if (m.type !== 'session.start' && !this.started) return this.protocolError('Send session.start first.');
    switch (m.type) {
      case 'session.start': return void this.onStart(m.data.lastServerSeq);
      case 'ping': return this.send('pong', {});
      case 'session.pause':
        if (!this.paused) { this.paused = true; this.stopMeter(); void this.deps.setStatus('PAUSED'); this.send('session.paused', {}); }
        return;
      case 'session.resume':
        if (this.paused) { this.paused = false; this.startMeter(); void this.deps.setStatus('ACTIVE'); this.send('session.resumed', {}); }
        return;
      case 'session.end': return void this.end('USER');
      case 'audio.vad': return;
      case 'privacy.status': this.privacy = m.data; return;
      case 'answer.request': case 'answer.cancel': case 'answer.style':
        return this.send('error', { code: 'NOT_AVAILABLE', message: 'Suggested answers are not switched on for this server yet.', retryable: false });
    }
  }

  private async onStart(lastServerSeq?: number) {
    const ws = this.ws;
    if (this.startTimer) clearTimeout(this.startTimer);
    if (this.started) return;
    this.started = true;
    if (lastServerSeq !== undefined) {
      for (const e of this.outbox) if (e.seq > lastServerSeq && ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(e));
    }
    await this.deps.markActive(this.lastProvider);
    if (!this.paused) this.startMeter();
    this.send('session.ready', { remainingSeconds: null, limits: LIMITS, config: { sampleRate: 16_000, maxFrameMs: 100 }, resumed: lastServerSeq !== undefined });
  }

  private onAudio(buf: Buffer) {
    if (!this.started || this.paused) return;
    let f;
    try { f = decodeAudioFrame(buf); } catch (e) { return this.protocolError((e as Error).message); }
    // Audio cannot arrive faster than it is spoken, apart from a short catch-up burst after a stall.
    const received = (this.audioIn.get(f.channel) ?? 0) + (f.pcm.length / 16);
    this.audioIn.set(f.channel, received);
    if (received > Date.now() - this.connectedAt + this.maxAudioAheadMs) {
      this.send('error', { code: 'RATE_LIMITED', message: 'Audio is arriving faster than real time.', retryable: true });
      return this.closeSocket(this.ws!, CLOSE.RATE_LIMITED, 'rate limited');
    }
    const last = this.lastFrameSeq.get(f.channel);
    if (last !== undefined && f.seq <= last) return; // duplicate or out of order
    this.lastFrameSeq.set(f.channel, f.seq);
    this.speechFor(f.channel).send(f.pcm, f.captureMs);
  }

  private speechFor(channel: Channel) {
    let s = this.speech.get(channel);
    if (s) return s;
    s = this.deps.openSpeech(channel, (e) => this.onTranscript(channel, e), (st) => {
      this.lastProvider = st.provider;
      if (st.state !== 'ok' || channel === 1) this.send('stt.status', { channel, ...st });
      if (st.state === 'ok' || st.state === 'failover') void this.deps.markActive(st.provider);
    });
    this.speech.set(channel, s);
    void s.start();
    return s;
  }

  private onTranscript(channel: Channel, e: { kind: 'partial' | 'final'; text: string; startMs: number; endMs: number }) {
    const speaker = SPEAKER_BY_CHANNEL[channel];
    const text = e.text.trim();
    if (!text) return;
    if (e.kind === 'partial') {
      this.send('transcript.partial', { speaker, text, startedMs: e.startMs }, true);
      if (speaker === 'INTERVIEWER' && !this.speculative.has(channel)) {
        const d = detectQuestion(text);
        if (d.isQuestion && d.confidence >= 0.9 && text.split(/\s+/).length >= 4) {
          const seq = ++this.utteranceSeq;
          this.speculative.set(channel, { seq, text });
          this.send('question.detected', { utteranceSeq: seq, text, type: d.type, confidence: d.confidence, speculative: true });
        }
      }
      return;
    }
    const spec = this.speculative.get(channel);
    this.speculative.delete(channel);
    const seq = spec?.seq ?? ++this.utteranceSeq;
    const d = speaker === 'INTERVIEWER' ? detectQuestion(text) : null;
    this.send('transcript.final', { utteranceSeq: seq, speaker, text, startedMs: e.startMs, endedMs: e.endMs });
    if (d?.isQuestion) this.send('question.detected', { utteranceSeq: seq, text, type: d.type, confidence: d.confidence, speculative: false, uncertain: false });
    else if (spec) this.send('question.retracted', { utteranceSeq: seq });
    else if (d?.uncertain) {
      this.send('question.uncertain', { utteranceSeq: seq, text });
      if (this.deps.classify) {
        void this.deps.classify(text).then((c) => {
          if (c.isQuestion && !this.ended) this.send('question.detected', { utteranceSeq: seq, text, type: c.type, confidence: 0.7, speculative: false, classifiedBy: 'model' });
        }).catch(() => undefined);
      }
    }
    void this.deps.saveUtterance({ seq, speaker, text, startedMs: e.startMs, endedMs: e.endMs, isQuestion: Boolean(d?.isQuestion), confidence: d ? d.confidence : null })
      .catch((err) => this.deps.log(`saving utterance failed: ${(err as Error).message}`));
  }

  // ------------------------------------------------------------ end
  async end(reason: EndReason, notify = true) {
    if (this.ended) return;
    this.ended = true;
    this.stopMeter();
    if (this.disconnectTimer) clearTimeout(this.disconnectTimer);
    if (this.startTimer) clearTimeout(this.startTimer);
    await Promise.all([...this.speech.values()].map((s) => s.end()));
    this.speech.clear();
    await this.deps.finish(this.billableSeconds, reason).catch((e) => this.deps.log(`finishing session failed: ${(e as Error).message}`));
    if (notify && this.ws) { this.send('session.ended', { reason }); this.closeSocket(this.ws, 1000, 'ended'); }
    this.deps.onClosed();
  }

  // ------------------------------------------------------------ helpers
  private startMeter() { if (!this.meterFrom) this.meterFrom = Date.now(); }
  private stopMeter() { if (this.meterFrom) { this.activeMs += Date.now() - this.meterFrom; this.meterFrom = 0; } }

  private send(type: string, data: unknown, droppable = false) {
    const e: Envelope = { v: PROTOCOL_VERSION, type, id: randomUUID(), sessionId: this.sessionId, seq: ++this.seq, ts: Date.now(), data };
    if (!droppable) {
      this.outbox.push(e);
      const cutoff = Date.now() - REPLAY_MS;
      while (this.outbox.length && this.outbox[0].ts < cutoff) this.outbox.shift();
    }
    const ws = this.ws;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    if (droppable && ws.bufferedAmount > BACKPRESSURE_BYTES) return;
    ws.send(JSON.stringify(e));
  }

  private protocolError(message: string) { this.send('error', { code: 'PROTOCOL', message, retryable: false }); }

  private closeSocket(ws: WebSocket, code: number, reason: string) {
    try { ws.close(code, reason); } catch { /* already closed */ }
    setTimeout(() => { if (ws.readyState !== WebSocket.CLOSED) ws.terminate(); }, 2000).unref();
  }
}
