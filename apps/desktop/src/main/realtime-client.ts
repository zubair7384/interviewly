// Desktop side of the real-time protocol (docs/milestone-2/websocket-protocol.md). No Electron imports:
// tested against the real API. Creates the session over REST, connects with a single-use ticket,
// streams audio frames, de-duplicates server events by `seq`, and reconnects with a fresh ticket and
// `lastServerSeq` so missed events are replayed. Audio during a gap is dropped, as the protocol says.
import { EventEmitter } from 'node:events';
import { CLOSE, encodeAudioFrame, type Channel } from '@interviewly/contracts';

export interface ServerEvent { v: number; type: string; id: string; sessionId?: string; seq: number; ts: number; data: any }
export type ClientState = 'idle' | 'connecting' | 'live' | 'reconnecting' | 'ended';

type WsLike = {
  readyState: number; binaryType: string; bufferedAmount: number;
  send(d: string | ArrayBufferView): void; close(code?: number, reason?: string): void;
  onopen: ((e: unknown) => void) | null; onmessage: ((e: { data: unknown }) => void) | null; onclose: ((e: { code: number; reason: string }) => void) | null; onerror: ((e: unknown) => void) | null;
};

export interface RealtimeOptions {
  apiUrl: string;
  getToken: () => Promise<string | null>;
  clientVersion: string;
  platform: 'WINDOWS' | 'MACOS';
  WebSocketImpl?: new (url: string) => WsLike;
  /** Give up reconnecting after this long; the server ends the session after 2 minutes anyway. */
  reconnectWindowMs?: number;
}

/** Close codes after which reconnecting cannot help. */
const FINAL_CODES = new Set<number>([1000, CLOSE.SUSPENDED, CLOSE.REPLACED, CLOSE.NO_HOURS]);
const MAX_BUFFERED = 512 * 1024;

export class RealtimeClient extends EventEmitter {
  state: ClientState = 'idle';
  sessionId: string | null = null;
  private ws: WsLike | null = null;
  private lastSeq = 0;
  private frameSeq: Record<Channel, number> = { 1: 0, 2: 0 };
  private ping: NodeJS.Timeout | null = null;
  private reconnectStarted = 0;
  private attempts = 0;
  private everReady = false;
  droppedFrames = 0;

  constructor(private readonly o: RealtimeOptions) { super(); }

  private get WS() { return this.o.WebSocketImpl ?? (globalThis as unknown as { WebSocket: new (url: string) => WsLike }).WebSocket; }

