// WebSocket endpoint /v1/realtime?ticket=... on the API's HTTP server.
import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import WebSocket, { WebSocketServer } from 'ws';
import { CLOSE, type Channel } from '@interviewly/contracts';
import { APP_CONFIG, type AppConfig } from '../platform/config';
import { PrismaService } from '../platform/prisma.service';
import { encrypt } from '../platform/crypto';
import { SpeechService } from '../speech/speech.service';
import { AnswerService } from '../ai/answer.service';
import { LiveSession, type EndReason } from './live-session';
import { TicketStore } from './tickets';

export const REALTIME_PATH = '/v1/realtime';

@Injectable()
export class SessionRegistry {
  readonly bySession = new Map<string, LiveSession>();
  readonly byUser = new Map<string, LiveSession>();
  get(sessionId: string) { return this.bySession.get(sessionId); }
  remove(s: LiveSession) {
    if (this.bySession.get(s.sessionId) === s) this.bySession.delete(s.sessionId);
    if (this.byUser.get(s.userId) === s) this.byUser.delete(s.userId);
  }
}

@Injectable()
export class RealtimeGateway implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly log = new Logger('Realtime');
  private wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024, perMessageDeflate: false });

  constructor(
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
    private readonly adapter: HttpAdapterHost,
    private readonly db: PrismaService,
    private readonly tickets: TicketStore,
    private readonly speech: SpeechService,
    private readonly registry: SessionRegistry,
    private readonly answers: AnswerService,
  ) {}

  onApplicationBootstrap() {
    const server: Server = this.adapter.httpAdapter.getHttpServer();
    server.on('upgrade', (req, socket, head) => void this.onUpgrade(req, socket, head));
  }

  async onApplicationShutdown() {
    await Promise.all([...this.registry.bySession.values()].map((s) => s.end('ERROR')));
    this.wss.close();
  }

  private async onUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer) {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname !== REALTIME_PATH) { socket.destroy(); return; }
    const claims = this.tickets.consume(url.searchParams.get('ticket') ?? '');
    this.wss.handleUpgrade(req, socket, head, (ws) => void this.onConnection(ws, claims));
  }

  private async onConnection(ws: WebSocket, claims: ReturnType<TicketStore['consume']>) {
    if (!claims) return ws.close(CLOSE.INVALID_TICKET, 'invalid ticket');
    // Keep anything the client sends while the session is looked up; it is handed to the session on attach.
    const early: [WebSocket.RawData, boolean][] = [];
    const hold = (data: WebSocket.RawData, isBinary: boolean) => { if (early.length < 200) early.push([data, isBinary]); };
    ws.on('message', hold);
    const row = await this.db.interviewSession.findUnique({ where: { id: claims.sessionId }, select: { userId: true, status: true, language: true, user: { select: { status: true } } } });
    if (!row || row.userId !== claims.userId) return ws.close(CLOSE.INVALID_TICKET, 'invalid ticket');
    if (row.user.status !== 'ACTIVE') return ws.close(CLOSE.SUSPENDED, 'suspended');
    if (row.status === 'ENDED' || row.status === 'FAILED') return ws.close(CLOSE.INVALID_TICKET, 'session ended');

    let live = this.registry.get(claims.sessionId);
    const other = this.registry.byUser.get(claims.userId);
    if (other && other !== live) other.replace();
    if (!live || live.isEnded) live = await this.create(claims.sessionId, claims.userId, row.language);
    ws.off('message', hold);
    live.attach(ws, early);
  }

  private async create(sessionId: string, userId: string, language: string) {
    const last = await this.db.utterance.aggregate({ where: { sessionId }, _max: { seq: true } });
    const db = this.db, key = this.cfg.dataKey;
    const live: LiveSession = new LiveSession(sessionId, userId, last._max.seq ?? 0, {
      openSpeech: (channel: Channel, onEvent, onStatus) => this.speech.open({ ref: `${sessionId}:${channel}`, language, channel, onEvent, onStatus }),
      saveUtterance: async (u) => {
        await db.utterance.create({ data: { sessionId, seq: u.seq, speaker: u.speaker, textEnc: new Uint8Array(encrypt(u.text, key)), startedMs: u.startedMs, endedMs: u.endedMs, isQuestion: u.isQuestion, confidence: u.confidence } });
      },
      markActive: async (provider) => {
        await db.interviewSession.updateMany({ where: { id: sessionId, status: { in: ['CREATED', 'PAUSED', 'ACTIVE'] } }, data: { status: 'ACTIVE', ...(provider ? { sttProvider: provider } : {}) } });
        await db.interviewSession.updateMany({ where: { id: sessionId, startedAt: null }, data: { startedAt: new Date() } });
      },
      setStatus: async (status) => { await db.interviewSession.updateMany({ where: { id: sessionId, status: { in: ['ACTIVE', 'PAUSED'] } }, data: { status } }); },
      finish: async (billableSeconds: number, reason: EndReason) => {
        await db.interviewSession.updateMany({ where: { id: sessionId, status: { notIn: ['ENDED', 'FAILED'] } }, data: { status: reason === 'ERROR' ? 'FAILED' : 'ENDED', endedAt: new Date(), billableSeconds } });
      },
      classify: (text) => this.answers.classify(text, { userId, sessionId }),
      onClosed: () => this.registry.remove(live),
      log: (m) => this.log.warn(`${sessionId}: ${m}`),
    }, this.cfg.REALTIME_AUDIO_AHEAD_MS);
    this.registry.bySession.set(sessionId, live);
    this.registry.byUser.set(userId, live);
    return live;
  }
}
