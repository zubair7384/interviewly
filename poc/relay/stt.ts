// Speech-to-text providers behind one interface.
// FakeStt runs offline for development; SonioxStt and DeepgramStt follow the vendors' published
// WebSocket protocols (read 3 Dec 2026) but stay untested until API keys are available.
import WebSocket from 'ws';
import { rms, SAMPLE_RATE } from '../shared/protocol.mjs';

export type SttEvent =
  | { kind: 'partial'; text: string; startMs: number; endMs: number }
  | { kind: 'final'; text: string; startMs: number; endMs: number }
  | { kind: 'error'; message: string };

export interface SttStream {
  send(pcm: Int16Array): void;
  end(): Promise<void>;
  onEvent(cb: (e: SttEvent) => void): void;
}

export interface SttOpenOptions { channel: number; clientRef: string; script?: string[] }

export interface SttProvider {
  name: string;
  open(opts: SttOpenOptions): Promise<SttStream>;
}

class Emitter {
  private cbs: ((e: SttEvent) => void)[] = [];
  onEvent(cb: (e: SttEvent) => void) { this.cbs.push(cb); }
  protected emit(e: SttEvent) { for (const cb of this.cbs) cb(e); }
}

// ---------------------------------------------------------------- fake
const DEFAULT_SCRIPT = [
  'Tell me about a time you handled a production incident under pressure.',
  'Why did you choose Postgres, and how did you migrate without downtime?',
  'How would you improve the performance of a slow React page?',
  'Thanks, that makes sense.',
  'What are your salary expectations?',
];

/**
 * Offline stand-in: detects speech by energy in the real audio, then emits partials while
 * "speech" lasts and a final scripted line after a silence, like a real provider's endpointing.
 */
export class FakeStt implements SttProvider {
  name = 'fake';
  private finalDelayMs: number;
  private silenceMs: number;
  constructor(finalDelayMs: number, silenceMs: number) { this.finalDelayMs = finalDelayMs; this.silenceMs = silenceMs; }
  async open(opts: SttOpenOptions): Promise<SttStream> {
    const script = opts.script ?? (opts.channel === 2 ? ['(candidate speaking)'] : DEFAULT_SCRIPT);
    return new FakeStream(script, this.finalDelayMs, this.silenceMs);
  }
}

class FakeStream extends Emitter implements SttStream {
  private audioMs = 0;
  private speechStart = -1;
  private lastSpeech = -1;
  private nextPartialAt = 0;
  private line = 0;
  private script: string[];
  private finalDelayMs: number;
  private silenceMs: number;
  constructor(script: string[], finalDelayMs: number, silenceMs: number) { super(); this.script = script; this.finalDelayMs = finalDelayMs; this.silenceMs = silenceMs; }
  send(pcm: Int16Array) {
    const frameMs = (pcm.length / SAMPLE_RATE) * 1000;
    const speaking = rms(pcm) > 0.02;
    const now = this.audioMs;
    this.audioMs += frameMs;
    if (speaking) {
      if (this.speechStart < 0) { this.speechStart = now; this.nextPartialAt = now + 300; }
      this.lastSpeech = this.audioMs;
      if (now >= this.nextPartialAt) {
        const words = this.current().split(' ');
        const share = Math.min(0.9, (now - this.speechStart) / 2000);
        this.emit({ kind: 'partial', text: words.slice(0, Math.max(1, Math.ceil(words.length * share))).join(' '), startMs: this.speechStart, endMs: now });
        this.nextPartialAt = now + 300;
      }
    } else if (this.speechStart >= 0 && this.audioMs - this.lastSpeech >= this.silenceMs) {
      const startMs = this.speechStart, endMs = this.lastSpeech, text = this.current();
      this.speechStart = -1;
      this.line++;
      setTimeout(() => this.emit({ kind: 'final', text, startMs, endMs }), this.finalDelayMs);
    }
  }
  private current() { return this.script[this.line % this.script.length]; }
  async end() {}
}

