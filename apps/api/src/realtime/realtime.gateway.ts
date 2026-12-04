// WebSocket endpoint /v1/realtime?ticket=... on the API's HTTP server.
import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import WebSocket, { WebSocketServer } from 'ws';
import { CLOSE, type Channel } from '@interviewly/contracts';
import { APP_CONFIG, type AppConfig } from '../platform/config';
import { PrismaService } from '../platform/prisma.service';
import { decrypt, encrypt } from '../platform/crypto';
import { SpeechService } from '../speech/speech.service';
import { AnswerService } from '../ai/answer.service';
import { BillingService } from '../billing/billing.service';
import { FlagsService } from '../flags/flags.service';
import { LiveSession, type AnswerChunk, type EndReason, type LiveSessionDeps } from './live-session';
type AnswerRequest = Parameters<NonNullable<LiveSessionDeps['answer']>>[0];
import { costUsd } from '../ai/router';
import type { QuestionType } from './question-detector';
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
  /** Set by the mock module: a mock interview ended, start its report. */
  onMockFinished?: (sessionId: string) => void;
  private wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024, perMessageDeflate: false });

  constructor(
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
    private readonly adapter: HttpAdapterHost,
    private readonly db: PrismaService,
    private readonly tickets: TicketStore,
    private readonly speech: SpeechService,
    private readonly registry: SessionRegistry,
    private readonly answers: AnswerService,
    private readonly billing: BillingService,
    private readonly flags: FlagsService,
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
    const claims = await this.tickets.consume(url.searchParams.get('ticket') ?? '');
    this.wss.handleUpgrade(req, socket, head, (ws) => void this.onConnection(ws, claims));
  }

  private async onConnection(ws: WebSocket, claims: Awaited<ReturnType<TicketStore['consume']>>) {
    if (!claims) return ws.close(CLOSE.INVALID_TICKET, 'invalid ticket');
    // Keep anything the client sends while the session is looked up; it is handed to the session on attach.
    const early: [WebSocket.RawData, boolean][] = [];
    const hold = (data: WebSocket.RawData, isBinary: boolean) => { if (early.length < 200) early.push([data, isBinary]); };
    ws.on('message', hold);
    const row = await this.db.interviewSession.findUnique({ where: { id: claims.sessionId }, select: { userId: true, status: true, language: true, mode: true, summaryEnc: true, user: { select: { status: true } } } });
    if (!row || row.userId !== claims.userId) return ws.close(CLOSE.INVALID_TICKET, 'invalid ticket');
    if (row.user.status !== 'ACTIVE') return ws.close(CLOSE.SUSPENDED, 'suspended');
    if (row.status === 'ENDED' || row.status === 'FAILED') return ws.close(CLOSE.INVALID_TICKET, 'session ended');

    let live = this.registry.get(claims.sessionId);
    const other = this.registry.byUser.get(claims.userId);
    if (other && other !== live) other.replace();
    if (!live || live.isEnded) live = await this.create(claims.sessionId, claims.userId, row.language, row.mode === 'MOCK' ? this.mockQuestions(row.summaryEnc) : null);
    ws.off('message', hold);
    live.attach(ws, early);
  }

  /** Answer stream for a live session, with the session's context loaded once and reused. */
  private contexts = new Map<string, Promise<Awaited<ReturnType<AnswerService['context']>>>>();
  private async *answerStream(sessionId: string, o: { question: string; type: string; recent: { speaker: string; text: string }[]; style?: 'shorter' | 'longer' | 'star'; signal: AbortSignal }): AsyncIterable<AnswerChunk> {
    let ctx = this.contexts.get(sessionId);
    if (!ctx) { ctx = this.answers.context(sessionId); this.contexts.set(sessionId, ctx); ctx.catch(() => this.contexts.delete(sessionId)); }
    // Admin kill switch for model spend (plan section 14).
    if (!(await this.flags.get('ai.answers_enabled'))) throw new Error('Suggested answers are switched off by an administrator.');
    const cached = await ctx;
    for await (const c of this.answers.stream({ sessionId, question: o.question, type: o.type as QuestionType, recent: o.recent, style: o.style, signal: o.signal, cached, allowStrong: false })) {
      if (c.type === 'start') {
        const route = c.info.route;
        yield { type: 'start', provider: route.provider, model: route.model, tier: c.tier ?? 'FAST', costUsd: (u) => costUsd(route, u) };
      } else yield c;
    }
  }

  /** Questions of a mock interview, from the encrypted plan stored on the session. */
  private mockQuestions(enc: Uint8Array | null): string[] {
    try { return (JSON.parse(decrypt(enc!, this.cfg.dataKey)).questions as { text: string }[]).map((q) => q.text); } catch { return []; }
  }

  private async create(sessionId: string, userId: string, language: string, mock: string[] | null = null) {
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
        // Mock interviews count against the mock allowance, not live hours.
        if (!mock) await this.billing.recordUsage(userId, sessionId, billableSeconds);
        else this.onMockFinished?.(sessionId);
      },
      ...(mock ? { mockQuestion: async (i: number) => mock[i] ?? null } : { balance: () => this.billing.spendable(userId) }),
      ...(mock ? {} : { classify: (text: string) => this.answers.classify(text, { userId, sessionId }) }),
      ...(mock ? {} : { answer: (o: AnswerRequest) => this.answerStream(sessionId, o) }),
      saveAnswer: async (a) => {
        const utt = a.utteranceSeq !== null ? await db.utterance.findUnique({ where: { sessionId_seq: { sessionId, seq: a.utteranceSeq } }, select: { id: true } }) : null;
        await db.answer.create({ data: {
          id: a.id, sessionId, utteranceId: utt?.id ?? null, tier: a.tier, model: a.model.slice(0, 120), status: a.status,
          textEnc: a.text ? new Uint8Array(encrypt(a.text, key)) : null, inputTokens: a.usage?.inputTokens, cachedTokens: a.usage?.cachedTokens,
          outputTokens: a.usage?.outputTokens, ttftMs: a.ttftMs, costUsd: a.costUsd,
        } });
      },
      onClosed: () => { this.registry.remove(live); this.contexts.delete(sessionId); },
      log: (m) => this.log.warn(`${sessionId}: ${m}`),
    }, this.cfg.REALTIME_AUDIO_AHEAD_MS);
    live.autoAnswer = Boolean(await this.flags.get('ai.auto_answer'));
    this.registry.bySession.set(sessionId, live);
    this.registry.byUser.set(userId, live);
    return live;
  }
}
