// Soniox real-time WebSocket API (docs.soniox.com, read 3 Dec 2026). Bearer auth header; the first text
// frame is the configuration; audio as binary pcm_s16le; tokens carry is_final; a final "<end>" token
// marks an endpoint; an empty text frame asks the server to finish. Verified against a protocol mock only
// until an API key is available.
import WebSocket from 'ws';
import { SAMPLE_RATE } from '@interviewly/contracts';
import { Emitter, type SpeechOpenOptions, type SpeechProvider, type SpeechStream } from './types';

export class SonioxProvider implements SpeechProvider {
  readonly name = 'soniox';
  constructor(private readonly apiKey: string, private readonly model: string, private readonly url = 'wss://stt-rt.soniox.com/transcribe-websocket') {}
  async open(o: SpeechOpenOptions): Promise<SpeechStream> {
    if (!this.apiKey) throw new Error('SONIOX_API_KEY is not set.');
    const ws = new WebSocket(this.url, { headers: { Authorization: `Bearer ${this.apiKey}` }, handshakeTimeout: 4000 });
    await new Promise<void>((resolve, reject) => { ws.once('open', () => resolve()); ws.once('error', reject); ws.once('unexpected-response', (_q, r) => reject(new Error(`Soniox refused the connection (${r.statusCode}).`))); });
    const stream = new SonioxStream(ws);
    ws.send(JSON.stringify({
      model: this.model, audio_format: 'pcm_s16le', sample_rate: SAMPLE_RATE, num_channels: 1,
      language_hints: o.language === 'ur-en' ? ['en', 'ur'] : ['en'], enable_endpoint_detection: true, client_reference_id: o.ref,
    }));
    return stream;
  }
}

class SonioxStream extends Emitter implements SpeechStream {
  private finalText = '';
  private finalStart = -1;
  private finalEnd = 0;
  private done: Promise<void>;
  constructor(private readonly ws: WebSocket) {
    super();
    this.done = new Promise((resolve) => ws.once('close', () => resolve()));
    ws.on('close', (code) => { if (code !== 1000) this.emit({ kind: 'error', message: `Soniox closed the stream (${code}).` }); });
    ws.on('error', (e) => this.emit({ kind: 'error', message: `Soniox: ${e.message}` }));
    ws.on('message', (data, isBinary) => {
      if (isBinary) return;
      let msg: any;
      try { msg = JSON.parse(String(data)); } catch { return; }
      if (msg.error_code) { this.emit({ kind: 'error', message: `Soniox ${msg.error_code}: ${msg.error_message ?? ''}` }); return; }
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
    this.ws.removeAllListeners('close');
    this.ws.on('close', () => undefined);
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send('');
    await Promise.race([this.done, new Promise((r) => setTimeout(r, 3000))]);
    this.ws.terminate();
  }
}
