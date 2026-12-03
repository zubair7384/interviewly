// Deepgram streaming API (developers.deepgram.com, read 3 Dec 2026). Token auth header; linear16 audio;
// Results with is_final and speech_final; UtteranceEnd; KeepAlive during silence; CloseStream to finish.
// Endpointing values are starting points to tune with real audio. Verified against a protocol mock only.
import WebSocket from 'ws';
import { SAMPLE_RATE } from '@interviewly/contracts';
import { Emitter, type SpeechOpenOptions, type SpeechProvider, type SpeechStream } from './types';

export class DeepgramProvider implements SpeechProvider {
  readonly name = 'deepgram';
  constructor(private readonly apiKey: string, private readonly model: string, private readonly url = 'wss://api.deepgram.com/v1/listen') {}
  async open(o: SpeechOpenOptions): Promise<SpeechStream> {
    if (!this.apiKey) throw new Error('DEEPGRAM_API_KEY is not set.');
    const q = new URLSearchParams({
      model: this.model, encoding: 'linear16', sample_rate: String(SAMPLE_RATE), channels: '1', interim_results: 'true',
      smart_format: 'true', endpointing: '300', utterance_end_ms: '1000', language: o.language === 'ur-en' ? 'multi' : 'en',
    });
    const ws = new WebSocket(`${this.url}?${q}`, { headers: { Authorization: `Token ${this.apiKey}` }, handshakeTimeout: 4000 });
    await new Promise<void>((resolve, reject) => { ws.once('open', () => resolve()); ws.once('error', reject); ws.once('unexpected-response', (_q, r) => reject(new Error(`Deepgram refused the connection (${r.statusCode}).`))); });
    return new DeepgramStream(ws);
  }
}

class DeepgramStream extends Emitter implements SpeechStream {
  private acc = '';
  private accStart = -1;
  private accEnd = 0;
  private lastAudio = Date.now();
  private keepAlive: NodeJS.Timeout;
  private closing = false;
  constructor(private readonly ws: WebSocket) {
    super();
    this.keepAlive = setInterval(() => {
      if (Date.now() - this.lastAudio > 4000 && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'KeepAlive' }));
    }, 2000);
    this.keepAlive.unref();
    ws.on('close', (code) => { clearInterval(this.keepAlive); if (!this.closing && code !== 1000) this.emit({ kind: 'error', message: `Deepgram closed the stream (${code}).` }); });
    ws.on('error', (e) => this.emit({ kind: 'error', message: `Deepgram: ${e.message}` }));
    ws.on('message', (data) => {
      let msg: any;
      try { msg = JSON.parse(String(data)); } catch { return; }
      if (msg.type === 'Error') { this.emit({ kind: 'error', message: `Deepgram: ${msg.description ?? msg.message ?? 'error'}` }); return; }
      if (msg.type === 'UtteranceEnd') { this.flush(); return; }
      if (msg.type !== 'Results') return;
      const text: string = msg.channel?.alternatives?.[0]?.transcript ?? '';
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
    this.closing = true;
    clearInterval(this.keepAlive);
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ type: 'CloseStream' }));
    await new Promise((r) => setTimeout(r, 300));
    this.ws.terminate();
  }
}
