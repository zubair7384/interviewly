import { Body, Controller, Get, HttpCode, Inject, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { CreateSessionRequest, ErrorCode } from '@interviewly/contracts';
import { APP_CONFIG, type AppConfig } from '../platform/config';
import { PrismaService } from '../platform/prisma.service';
import { AppError, notFound, parse } from '../platform/errors';
import { decrypt, sha256 } from '../platform/crypto';
import { AuthGuard, CurrentUser, type AuthUser } from '../auth/auth.guard';
import { TicketStore } from '../realtime/tickets';
import { REALTIME_PATH, SessionRegistry } from '../realtime/realtime.gateway';
import { BillingService } from '../billing/billing.service';

const publicSession = (s: { id: string; mode: string; company: string | null; role: string | null; language: string; status: string; sttProvider: string | null; startedAt: Date | null; endedAt: Date | null; billableSeconds: number; createdAt: Date }) => ({
  id: s.id, mode: s.mode, company: s.company, role: s.role, language: s.language, status: s.status, sttProvider: s.sttProvider,
  startedAt: s.startedAt, endedAt: s.endedAt, billableSeconds: s.billableSeconds, createdAt: s.createdAt,
});

@Controller('sessions')
@UseGuards(AuthGuard)
export class SessionsController {
  constructor(
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
    private readonly db: PrismaService,
    private readonly tickets: TicketStore,
    private readonly registry: SessionRegistry,
    private readonly billing: BillingService,
  ) {}

  private wsUrl(req: { headers: Record<string, string | string[] | undefined> }) {
    if (this.cfg.PUBLIC_WS_URL) return `${this.cfg.PUBLIC_WS_URL.replace(/\/$/, '')}${REALTIME_PATH}`;
    return `ws://${String(req.headers.host ?? `${this.cfg.HOST}:${this.cfg.PORT}`)}${REALTIME_PATH}`;
  }

  /** Creates a live session and returns a single-use WebSocket ticket. */
  @Post()
  @HttpCode(201)
  async create(@CurrentUser() u: AuthUser, @Body() body: unknown, @Req() req: any) {
    const d = parse(CreateSessionRequest, body);
    if (d.mode === 'MOCK') throw new AppError(422, ErrorCode.VALIDATION, 'Start mock interviews from /v1/mock-sessions.');
    await this.billing.ensureTrial(u.id);
    if ((await this.billing.spendable(u.id)) <= 0) throw new AppError(402, ErrorCode.NO_HOURS, 'You have no live hours left. Buy an hour pack or choose a plan to continue.');
    for (const [docId, kind] of [[d.resumeId, 'RESUME'], [d.jobId, 'JOB_DESCRIPTION']] as const) {
      if (!docId) continue;
      const doc = await this.db.document.findUnique({ where: { id: docId }, select: { userId: true, kind: true, deletedAt: true } });
      if (!doc || doc.userId !== u.id || doc.deletedAt || doc.kind !== kind) throw notFound(kind === 'RESUME' ? 'Resume' : 'Job description');
    }
    const s = await this.db.$transaction(async (tx) => {
      const s = await tx.interviewSession.create({ data: { userId: u.id, deviceId: u.deviceId ?? null, mode: d.mode, company: d.company, role: d.role, language: d.language, sttMode: 'CLOUD', resumeId: d.resumeId ?? null, jobId: d.jobId ?? null } });
      await tx.consentRecord.create({ data: { userId: u.id, sessionId: s.id, type: 'RECORDING_REMINDER', policyVersion: d.policyVersion, ipHash: req.ip ? sha256(req.ip) : null } });
      return s;
    });
    return { session: publicSession(s), ws: { url: this.wsUrl(req), ...(await this.tickets.issue({ sessionId: s.id, userId: u.id, deviceId: u.deviceId })) } };
  }

  /** New ticket to reconnect to a session that has not ended. */
  @Post(':id/ticket')
  async ticket(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    const s = await this.own(u, id);
    if (s.status === 'ENDED' || s.status === 'FAILED') throw new AppError(409, ErrorCode.SESSION_ENDED, 'This session has ended. Start a new one.');
    return { url: this.wsUrl(req), ...(await this.tickets.issue({ sessionId: s.id, userId: u.id, deviceId: u.deviceId })) };
  }

  @Post(':id/end')
  async end(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const s = await this.own(u, id);
    const live = this.registry.get(id);
    if (live) await live.end('USER');
    else if (s.status !== 'ENDED' && s.status !== 'FAILED') await this.db.interviewSession.update({ where: { id }, data: { status: 'ENDED', endedAt: new Date() } });
    return publicSession(await this.db.interviewSession.findUniqueOrThrow({ where: { id } }));
  }

  @Get()
  async list(@CurrentUser() u: AuthUser, @Query('cursor') cursor?: string, @Query('limit') limitRaw?: string) {
    const limit = Math.min(50, Math.max(1, Number(limitRaw) || 20));
    const rows = await this.db.interviewSession.findMany({
      where: { userId: u.id }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    const items = rows.slice(0, limit).map(publicSession);
    return { items, nextCursor: rows.length > limit ? items[items.length - 1].id : null };
  }

  @Get(':id')
  async get(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return publicSession(await this.own(u, id)); }

  @Get(':id/transcript')
  async transcript(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.own(u, id);
    const rows = await this.db.utterance.findMany({ where: { sessionId: id }, orderBy: { seq: 'asc' } });
    const answers = await this.db.answer.findMany({ where: { sessionId: id }, orderBy: { createdAt: 'asc' }, include: { utterance: { select: { seq: true } } } });
    const key = this.cfg.dataKey;
    return {
      items: rows.map((r) => ({ seq: r.seq, speaker: r.speaker, text: decrypt(r.textEnc, key), startedMs: r.startedMs, endedMs: r.endedMs, isQuestion: r.isQuestion })),
      answers: answers.map((a) => ({ id: a.id, utteranceSeq: a.utterance?.seq ?? null, status: a.status, tier: a.tier, text: a.textEnc ? decrypt(a.textEnc, key) : '', ttftMs: a.ttftMs, createdAt: a.createdAt })),
    };
  }

  private async own(u: AuthUser, id: string) {
    const s = await this.db.interviewSession.findUnique({ where: { id } });
    if (!s || s.userId !== u.id) throw notFound('Session');
    return s;
  }
}
