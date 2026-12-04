// Beta feedback loop (milestone 17). Users send a rating, a category and an optional message from the desktop
// app (after a session) or the web app. Staff see a triage list and a "top issues" summary that ranks
// categories by count and low ratings, and mark items as triaged, fixed or won't fix with an issue reference.
// The message is free text the user wrote, so it is encrypted like other content and removed on deletion.
import { Body, Controller, Get, HttpCode, Inject, Injectable, Module, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import type { FeedbackCategory, FeedbackStatus, Prisma } from '@prisma/client';
import { AuthGuard, CurrentUser, Roles, type AuthUser } from '../auth/auth.guard';
import { AuthModule } from '../auth/auth.module';
import { APP_CONFIG, type AppConfig } from '../platform/config';
import { PrismaService } from '../platform/prisma.service';
import { AuditService } from '../platform/audit.service';
import { decrypt, encrypt } from '../platform/crypto';
import { notFound, parse } from '../platform/errors';

export const FEEDBACK_CATEGORIES = ['ANSWERS', 'AUDIO', 'OVERLAY', 'BILLING', 'SIGN_IN', 'CRASH', 'OTHER'] as const;
const FEEDBACK_STATUSES = ['NEW', 'TRIAGED', 'FIXED', 'WONT_FIX'] as const;

const Submit = z.object({
  rating: z.number().int().min(1).max(5).optional(),
  category: z.enum(FEEDBACK_CATEGORIES),
  message: z.string().trim().max(2000).optional(),
  sessionId: z.string().uuid().optional(),
  source: z.enum(['DESKTOP', 'WEB']),
  appVersion: z.string().regex(/^\d+\.\d+\.\d+$/).optional(),
  platform: z.enum(['WINDOWS', 'MACOS', 'WEB']).optional(),
}).strict().refine((f) => f.rating !== undefined || (f.message && f.message.length > 0), 'Give a rating or write a message.');

const Triage = z.object({
  status: z.enum(FEEDBACK_STATUSES),
  issueRef: z.string().trim().max(120).optional(),
  reason: z.string().trim().min(5, 'Give a reason of at least 5 characters.').max(500),
}).strict();

@Injectable()
export class FeedbackService {
  constructor(@Inject(APP_CONFIG) private readonly cfg: AppConfig, private readonly db: PrismaService, private readonly audit: AuditService) {}

  async submit(userId: string, f: z.infer<typeof Submit>) {
    // A session id is kept only when it belongs to this user.
    const sessionId = f.sessionId && (await this.db.interviewSession.count({ where: { id: f.sessionId, userId } })) ? f.sessionId : null;
    const row = await this.db.feedback.create({ data: {
      userId, sessionId, rating: f.rating ?? null, category: f.category as FeedbackCategory, source: f.source,
      messageEnc: f.message ? new Uint8Array(encrypt(f.message, this.cfg.dataKey)) : null, appVersion: f.appVersion ?? null, platform: f.platform ?? null,
    } });
    return { id: row.id, status: row.status };
  }

  async list(q: { status?: string; category?: string; cursor?: string }) {
    const where: Prisma.FeedbackWhereInput = {
      ...(FEEDBACK_STATUSES.includes(q.status as FeedbackStatus) ? { status: q.status as FeedbackStatus } : {}),
      ...(FEEDBACK_CATEGORIES.includes(q.category as FeedbackCategory) ? { category: q.category as FeedbackCategory } : {}),
    };
    const rows = await this.db.feedback.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 51, ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}), include: { user: { select: { email: true } } } });
    const items = rows.slice(0, 50).map((r) => ({
      id: r.id, createdAt: r.createdAt, rating: r.rating, category: r.category, status: r.status, issueRef: r.issueRef, source: r.source,
      appVersion: r.appVersion, platform: r.platform, sessionId: r.sessionId, userId: r.userId, email: r.user?.email ?? null,
      message: r.messageEnc ? decrypt(r.messageEnc, this.cfg.dataKey) : null,
    }));
    return { items, nextCursor: rows.length > 50 ? rows[49].id : null };
  }

  /** Ranks open feedback by category: count, low ratings (1–2) and the average rating, over the last 30 days. */
  async summary(now = new Date()) {
    const since = new Date(now.getTime() - 30 * 86_400_000);
    const rows = await this.db.feedback.groupBy({ by: ['category'], where: { createdAt: { gte: since }, status: { in: ['NEW', 'TRIAGED'] } }, _count: { _all: true }, _avg: { rating: true } });
    const low = await this.db.feedback.groupBy({ by: ['category'], where: { createdAt: { gte: since }, status: { in: ['NEW', 'TRIAGED'] }, rating: { lte: 2 } }, _count: { _all: true } });
    const lowBy = new Map(low.map((l) => [l.category, l._count._all]));
    const all = await this.db.feedback.aggregate({ where: { createdAt: { gte: since }, rating: { not: null } }, _avg: { rating: true }, _count: { rating: true } });
    return {
      since,
      averageRating30d: all._avg.rating, ratings30d: all._count.rating,
      openByCategory: rows.map((r) => ({ category: r.category, open: r._count._all, lowRatings: lowBy.get(r.category) ?? 0, averageRating: r._avg.rating }))
        .sort((a, b) => b.open + b.lowRatings - (a.open + a.lowRatings)),
    };
  }

  async triage(actorId: string, id: string, t: z.infer<typeof Triage>) {
    const row = await this.db.feedback.findUnique({ where: { id } });
    if (!row) throw notFound('Feedback');
    const updated = await this.db.feedback.update({ where: { id }, data: { status: t.status, issueRef: t.issueRef ?? row.issueRef } });
    await this.audit.record('admin.feedback_triaged', { actorId, targetType: 'feedback', targetId: id, reason: t.reason, meta: { status: t.status, issueRef: t.issueRef ?? null } });
    return { id: updated.id, status: updated.status, issueRef: updated.issueRef };
  }
}

@Controller('feedback')
@UseGuards(AuthGuard)
export class FeedbackController {
  constructor(private readonly svc: FeedbackService) {}

  @Post() @HttpCode(201) @Throttle({ default: { limit: 10, ttl: 3_600_000 } })
  submit(@CurrentUser() u: AuthUser, @Body() b: unknown) { return this.svc.submit(u.id, parse(Submit, b)); }
}

@Controller('admin/feedback')
@UseGuards(AuthGuard)
@Roles('ADMIN', 'SUPPORT')
export class AdminFeedbackController {
  constructor(private readonly svc: FeedbackService) {}

  @Get() list(@Query('status') status?: string, @Query('category') category?: string, @Query('cursor') cursor?: string) {
    return this.svc.list({ status, category, cursor: cursor && /^[0-9a-f-]{36}$/.test(cursor) ? cursor : undefined });
  }
  @Get('summary') summary() { return this.svc.summary(); }
  @Patch(':id') triage(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() b: unknown) { return this.svc.triage(a.id, id, parse(Triage, b)); }
}

@Module({ imports: [AuthModule], controllers: [FeedbackController, AdminFeedbackController], providers: [FeedbackService] })
export class FeedbackModule {}