  private async api(path: string, body: unknown): Promise<any> {
    const token = await this.o.getToken();
    if (!token) throw new Error('Sign in to start a session.');
    const r = await fetch(`${this.o.apiUrl}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
    const json: any = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(json.detail ?? `Request failed (${r.status}).`), { status: r.status, code: json.code });
    return json;
  }

  /** Creates a session and connects. Resolves when the server sends `session.ready`. */
  async start(opts: { company?: string; role?: string; language?: 'en' | 'ur-en'; policyVersion: string }) {
    if (this.state !== 'idle' && this.state !== 'ended') throw new Error('A session is already running.');
    this.reset();
    this.setState('connecting');
    const r = await this.api('/v1/sessions', { mode: 'LIVE', recordingReminderAccepted: true, ...opts });
    this.sessionId = r.session.id;
    const ready = new Promise<ServerEvent>((resolve, reject) => {
      const onEvent = (e: ServerEvent) => { if (e.type === 'session.ready') { cleanup(); resolve(e); } };
      const onEnd = (why: unknown) => { cleanup(); reject(new Error(`Session could not start (${JSON.stringify(why)}).`)); };
      const cleanup = () => { this.off('event', onEvent); this.off('ended', onEnd); };
      this.on('event', onEvent);
      this.on('ended', onEnd);
    });
    this.connect(r.ws.url, r.ws.ticket);
    return ready;
  }

  sendAudio(channel: Channel, pcm: Int16Array, captureMs: number) {
    const ws = this.ws;
    if (this.state !== 'live' || !ws || ws.readyState !== 1) { this.droppedFrames++; return; }
    if (ws.bufferedAmount > MAX_BUFFERED) { this.droppedFrames++; return; } // network too slow: drop rather than lag
    ws.send(encodeAudioFrame({ channel, seq: this.frameSeq[channel]++, captureMs, pcm }));
  }

  send(type: string, data: unknown = {}) {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ type, data }));
  }

  pause() { this.send('session.pause'); }
  resume() { this.send('session.resume'); }

  /** Ends the session on the server and closes the connection. */
  async end() {
    if (this.state === 'ended' || this.state === 'idle') return;
    if (this.ws?.readyState === 1) {
      const closed = new Promise<void>((r) => { const done = () => r(); this.once('ended', done); setTimeout(done, 3000).unref(); });
      this.send('session.end');
      await closed;
    } else if (this.sessionId) {
      await this.api(`/v1/sessions/${this.sessionId}/end`, {}).catch(() => undefined);
    }
    this.finish({ reason: 'USER' });
  }

  /** Test hook: drop the connection as a network failure would. */
  simulateNetworkDrop() { (this.ws as any)?.terminate?.() ?? this.ws?.close(4000, 'test drop'); }

  // ------------------------------------------------------------ internals
  private connect(url: string, ticket: string) {
    const ws = new this.WS(`${url}?ticket=${encodeURIComponent(ticket)}`);
    ws.binaryType = 'arraybuffer';
    this.ws = ws;
    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'session.start', data: { clientVersion: this.o.clientVersion, platform: this.o.platform, sttMode: 'CLOUD', ...(this.everReady ? { lastServerSeq: this.lastSeq } : {}) } }));
      if (this.ping) clearInterval(this.ping);
      this.ping = setInterval(() => this.send('ping'), 15_000);
      this.ping.unref();
    };
    ws.onmessage = (e) => {
      if (typeof e.data !== 'string') return;
      let m: ServerEvent;
      try { m = JSON.parse(e.data); } catch { return; }
      if (typeof m.seq === 'number') {
        if (m.seq <= this.lastSeq) return; // replayed event already handled
        this.lastSeq = m.seq;
      }
      if (m.type === 'session.ready') { this.everReady = true; this.attempts = 0; this.reconnectStarted = 0; this.setState('live'); }
      this.emit('event', m);
      if (m.type === 'session.ended') this.finish(m.data);
    };
    ws.onerror = () => undefined;
    ws.onclose = (e) => {
      if (this.ws !== ws) return;
      if (this.ping) { clearInterval(this.ping); this.ping = null; }
      this.ws = null;
      if (this.state === 'ended') return;
      const cannotRetry = FINAL_CODES.has(e.code) || (e.code === CLOSE.INVALID_TICKET && !this.everReady);
      if (cannotRetry) { this.finish({ reason: 'CLOSED', code: e.code }); return; }
      void this.reconnect();
    };
  }

  private async reconnect() {
    this.setState('reconnecting');
    if (!this.reconnectStarted) this.reconnectStarted = Date.now();
    while (this.state === 'reconnecting') {
      if (Date.now() - this.reconnectStarted > (this.o.reconnectWindowMs ?? 110_000)) { this.finish({ reason: 'NETWORK' }); return; }
      const delay = Math.min(4000, 250 * 2 ** this.attempts++);
      await new Promise((r) => setTimeout(r, delay));
      try {
        const t = await this.api(`/v1/sessions/${this.sessionId}/ticket`, {});
        if ((this.state as ClientState) !== 'reconnecting') return;
        this.connect(t.url, t.ticket);
        return;
      } catch (e) {
        const status = (e as { status?: number }).status;
        if (status === 409 || status === 404 || status === 401 || status === 403) { this.finish({ reason: 'ENDED', status }); return; }
      }
    }
  }

  private finish(why: unknown) {
    if (this.state === 'ended') return;
    if (this.ping) { clearInterval(this.ping); this.ping = null; }
    const ws = this.ws;
    this.ws = null;
    try { ws?.close(1000); } catch { /* closed */ }
    this.setState('ended');
    this.emit('ended', why);
  }

  private reset() { this.lastSeq = 0; this.frameSeq = { 1: 0, 2: 0 }; this.everReady = false; this.attempts = 0; this.reconnectStarted = 0; this.droppedFrames = 0; this.sessionId = null; }
  private setState(s: ClientState) { if (this.state !== s) { this.state = s; this.emit('state', s); } }
}
