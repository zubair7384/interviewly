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
  /** Streams a suggested answer (milestone 9). */
  answer?(o: { question: string; type: string; recent: { speaker: string; text: string }[]; style?: AnswerStyle; signal: AbortSignal }): AsyncIterable<AnswerChunk>;
  saveAnswer?(a: SavedAnswer): Promise<void>;
  /** Seconds left on the user's hour balance when the session starts (milestone 11). */
  balance?(): Promise<number>;
  /** Mock interviews: the text of question `index`, written into the transcript as the interviewer's line. */
  mockQuestion?(index: number): Promise<string | null>;
  onClosed(): void;
  log(msg: string): void;
}

export type AnswerStyle = 'shorter' | 'longer' | 'star';
export type AnswerChunk =
  | { type: 'start'; provider: string; model: string; tier: 'FAST' | 'STRONG'; costUsd: (u: Usage) => number | null }
  | { type: 'text'; text: string }
  | ({ type: 'usage' } & Usage);
export interface Usage { inputTokens: number; cachedTokens: number; outputTokens: number }
export interface SavedAnswer {
  id: string; utteranceSeq: number | null; tier: 'FAST' | 'STRONG'; model: string; status: 'DONE' | 'CANCELED' | 'FAILED';
  text: string; usage: Usage | null; ttftMs: number | null; costUsd: number | null;
}

export const LIMITS = { answersPerHour: 90, maxConcurrentAnswers: 1 };
const HOUR_MS = 3_600_000;

/** Word overlap between two texts, 0 to 1. */
export function overlap(a: string, b: string) {
  const wa = new Set(a.toLowerCase().match(/[a-z0-9']+/g) ?? []), wb = new Set(b.toLowerCase().match(/[a-z0-9']+/g) ?? []);
  if (!wa.size || !wb.size) return 0;
  let n = 0;
  for (const w of wa) if (wb.has(w)) n++;
  return n / Math.max(wa.size, wb.size);
}

