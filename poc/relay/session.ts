// One live session: routes audio to speech-to-text per channel, detects questions on the interviewer
// channel, streams answers, and measures timing. Protocol: docs/milestone-2/websocket-protocol.md.
import type WebSocket from 'ws';
import { CHANNEL, decodeAudioFrame, envelope, rms } from '../shared/protocol.mjs';
import { detectQuestion } from '../shared/question-detector.mjs';
import type { SttProvider, SttStream, SttEvent } from './stt.ts';
import type { LlmProvider } from './llm.ts';
import { answerMessages, classifierMessages, type Profile, type Turn } from './prompt.ts';

export interface SessionDeps {
  stt: SttProvider;
  llm: LlmProvider;
  classifier: LlmProvider;
  profile: Profile;
  limits: { answersPerHour: number; speculativeStableMs: number };
  log?: (msg: string) => void;
}

export interface AnswerMetrics {
  answerId: string;
  speculative: boolean;
  modelTtftMs: number | null;
  finalToFirstTokenMs: number | null;
  speechEndToFirstTokenMs: number | null;
}

interface Running {
  id: string;
  ctrl: AbortController;
  question: string;
  speculative: boolean;
  startedAt: number;
  firstTokenAt: number | null;
  finalAt: number | null;
  speechEndAt: number | null;
}