// ---------------------------------------------------------------- Soniox
// Protocol: docs.soniox.com/stt/api-reference/websocket-api. Auth header; first text frame is the config;
// audio as binary pcm_s16le; tokens with is_final; "<end>" token marks an endpoint; empty text frame ends.
export class SonioxStt implements SttProvider {
  name = 'soniox';
  private apiKey: string;
  private model: string;
  constructor(apiKey: string, model: string) { this.apiKey = apiKey; this.model = model; }
  async open(opts: SttOpenOptions): Promise<SttStream> {
    if (!this.apiKey) throw new Error('SONIOX_API_KEY is not set');
    const ws = new WebSocket('wss://stt-rt.soniox.com/transcribe-websocket', { headers: { Authorization: `Bearer ${this.apiKey}` } });
    const stream = new SonioxStream(ws);
    await new Promise<void>((resolve, reject) => { ws.once('open', () => resolve()); ws.once('error', reject); });
    ws.send(JSON.stringify({
      model: this.model, audio_format: 'pcm_s16le', sample_rate: SAMPLE_RATE, num_channels: 1,
      language_hints: ['en', 'ur'], enable_endpoint_detection: true, client_reference_id: opts.clientRef,
    }));
    return stream;
  }
}

class SonioxStream extends Emitter implements SttStream {
  private finalText = '';
  private finalStart = -1;
  private finalEnd = 0;
  private done: Promise<void>;
  private ws: WebSocket;
  constructor(ws: WebSocket) {
    super();
    this.ws = ws;
    this.done = new Promise((resolve) => ws.once('close', () => resolve()));
    ws.on('message', (data, isBinary) => {
      if (isBinary) return;
      let msg: any;
      try { msg = JSON.parse(String(data)); } catch { return; }
      if (msg.error_code) { this.emit({ kind: 'error', message: `${msg.error_type ?? msg.error_code}: ${msg.error_message ?? ''}` }); return; }
      let nonFinal = '';
      let lastEnd = this.finalEnd;
      for (const t of msg.tokens ?? []) {
        if (t.text === '<end>' && t.is_final) {
          if (this.finalText.trim()) this.emit({ kind: 'final', text: this.finalText.trim(), startMs: Math.max(0, this.finalStart), endMs: this.finalEnd });
          this.finalText = ''; this.finalStart = -1;
          continue;
        }
        if (t.is_final) {
          if (this.finalStart < 0 && t.start_ms !== undefined) this.finalStart = t.start_ms;
          this.finalText += t.text;
          if (t.end_ms !== undefined) this.finalEnd = t.end_ms;
        } else {
          nonFinal += t.text;
          if (t.end_ms !== undefined) lastEnd = t.end_ms;
        }
      }
      const partial = (this.finalText + nonFinal).trim();
      if (partial) this.emit({ kind: 'partial', text: partial, startMs: Math.max(0, this.finalStart), endMs: lastEnd });
    });
  }
  send(pcm: Int16Array) {
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength));
  }
  async end() {
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send('');
    await Promise.race([this.done, new Promise((r) => setTimeout(r, 3000))]);
    this.ws.close();
  }
}

// ---------------------------------------------------------------- Deepgram
// Protocol: developers.deepgram.com/reference/speech-to-text-api/listen-streaming. Token auth header;
// linear16 binary audio; Results with is_final and speech_final; UtteranceEnd; KeepAlive; CloseStream.
// The exact semantics of endpointing and utterance_end_ms were not on the pages read; values are starting points.
export class DeepgramStt implements SttProvider {
  name = 'deepgram';
  private apiKey: string;
  private model: string;
  constructor(apiKey: string, model: string) { this.apiKey = apiKey; this.model = model; }
  async open(_opts: SttOpenOptions): Promise<SttStream> {
    if (!this.apiKey) throw new Error('DEEPGRAM_API_KEY is not set');
    const q = new URLSearchParams({ model: this.model, encoding: 'linear16', sample_rate: String(SAMPLE_RATE), channels: '1', interim_results: 'true', smart_format: 'true', endpointing: '300', utterance_end_ms: '1000' });
    const ws = new WebSocket(`wss://api.deepgram.com/v1/listen?${q}`, { headers: { Authorization: `Token ${this.apiKey}` } });
    await new Promise<void>((resolve, reject) => { ws.once('open', () => resolve()); ws.once('error', reject); });
    return new DeepgramStream(ws);
  }
}

