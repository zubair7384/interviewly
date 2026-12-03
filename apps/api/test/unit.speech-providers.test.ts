// Soniox and Deepgram adapters against local servers that speak each vendor's documented protocol.
// Checks auth headers, the configuration each vendor expects, transcript assembly and error handling.
// This does not prove the real services behave the same; that needs API keys (milestone 4 gates).
import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { WebSocketServer, type WebSocket } from 'ws';
import { SonioxProvider } from '../src/speech/soniox';
import { DeepgramProvider } from '../src/speech/deepgram';
import type { SpeechEvent } from '../src/speech/types';
import { sleep, tone } from './helpers/audio';

async function mockServer(onConnection: (ws: WebSocket, req: IncomingMessage) => void) {
  const http = createServer();
  const wss = new WebSocketServer({ server: http });
  wss.on('connection', onConnection);
  await new Promise<void>((r) => http.listen(0, '127.0.0.1', r));
  const url = `ws://127.0.0.1:${(http.address() as AddressInfo).port}`;
  return { url, close: () => new Promise<void>((r) => { wss.clients.forEach((c) => c.terminate()); wss.close(); http.close(() => r()); }) };
}

describe('Soniox', () => {
  test('sends auth and config, assembles tokens into partial and final text at <end>', async () => {
    let auth = '', config: any = null, audioBytes = 0, gotEmptyFrame = false;
    const srv = await mockServer((ws, req) => {
      auth = String(req.headers.authorization);
      ws.on('message', (data, isBinary) => {
        if (isBinary) {
          audioBytes += (data as Buffer).length;
          if (audioBytes === 640) {
            ws.send(JSON.stringify({ tokens: [{ text: 'Tell', start_ms: 100, end_ms: 300, is_final: true }, { text: ' me about', start_ms: 300, end_ms: 700, is_final: false }] }));
            ws.send(JSON.stringify({ tokens: [{ text: ' me about yourself?', start_ms: 300, end_ms: 1200, is_final: true }, { text: '<end>', is_final: true }] }));
          }
          return;
        }
        const s = String(data);
        if (s === '') { gotEmptyFrame = true; ws.close(1000); return; }
        config = JSON.parse(s);
      });
    });
    const events: SpeechEvent[] = [];
    const stream = await new SonioxProvider('sk-test', 'stt-rt-v6', srv.url).open({ ref: 'sess:1', language: 'ur-en', channel: 1 });
    stream.onEvent((e) => events.push(e));
    stream.send(tone(20));
    await sleep(100);
    await stream.end();
    await srv.close();
    expect(auth).toBe('Bearer sk-test');
    expect(config).toMatchObject({ model: 'stt-rt-v6', audio_format: 'pcm_s16le', sample_rate: 16000, num_channels: 1, language_hints: ['en', 'ur'], enable_endpoint_detection: true, client_reference_id: 'sess:1' });
    expect(events).toEqual([
      { kind: 'partial', text: 'Tell me about', startMs: 100, endMs: 700 },
      { kind: 'final', text: 'Tell me about yourself?', startMs: 100, endMs: 1200 },
    ]);
    expect(gotEmptyFrame).toBe(true);
  });

  test('reports vendor errors and unexpected closes as errors (which trigger failover)', async () => {
    const srv = await mockServer((ws) => ws.on('message', (_d, isBinary) => {
      if (isBinary) { ws.send(JSON.stringify({ error_code: 429, error_message: 'Too many requests' })); ws.close(1011); }
    }));
    const events: SpeechEvent[] = [];
    const stream = await new SonioxProvider('sk', 'm', srv.url).open({ ref: 'r', language: 'en', channel: 1 });
    stream.onEvent((e) => events.push(e));
    stream.send(tone(20));
    await sleep(100);
    await stream.end();
    await srv.close();
    expect(events.map((e) => e.kind)).toEqual(['error', 'error']);
    expect((events[0] as any).message).toContain('429');
  });

  test('refuses to open without a key, and fails fast when the server refuses', async () => {
    await expect(new SonioxProvider('', 'm').open({ ref: 'r', language: 'en', channel: 1 })).rejects.toThrow('SONIOX_API_KEY');
    const http = createServer((_q, r) => { r.statusCode = 401; r.end(); });
    await new Promise<void>((r) => http.listen(0, '127.0.0.1', r));
    const url = `ws://127.0.0.1:${(http.address() as AddressInfo).port}`;
    await expect(new SonioxProvider('bad', 'm', url).open({ ref: 'r', language: 'en', channel: 1 })).rejects.toThrow('401');
    http.close();
  });
});