const words = (s: string) => new Set(s.toLowerCase().replace(/[^a-z0-9' ]/g, ' ').split(/\s+/).filter(Boolean));
function similar(a: string, b: string) {
  const A = words(a), B = words(b);
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  return inter / Math.max(1, new Set([...A, ...B]).size);
}

let sessionCounter = 0;

export class Session {
  readonly id = `ses_${Date.now().toString(36)}_${++sessionCounter}`;
  private seq = 0;
  private streams = new Map<number, Promise<SttStream>>();
  private offsets = new Map<number, number>();
  private turns: Turn[] = [];
  private running: Running | null = null;
  private answersThisHour = 0;
  private hourStart = Date.now();
  private partial = { text: '', timer: null as NodeJS.Timeout | null };
  // Speculative answers that finished before the final transcript arrived, kept briefly so the
  // final can be matched to them (no duplicate answer) and their timing completed.
  private recentSpeculative: { question: string; firstTokenAt: number | null; metrics: AnswerMetrics; at: number }[] = [];
  readonly metrics: AnswerMetrics[] = [];
  // Diagnostics: frames and peak level per channel, logged every 5 seconds (local log only).
  private audioStats = new Map<number, { frames: number; peak: number }>();
  private statsTimer: NodeJS.Timeout | null = null;
  private log(msg: string) { this.deps.log?.(`${this.id} ${msg}`); }

  private ws: WebSocket;
  private deps: SessionDeps;
  constructor(ws: WebSocket, deps: SessionDeps) { this.ws = ws; this.deps = deps; }

  private send(type: string, data: object) {
    if (this.ws.readyState === 1) this.ws.send(JSON.stringify(envelope(type, data, { sessionId: this.id, seq: ++this.seq })));
  }

  start(clientVersion: string) {
    this.send('session.ready', { remainingSeconds: 6 * 3600 + 40 * 60, limits: { answersPerHour: this.deps.limits.answersPerHour, maxConcurrentAnswers: 1 }, stt: this.deps.stt.name, llm: `${this.deps.llm.name}:${this.deps.llm.model}`, clientVersion });
  }

  handleBinary(buf: Buffer) {
    let frame;
    try { frame = decodeAudioFrame(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)); }
    catch (e) { this.send('error', { code: 'BAD_FRAME', message: String((e as Error).message), retryable: false }); return; }
    if (!this.offsets.has(frame.channel)) this.offsets.set(frame.channel, Date.now() - frame.captureMs);
    const st = this.audioStats.get(frame.channel) ?? { frames: 0, peak: 0 };
    st.frames++; st.peak = Math.max(st.peak, rms(frame.pcm));
    this.audioStats.set(frame.channel, st);
    if (!this.statsTimer) this.statsTimer = setInterval(() => {
      const part = (ch: number, name: string) => { const s = this.audioStats.get(ch); return `${name} ${s ? `${s.frames} frames, peak ${s.peak.toFixed(3)}` : 'no frames'}`; };
      this.log(`audio last 5 s: ${part(CHANNEL.SYSTEM, 'interviewer')}; ${part(CHANNEL.MIC, 'you')}`);
      this.audioStats.clear();
    }, 5000);
    this.stream(frame.channel).then((s) => s.send(frame.pcm)).catch(() => {});
  }

  private stream(channel: number) {
    let s = this.streams.get(channel);
    if (!s) {
      s = this.deps.stt.open({ channel, clientRef: `${this.id}:${channel}` }).then((st) => {
        st.onEvent((e) => this.onStt(channel, e));
        return st;
      });
      s.catch((e) => { this.log(`speech connect error: ${String(e.message ?? e)}`); this.send('stt.status', { state: 'error', message: String(e.message ?? e) }); });
      this.streams.set(channel, s);
    }
    return s;
  }

  private onStt(channel: number, e: SttEvent) {
    const speaker = channel === CHANNEL.SYSTEM ? 'INTERVIEWER' : 'CANDIDATE';
    if (e.kind === 'error') { this.log(`speech error (${speaker}): ${e.message}`); this.send('stt.status', { state: 'error', message: e.message }); return; }
    if (e.kind === 'partial') {
      this.send('transcript.partial', { speaker, text: e.text, startedMs: e.startMs });
      if (channel === CHANNEL.SYSTEM) this.maybeSpeculate(e.text);
      return;
    }
    this.log(`heard ${speaker.toLowerCase()}: ${e.text.slice(0, 120)}`);
    this.send('transcript.final', { speaker, text: e.text, startedMs: e.startMs, endedMs: e.endMs });
    this.turns.push({ speaker: channel === CHANNEL.SYSTEM ? 'interviewer' : 'candidate', text: e.text });
    if (channel === CHANNEL.SYSTEM) this.onInterviewerFinal(e.text, (this.offsets.get(channel) ?? Date.now()) + e.endMs);
  }

  private maybeSpeculate(text: string) {
    if (this.partial.timer) clearTimeout(this.partial.timer);
    this.partial.text = text;
    const d = detectQuestion(text);
    const wordCount = text.split(/\s+/).filter(Boolean).length;
    // Only speculate on a substantial partial: a fragment like "Tell me" is not yet the question.
    const confident = d.isQuestion && (d.confidence >= 0.9 || (d.confidence >= 0.85 && wordCount >= 6));
    if (this.running || !confident || wordCount < 4) return;
    this.partial.timer = setTimeout(() => {
      if (this.partial.text === text && !this.running) {
        this.send('question.detected', { text, type: d.type, confidence: d.confidence, speculative: true });
        void this.answer(text, d.type, true);
      }
    }, this.deps.limits.speculativeStableMs);
  }

  private async onInterviewerFinal(text: string, speechEndAt: number) {
    if (this.partial.timer) clearTimeout(this.partial.timer);
    const finalAt = Date.now();
    const d = detectQuestion(text);
    const r = this.running;
    if (r && r.speculative && r.finalAt === null) {
      if (d.isQuestion && similar(r.question, text) >= 0.6) {
        r.finalAt = finalAt; r.speechEndAt = speechEndAt;
        return; // keep the speculative answer
      }
      r.ctrl.abort();
      this.send('question.retracted', { answerId: r.id });
      this.running = null;
    }
    this.recentSpeculative = this.recentSpeculative.filter((s) => finalAt - s.at < 10_000);
    const matched = this.recentSpeculative.find((s) => similar(s.question, text) >= 0.6);
    if (matched && d.isQuestion) {
      const m = matched.metrics;
      if (matched.firstTokenAt !== null) {
        m.finalToFirstTokenMs = matched.firstTokenAt - finalAt;
        m.speechEndToFirstTokenMs = matched.firstTokenAt - speechEndAt;
      }
      this.recentSpeculative = this.recentSpeculative.filter((s) => s !== matched);
      this.send('answer.timing', { answerId: m.answerId, metrics: m });
      return; // already answered speculatively
    }
    let isQuestion = d.isQuestion;
    if (!isQuestion && d.uncertain) isQuestion = await this.classify(text);
    if (!isQuestion) { this.log('not a question, no answer'); return; }
    this.log(`question (${d.type}), answering`);
    this.send('question.detected', { text, type: d.type, confidence: d.confidence, speculative: false });
    void this.answer(text, d.type, false, { finalAt, speechEndAt });
  }

  private async classify(text: string) {
    try {
      let out = '';
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 1500);
      for await (const d of this.deps.classifier.stream(classifierMessages(text), ctrl.signal, { maxTokens: 2 })) out += d;
      clearTimeout(t);
      return /^\s*yes/i.test(out);
    } catch { return false; }
  }

  async requestAnswer(text?: string) {
    const last = text ?? [...this.turns].reverse().find((t) => t.speaker === 'interviewer')?.text;
    if (!last) { this.send('error', { code: 'NO_QUESTION', message: 'No interviewer speech yet.', retryable: true }); return; }
    const d = detectQuestion(last);
    await this.answer(last, d.type, false, { finalAt: Date.now(), speechEndAt: null });
  }

  cancel(answerId: string) {
    if (this.running?.id === answerId) { this.running.ctrl.abort(); this.running = null; }
  }

  private async answer(question: string, type: string, speculative: boolean, timing: { finalAt: number | null; speechEndAt: number | null } = { finalAt: null, speechEndAt: null }) {
    if (Date.now() - this.hourStart > 3600_000) { this.hourStart = Date.now(); this.answersThisHour = 0; }
    if (this.answersThisHour >= this.deps.limits.answersPerHour) {
      this.send('error', { code: 'RATE_LIMITED', message: 'Answer limit for this hour reached.', retryable: false });
      return;
    }
    this.answersThisHour++;
    this.running?.ctrl.abort();
    const r: Running = { id: `ans_${Date.now().toString(36)}_${this.answersThisHour}`, ctrl: new AbortController(), question, speculative, startedAt: Date.now(), firstTokenAt: null, finalAt: timing.finalAt, speechEndAt: timing.speechEndAt };
    this.running = r;
    this.send('answer.start', { answerId: r.id, question, type, speculative, model: this.deps.llm.model });
    try {
      for await (const delta of this.deps.llm.stream(answerMessages(this.deps.profile, this.turns, question, type), r.ctrl.signal)) {
        if (r.ctrl.signal.aborted) return;
        if (r.firstTokenAt === null) r.firstTokenAt = Date.now();
        this.send('answer.delta', { answerId: r.id, text: delta });
      }
      const m: AnswerMetrics = {
        answerId: r.id,
        speculative,
        modelTtftMs: r.firstTokenAt === null ? null : r.firstTokenAt - r.startedAt,
        finalToFirstTokenMs: r.firstTokenAt === null || r.finalAt === null ? null : r.firstTokenAt - r.finalAt,
        speechEndToFirstTokenMs: r.firstTokenAt === null || r.speechEndAt === null ? null : r.firstTokenAt - r.speechEndAt,
      };
      this.metrics.push(m);
      if (speculative && r.finalAt === null) this.recentSpeculative.push({ question, firstTokenAt: r.firstTokenAt, metrics: m, at: Date.now() });
      this.log(`answer done: model first token ${m.modelTtftMs} ms, end of speech to first token ${m.speechEndToFirstTokenMs} ms`);
      this.send('answer.done', { answerId: r.id, metrics: m });
    } catch (e) {
      if ((e as Error).name === 'AbortError' || r.ctrl.signal.aborted) return;
      this.log(`answer error: ${String((e as Error).message).slice(0, 200)}`);
      this.send('answer.error', { answerId: r.id, code: 'PROVIDER_ERROR', message: String((e as Error).message).slice(0, 200), retryable: true });
    } finally {
      if (this.running === r) this.running = null;
    }
  }

  async close() {
    if (this.statsTimer) clearInterval(this.statsTimer);
    this.running?.ctrl.abort();
    for (const s of this.streams.values()) s.then((st) => st.end()).catch(() => {});
  }
}
