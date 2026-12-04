import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { AuthGuard, CurrentUser, type AuthUser } from '../auth/auth.guard';
import { notFound, parse } from '../platform/errors';
import { PrismaService } from '../platform/prisma.service';
import { Inject } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../platform/config';
import { TicketStore } from '../realtime/tickets';
import { REALTIME_PATH, SessionRegistry } from '../realtime/realtime.gateway';
import { MockService } from './mock.service';

const CreateMock = z.object({
  focus: z.enum(['mixed', 'behavioral', 'technical', 'system_design']).default('mixed'),
  count: z.number().int().min(2).max(8).default(5),
  resumeId: z.string().uuid().optional(), jobId: z.string().uuid().optional(),
  company: z.string().trim().max(120).optional(), role: z.string().trim().max(120).optional(),
}).strict();

@Controller('mock-sessions')
@UseGuards(AuthGuard)
export class MockController {
  constructor(@Inject(APP_CONFIG) private readonly cfg: AppConfig, private readonly mock: MockService, private readonly db: PrismaService, private readonly tickets: TicketStore, private readonly registry: SessionRegistry) {}

  private wsUrl(req: { headers: Record<string, string | string[] | undefined> }) {
    if (this.cfg.PUBLIC_WS_URL) return `${this.cfg.PUBLIC_WS_URL.replace(/\/$/, '')}${REALTIME_PATH}`;
    return `ws://${String(req.headers.host)}${REALTIME_PATH}`;
  }

  @Get('allowance')
  allowance(@CurrentUser() u: AuthUser) { return this.mock.allowance(u.id); }

  /** Creates a mock interview with its questions; answers are recorded over the real-time socket. */
  @Post() @HttpCode(201)
  async create(@CurrentUser() u: AuthUser, @Body() body: unknown, @Req() req: any) {
    const s = await this.mock.create(u.id, parse(CreateMock, body));
    const plan = await this.mock.plan(s.id);
    return { session: { id: s.id, company: s.company, role: s.role, status: s.status }, questions: plan.questions, ws: { url: this.wsUrl(req), ...(await this.tickets.issue({ sessionId: s.id, userId: u.id })) } };
  }

  @Get(':id')
  async get(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const s = await this.own(u, id);
    return { session: { id: s.id, company: s.company, role: s.role, status: s.status, createdAt: s.createdAt }, questions: (await this.mock.plan(id)).questions };
  }

  @Post(':id/ticket')
  async ticket(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    await this.own(u, id);
    return { url: this.wsUrl(req), ...(await this.tickets.issue({ sessionId: id, userId: u.id })) };
  }

  /** Ends the interview and starts the report. */
  @Post(':id/finish') @HttpCode(202)
  async finish(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const s = await this.own(u, id);
    const live = this.registry.get(id);
    if (live) await live.end('USER');
    else if (s.status !== 'ENDED') await this.db.interviewSession.update({ where: { id }, data: { status: 'ENDED', endedAt: new Date() } });
    this.mock.startReport(id);
    return { status: 'PENDING' };
  }

  @Get(':id/report')
  report(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.mock.report(u.id, id); }

  private async own(u: AuthUser, id: string) {
    const s = await this.db.interviewSession.findUnique({ where: { id } });
    if (!s || s.userId !== u.id || s.mode !== 'MOCK') throw notFound('Mock interview');
    return s;
  }
}