class DeepgramStream extends Emitter implements SttStream {
  private acc = '';
  private accStart = -1;
  private accEnd = 0;
  private lastAudio = Date.now();
  private keepAlive: NodeJS.Timeout;
  private ws: WebSocket;
  constructor(ws: WebSocket) {
    super();
    this.ws = ws;
    this.keepAlive = setInterval(() => {
      if (Date.now() - this.lastAudio > 4000 && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'KeepAlive' }));
    }, 2000);
    ws.on('message', (data) => {
      let msg: any;
      try { msg = JSON.parse(String(data)); } catch { return; }
      if (msg.type === 'Error') { this.emit({ kind: 'error', message: msg.description ?? msg.message ?? 'Deepgram error' }); return; }
      if (msg.type === 'UtteranceEnd') { this.flush(); return; }
      if (msg.type !== 'Results') return;
      const text = msg.channel?.alternatives?.[0]?.transcript ?? '';
      const startMs = Math.round((msg.start ?? 0) * 1000), endMs = Math.round(((msg.start ?? 0) + (msg.duration ?? 0)) * 1000);
      if (!msg.is_final) {
        const partial = `${this.acc} ${text}`.trim();
        if (partial) this.emit({ kind: 'partial', text: partial, startMs: this.accStart < 0 ? startMs : this.accStart, endMs });
        return;
      }
      if (text) {
        if (this.accStart < 0) this.accStart = startMs;
        this.acc = `${this.acc} ${text}`.trim();
        this.accEnd = endMs;
      }
      if (msg.speech_final) this.flush();
    });
    ws.on('close', () => clearInterval(this.keepAlive));
  }
  private flush() {
    if (this.acc) this.emit({ kind: 'final', text: this.acc, startMs: Math.max(0, this.accStart), endMs: this.accEnd });
    this.acc = ''; this.accStart = -1;
  }
  send(pcm: Int16Array) {
    this.lastAudio = Date.now();
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength));
  }
  async end() {
    clearInterval(this.keepAlive);
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ type: 'CloseStream' }));
    await new Promise((r) => setTimeout(r, 500));
    this.ws.close();
  }
}

// ---------------------------------------------------------------- Gemini, per utterance (stopgap)
// Not streaming: detects speech by energy, then sends each finished utterance as a WAV file to a
// Gemini model through Google's OpenAI-compatible endpoint. Adds the model's response time to every
// question, so it is only for testing with a single key. Use Soniox or Deepgram for real latency.
export class GeminiUtteranceStt implements SttProvider {
  name = 'gemini-utterance';
  private baseUrl: string;
  private apiKey: string;
  private model: string;
  private silenceMs: number;
  constructor(baseUrl: string, apiKey: string, model: string, silenceMs: number) { this.baseUrl = baseUrl; this.apiKey = apiKey; this.model = model; this.silenceMs = silenceMs; }
  async open(_opts: SttOpenOptions): Promise<SttStream> {
    if (!this.apiKey) throw new Error('LLM_API_KEY is not set (used for Gemini transcription)');
    return new GeminiUtteranceStream(this.baseUrl, this.apiKey, this.model, this.silenceMs);
  }
}