interface RunningAnswer { id: string; seq: number | null; question: string; type: string; ac: AbortController; startedAt: number; questionEndAt: number | null; speculative: boolean }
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
  /** Recent final utterances, for answer context and the "ask now" shortcut. */
  private recent: { seq: number; speaker: 'INTERVIEWER' | 'CANDIDATE'; text: string }[] = [];
  private lastInterviewerPartial = '';
  private running: RunningAnswer | null = null;
  private lastAnswer: { id: string; question: string; type: string; seq: number | null } | null = null;
  private answerStarts: number[] = [];
  private limitNoticeAt = 0;
  /** Answers start automatically when a question is detected; the app can still ask manually. */
  autoAnswer = true;
  /** Balance when metering began, and which usage notices have been sent. */
  private balanceAtStart: number | null = null;
  private usageTimer: NodeJS.Timeout | null = null;
  private usageSent = { w10: false, w2: false, grace: false, lastUpdate: 0 };
  static readonly GRACE_SECONDS = 600;

  constructor(readonly sessionId: string, readonly userId: string, initialUtteranceSeq: number, private readonly deps: LiveSessionDeps, private readonly maxAudioAheadMs = 5000) {
    this.utteranceSeq = initialUtteranceSeq;
  }

  get isEnded() { return this.ended; }
  /** Metered per second, billed per started minute (plan section 9). */
  get billableSeconds() { return Math.ceil(this.meteredMs() / 60_000) * 60; }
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
      case 'mock.question': return void this.onMockQuestion(m.data.index);
      case 'answer.request': {
        const lastQ = [...this.recent].reverse().find((r) => r.speaker === 'INTERVIEWER');
        const question = m.data.text?.trim() || this.lastInterviewerPartial || lastQ?.text || '';
        if (!question) return this.send('error', { code: 'NOTHING_TO_ANSWER', message: 'No question heard yet.', retryable: false });
        const seq = !m.data.text && !this.lastInterviewerPartial && lastQ ? lastQ.seq : null;
        return this.startAnswer({ question, type: detectQuestion(question).type, seq, speculative: false, manual: true });
      }
      case 'answer.cancel':
        if (this.running?.id === m.data.answerId) this.cancelAnswer('user');
        return;
      case 'answer.style':
        if (this.lastAnswer?.id !== m.data.answerId) return this.send('error', { code: 'NOT_FOUND', message: 'That answer can no longer be changed.', retryable: false });
        return this.startAnswer({ question: this.lastAnswer.question, type: this.lastAnswer.type, seq: this.lastAnswer.seq, speculative: false, manual: true, style: m.data.style });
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
    if (this.deps.balance && this.balanceAtStart === null) this.balanceAtStart = await this.deps.balance().catch(() => null);
    if (!this.paused) this.startMeter();
    this.send('session.ready', { remainingSeconds: this.remainingSeconds(), limits: LIMITS, config: { sampleRate: 16_000, maxFrameMs: 100 }, resumed: lastServerSeq !== undefined });
    if (this.balanceAtStart !== null && !this.usageTimer) {
      this.usageTimer = setInterval(() => this.checkUsage(), 1000);
      this.usageTimer.unref();
    }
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
      if (speaker === 'INTERVIEWER') this.lastInterviewerPartial = text;
      if (speaker === 'INTERVIEWER' && !this.speculative.has(channel)) {
        const d = detectQuestion(text);
        if (d.isQuestion && d.confidence >= 0.9 && text.split(/\s+/).length >= 4) {
          const seq = ++this.utteranceSeq;
          this.speculative.set(channel, { seq, text });
          this.send('question.detected', { utteranceSeq: seq, text, type: d.type, confidence: d.confidence, speculative: true });
          // Start answering before the interviewer finishes; replaced if the final wording differs.
          if (this.autoAnswer) this.startAnswer({ question: text, type: d.type, seq, speculative: true });
        }
      }
      return;
    }
    const spec = this.speculative.get(channel);
    this.speculative.delete(channel);
    const seq = spec?.seq ?? ++this.utteranceSeq;
    const d = speaker === 'INTERVIEWER' ? detectQuestion(text) : null;
    if (speaker === 'INTERVIEWER') this.lastInterviewerPartial = '';
    this.recent.push({ seq, speaker, text });
    if (this.recent.length > 8) this.recent.shift();
    this.send('transcript.final', { utteranceSeq: seq, speaker, text, startedMs: e.startMs, endedMs: e.endMs });
    if (d?.isQuestion) {
      this.send('question.detected', { utteranceSeq: seq, text, type: d.type, confidence: d.confidence, speculative: false, uncertain: false });
      const r = this.running;
      if (r && r.seq === seq && overlap(r.question, text) >= 0.6) r.questionEndAt = Date.now(); // the early answer still fits
      else if (this.autoAnswer) this.startAnswer({ question: text, type: d.type, seq, speculative: false, questionEnded: true });
    } else if (spec) {
      this.send('question.retracted', { utteranceSeq: seq });
      if (this.running?.seq === seq) this.cancelAnswer('retracted');
    }
    else if (d?.uncertain) {
      this.send('question.uncertain', { utteranceSeq: seq, text });
      if (this.deps.classify) {
        void this.deps.classify(text).then((c) => {
          if (!c.isQuestion || this.ended) return;
          this.send('question.detected', { utteranceSeq: seq, text, type: c.type, confidence: 0.7, speculative: false, classifiedBy: 'model' });
          if (this.autoAnswer && !this.running) this.startAnswer({ question: text, type: c.type, seq, speculative: false, questionEnded: true });
        }).catch(() => undefined);
      }
    }
    void this.deps.saveUtterance({ seq, speaker, text, startedMs: e.startMs, endedMs: e.endMs, isQuestion: Boolean(d?.isQuestion), confidence: d ? d.confidence : null })
      .catch((err) => this.deps.log(`saving utterance failed: ${(err as Error).message}`));
  }

  private async onMockQuestion(index: number) {
    if (!this.deps.mockQuestion) return this.protocolError('This is not a mock interview.');
    const text = await this.deps.mockQuestion(index);
    if (!text) return this.protocolError('Unknown question.');
    const seq = ++this.utteranceSeq;
    this.recent.push({ seq, speaker: 'INTERVIEWER', text });
    this.send('transcript.final', { utteranceSeq: seq, speaker: 'INTERVIEWER', text, startedMs: 0, endedMs: 0, mockIndex: index });
    void this.deps.saveUtterance({ seq, speaker: 'INTERVIEWER', text, startedMs: 0, endedMs: 0, isQuestion: true, confidence: 1 }).catch((e) => this.deps.log(`saving question failed: ${(e as Error).message}`));
  }

  // ------------------------------------------------------------ answers
  private startAnswer(o: { question: string; type: string; seq: number | null; speculative: boolean; manual?: boolean; style?: AnswerStyle; questionEnded?: boolean }) {
    if (!this.deps.answer) {
      if (o.manual) this.send('error', { code: 'NOT_AVAILABLE', message: 'Suggested answers are not switched on for this server.', retryable: false });
      return;
    }
    const now = Date.now();
    this.answerStarts = this.answerStarts.filter((t) => now - t < HOUR_MS);
    if (this.answerStarts.length >= LIMITS.answersPerHour) {
      // Manual requests are told every time; automatic answers send one notice per hour, not one per question.
      if (o.manual || now - this.limitNoticeAt > HOUR_MS) {
        this.limitNoticeAt = now;
        this.send('error', { code: 'RATE_LIMITED', message: `You have reached ${LIMITS.answersPerHour} answers in the last hour.`, retryable: true });
      }
      return;
    }
    if (this.running) this.cancelAnswer('replaced');
    this.answerStarts.push(now);
    const a: RunningAnswer = { id: randomUUID(), seq: o.seq, question: o.question, type: o.type, ac: new AbortController(), startedAt: now, questionEndAt: o.questionEnded || o.manual ? now : null, speculative: o.speculative };
    this.running = a;
    this.lastAnswer = { id: a.id, question: a.question, type: a.type, seq: a.seq };
    void this.runAnswer(a, o.style);
  }

  private async runAnswer(a: RunningAnswer, style?: AnswerStyle) {
    let text = '', ttft: number | null = null, usage: Usage | null = null;
    let meta: Extract<AnswerChunk, { type: 'start' }> | null = null;
    const recent = this.recent.filter((r) => r.seq !== a.seq).map(({ speaker, text: t }) => ({ speaker, text: t }));
    try {
      for await (const c of this.deps.answer!({ question: a.question, type: a.type, recent, style, signal: a.ac.signal })) {
        if (a.ac.signal.aborted) break;
        if (c.type === 'start') {
          meta = c;
          this.send('answer.start', { answerId: a.id, utteranceSeq: a.seq, tier: c.tier, model: c.model, question: a.question, speculative: a.speculative, style: style ?? null });
        } else if (c.type === 'text') {
          if (ttft === null) ttft = Date.now() - a.startedAt;
          text += c.text;
          this.send('answer.delta', { answerId: a.id, text: c.text });
        } else usage = { inputTokens: c.inputTokens, cachedTokens: c.cachedTokens, outputTokens: c.outputTokens };
      }
      if (a.ac.signal.aborted) throw new Error('canceled');
      // Time from the end of the question (as the server saw it) to the first words.
      const fromQuestionEndMs = ttft !== null && a.questionEndAt !== null ? Math.max(0, a.startedAt + ttft - a.questionEndAt) : null;
      this.send('answer.done', { answerId: a.id, ttftMs: ttft, fromQuestionEndMs, speculative: a.speculative, usage });
      this.saveAnswer(a, meta, 'DONE', text, usage, ttft);
    } catch (e) {
      if (a.ac.signal.aborted) this.saveAnswer(a, meta, 'CANCELED', text, usage, ttft);
      else {
        this.deps.log(`answer failed: ${(e as Error).message}`);
        this.send('answer.error', { answerId: a.id, code: 'AI_UNAVAILABLE', message: 'Could not get a suggested answer. Press the answer shortcut to try again.', retryable: true });
        this.saveAnswer(a, meta, 'FAILED', text, usage, ttft);
      }
    } finally {
      if (this.running === a) this.running = null;
    }
  }

  private cancelAnswer(reason: 'user' | 'replaced' | 'retracted' | 'ended') {
    const a = this.running;
    if (!a) return;
    this.running = null;
    a.ac.abort();
    this.send('answer.canceled', { answerId: a.id, reason });
  }

  private saveAnswer(a: RunningAnswer, meta: Extract<AnswerChunk, { type: 'start' }> | null, status: SavedAnswer['status'], text: string, usage: Usage | null, ttftMs: number | null) {
    if (!this.deps.saveAnswer || !meta) return;
    void this.deps.saveAnswer({ id: a.id, utteranceSeq: a.seq, tier: meta.tier, model: `${meta.provider}/${meta.model}`, status, text, usage, ttftMs, costUsd: usage ? meta.costUsd(usage) : null })
      .catch((e) => this.deps.log(`saving answer failed: ${(e as Error).message}`));
  }

  // ------------------------------------------------------------ hours
  remainingSeconds() { return this.balanceAtStart === null ? null : Math.floor(this.balanceAtStart - this.meteredMs() / 1000); }

  /** Warnings at 10 and 2 minutes, then up to 10 grace minutes; never cuts off mid-answer before grace ends. */
  checkUsage() {
    const left = this.remainingSeconds();
    if (left === null || this.ended) return;
    const now = Date.now();
    if (now - this.usageSent.lastUpdate >= 60_000) { this.usageSent.lastUpdate = now; this.send('usage.update', { remainingSeconds: Math.max(0, left) }); }
    if (left <= 600 && left > 120 && !this.usageSent.w10) { this.usageSent.w10 = true; this.send('usage.warning', { remainingSeconds: left }); }
    if (left <= 120 && left > 0 && !this.usageSent.w2) { this.usageSent.w2 = true; this.usageSent.w10 = true; this.send('usage.warning', { remainingSeconds: left }); }
    if (left <= 0 && !this.usageSent.grace) { this.usageSent.grace = true; this.send('usage.grace', { graceSeconds: LiveSession.GRACE_SECONDS + left }); }
    if (left <= -LiveSession.GRACE_SECONDS && !this.running) void this.end('QUOTA');
  }

  // ------------------------------------------------------------ end
  async end(reason: EndReason, notify = true) {
    if (this.ended) return;
    this.cancelAnswer('ended');
    this.ended = true;
    if (this.usageTimer) clearInterval(this.usageTimer);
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
