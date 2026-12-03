// PoC relay: one WebSocket per session at /v1/realtime, health check at /health.
// Binds to localhost only. Production auth (single-use tickets) arrives in milestone 5.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { WebSocketServer } from 'ws';
import { config } from './config.ts';
import { createStt, type SttProvider } from './stt.ts';
import { createLlm, type LlmProvider } from './llm.ts';
import { Session } from './session.ts';
import type { Profile } from './prompt.ts';

export interface RelayOptions {
  host?: string;
  port?: number;
  stt?: SttProvider;
  llm?: LlmProvider;
  classifier?: LlmProvider;
  profile?: Profile;
  quiet?: boolean;
}

export function startRelay(opts: RelayOptions = {}) {
  const stt = opts.stt ?? createStt(config.stt);
  const llm = opts.llm ?? createLlm(config.llm);
  const classifier = opts.classifier ?? createLlm(config.llm, config.llm.classifierModel);
  const profile: Profile = opts.profile ?? JSON.parse(readFileSync(config.profilePath, 'utf8'));
  const log = (m: string) => { if (!opts.quiet) console.log(`[relay] ${m}`); };
  const sessions = new Set<Session>();

  const http = createServer((req, res) => {
    if (req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, stt: stt.name, llm: `${llm.name}:${llm.model}`, sessions: sessions.size }));
      return;
    }
    res.writeHead(404).end();
  });

  const wss = new WebSocketServer({
    server: http,
    path: '/v1/realtime',
    maxPayload: 1 << 20,
    // Allow the Electron app (file:// origin reports "null") and local tools only.
    verifyClient: ({ origin }) => !origin || origin === 'null' || origin.startsWith('file://') || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin),
  });

  wss.on('connection', (ws) => {
    const session = new Session(ws, { stt, llm, classifier, profile, limits: config.limits, log });
    sessions.add(session);
    log(`session ${session.id} opened`);
    ws.on('message', (data, isBinary) => {
      if (isBinary) { session.handleBinary(data as Buffer); return; }
      let msg: any;
      try { msg = JSON.parse(String(data)); } catch { return; }
      const d = msg.data ?? {};
      switch (msg.type) {
        case 'session.start': session.start(String(d.clientVersion ?? 'unknown')); break;
        case 'answer.request': void session.requestAnswer(d.text); break;
        case 'answer.cancel': session.cancel(String(d.answerId)); break;
        case 'privacy.status': log(`privacy: ${JSON.stringify(d)}`); break;
        case 'session.end': ws.close(1000); break;
        case 'ping': ws.send(JSON.stringify({ v: 1, type: 'pong', ts: Date.now(), data: {} })); break;
        default: break; // unknown types are ignored, per protocol
      }
    });
    ws.on('close', () => { void session.close(); sessions.delete(session); log(`session ${session.id} closed`); });
  });

  const host = opts.host ?? config.host;
  const ready = new Promise<number>((resolve) => http.listen(opts.port ?? config.port, host, () => resolve((http.address() as any).port)));
  return {
    ready,
    sessions,
    close: () => new Promise<void>((resolve) => { for (const c of wss.clients) c.terminate(); wss.close(); http.close(() => resolve()); }),
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const relay = startRelay();
  relay.ready.then((port) => console.log(`[relay] listening on ws://${config.host}:${port}/v1/realtime (speech: ${config.stt.provider}, model: ${config.llm.provider})`));
}