export function pcmToWav(pcm: Int16Array, sampleRate = SAMPLE_RATE): Buffer {
  const data = Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8);
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(sampleRate, 24); h.writeUInt32LE(sampleRate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

class GeminiUtteranceStream extends Emitter implements SttStream {
  private baseUrl: string;
  private apiKey: string;
  private model: string;
  private silenceMs: number;
  private audioMs = 0;
  private chunks: Int16Array[] = [];
  private preroll: Int16Array[] = [];
  private speechStart = -1;
  private lastSpeech = -1;
  constructor(baseUrl: string, apiKey: string, model: string, silenceMs: number) {
    super();
    this.baseUrl = baseUrl; this.apiKey = apiKey; this.model = model; this.silenceMs = silenceMs;
  }
  send(pcm: Int16Array) {
    const frameMs = (pcm.length / SAMPLE_RATE) * 1000;
    const speaking = rms(pcm) > 0.01;
    const now = this.audioMs;
    this.audioMs += frameMs;
    const copy = pcm.slice();
    if (speaking) {
      if (this.speechStart < 0) { this.speechStart = now; this.chunks = [...this.preroll]; this.emit({ kind: 'partial', text: '…', startMs: now, endMs: now }); }
      this.lastSpeech = this.audioMs;
    }
    if (this.speechStart >= 0) {
      this.chunks.push(copy);
      const long = this.audioMs - this.speechStart > 30_000;
      if ((!speaking && this.audioMs - this.lastSpeech >= this.silenceMs) || long) this.flush();
    } else {
      this.preroll.push(copy);
      if (this.preroll.length > 10) this.preroll.shift(); // 200 ms before speech
    }
  }
  private flush() {
    const startMs = this.speechStart, endMs = this.lastSpeech;
    const chunks = this.chunks;
    this.speechStart = -1; this.chunks = [];
    if (endMs - startMs < 300) return; // a click or a cough
    const total = chunks.reduce((a, c) => a + c.length, 0);
    const pcm = new Int16Array(total);
    let off = 0;
    for (const c of chunks) { pcm.set(c, off); off += c.length; }
    void this.transcribe(pcm, startMs, endMs);
  }
  private async transcribe(pcm: Int16Array, startMs: number, endMs: number) {
    try {
      const res = await fetch(`${this.baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.apiKey}` },
        body: JSON.stringify({
          model: this.model,
          max_tokens: 300,
          messages: [{ role: 'user', content: [
            { type: 'text', text: 'Transcribe the speech in this audio exactly, with punctuation. Output only the spoken words. If there is no speech, output nothing.' },
            { type: 'input_audio', input_audio: { data: pcmToWav(pcm).toString('base64'), format: 'wav' } },
          ] }],
        }),
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) { this.emit({ kind: 'error', message: `Gemini transcription ${res.status}: ${(await res.text()).slice(0, 160)}` }); return; }
      const j: any = await res.json();
      const text = String(j.choices?.[0]?.message?.content ?? '').trim();
      if (text) this.emit({ kind: 'final', text, startMs, endMs });
    } catch (e) {
      this.emit({ kind: 'error', message: `Gemini transcription failed: ${(e as Error).message}` });
    }
  }
  async end() { if (this.speechStart >= 0) this.flush(); }
}

export function createStt(cfg: { provider: string; sonioxKey: string; sonioxModel: string; deepgramKey: string; deepgramModel: string; fakeFinalDelayMs: number; fakeSilenceMs: number; geminiBaseUrl?: string; geminiKey?: string; geminiModel?: string }): SttProvider {
  if (cfg.provider === 'gemini') return new GeminiUtteranceStt(cfg.geminiBaseUrl ?? '', cfg.geminiKey ?? '', cfg.geminiModel ?? 'gemini-3.5-flash-lite', Math.max(600, cfg.fakeSilenceMs));
  if (cfg.provider === 'soniox') return new SonioxStt(cfg.sonioxKey, cfg.sonioxModel);
  if (cfg.provider === 'deepgram') return new DeepgramStt(cfg.deepgramKey, cfg.deepgramModel);
  return new FakeStt(cfg.fakeFinalDelayMs, cfg.fakeSilenceMs);
}