describe('Deepgram', () => {
  test('sends token auth and query options, joins final segments until speech_final', async () => {
    let auth = '', query = new URLSearchParams(), closeStream = false;
    const srv = await mockServer((ws, req) => {
      auth = String(req.headers.authorization);
      query = new URL(req.url ?? '/', 'http://x').searchParams;
      let sent = false;
      ws.on('message', (data, isBinary) => {
        if (!isBinary) { if (JSON.parse(String(data)).type === 'CloseStream') { closeStream = true; ws.close(1000); } return; }
        if (sent) return;
        sent = true;
        const alt = (t: string) => ({ alternatives: [{ transcript: t }] });
        ws.send(JSON.stringify({ type: 'Results', is_final: false, start: 0.2, duration: 0.5, channel: alt('Why did') }));
        ws.send(JSON.stringify({ type: 'Results', is_final: true, speech_final: false, start: 0.2, duration: 0.8, channel: alt('Why did you choose') }));
        ws.send(JSON.stringify({ type: 'Results', is_final: false, start: 1.0, duration: 0.4, channel: alt('Postgres') }));
        ws.send(JSON.stringify({ type: 'Results', is_final: true, speech_final: true, start: 1.0, duration: 0.6, channel: alt('Postgres?') }));
        ws.send(JSON.stringify({ type: 'Results', is_final: true, speech_final: false, start: 2.0, duration: 0.5, channel: alt('And then') }));
        ws.send(JSON.stringify({ type: 'UtteranceEnd' }));
      });
    });
    const events: SpeechEvent[] = [];
    const stream = await new DeepgramProvider('dg-test', 'nova-3', srv.url).open({ ref: 'r', language: 'en', channel: 1 });
    stream.onEvent((e) => events.push(e));
    stream.send(tone(20));
    await sleep(100);
    await stream.end();
    await srv.close();
    expect(auth).toBe('Token dg-test');
    expect(Object.fromEntries(query)).toMatchObject({ model: 'nova-3', encoding: 'linear16', sample_rate: '16000', channels: '1', interim_results: 'true', language: 'en' });
    expect(events).toEqual([
      { kind: 'partial', text: 'Why did', startMs: 200, endMs: 700 },
      { kind: 'partial', text: 'Why did you choose Postgres', startMs: 200, endMs: 1400 },
      { kind: 'final', text: 'Why did you choose Postgres?', startMs: 200, endMs: 1600 },
      { kind: 'final', text: 'And then', startMs: 2000, endMs: 2500 },
    ]);
    expect(closeStream).toBe(true);
  });

  test('reports vendor errors', async () => {
    const srv = await mockServer((ws) => ws.on('message', () => ws.send(JSON.stringify({ type: 'Error', description: 'Insufficient credits' }))));
    const events: SpeechEvent[] = [];
    const stream = await new DeepgramProvider('k', 'nova-3', srv.url).open({ ref: 'r', language: 'en', channel: 1 });
    stream.onEvent((e) => events.push(e));
    stream.send(tone(20));
    await sleep(100);
    await stream.end();
    await srv.close();
    expect(events[0]).toEqual({ kind: 'error', message: 'Deepgram: Insufficient credits' });
  });
});
