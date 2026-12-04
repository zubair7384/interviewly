// Admin and support operations (plan section 12). Every change requires a reason and is written to the
// audit log with the acting staff member; reading a transcript is audited too.
import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { ErrorCode } from '@interviewly/contracts';
import { APP_CONFIG, type AppConfig } from '../platform/config';
import { PrismaService } from '../platform/prisma.service';
import { AuditService } from '../platform/audit.service';
import { AppError, notFound } from '../platform/errors';
import { decrypt, randomToken, sha256 } from '../platform/crypto';
import { Mailer } from '../platform/mailer';
import { BillingService, PAYMENT_GATEWAY, publicPlan } from '../billing/billing.service';
import type { PaymentGateway } from '../billing/gateways/types';
import { allocate, spendable, type LedgerRow } from '../billing/ledger';
import { SessionRegistry } from '../realtime/realtime.gateway';
import { AiRouter } from '../ai/router';

const MONTHLY_FACTOR: Record<string, number> = { MONTH: 1, YEAR: 1 / 12, ONE_TIME: 0 };
const day = (d: Date) => d.toISOString().slice(0, 10);

@Injectable()
export class AdminService {
  constructor(
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
    private readonly db: PrismaService,
    private readonly audit: AuditService,
    private readonly mailer: Mailer,
    private readonly billing: BillingService,
    @Inject(PAYMENT_GATEWAY) private readonly gateway: PaymentGateway,
    private readonly registry: SessionRegistry,
    private readonly router: AiRouter,
  ) {}

  private log(actorId: string, action: string, targetType: string, targetId: string | null, reason: string, meta: Record<string, unknown> = {}) {
    return this.audit.record(`admin.${action}`, { actorId, targetType, targetId, reason, meta });
  }

  // ------------------------------------------------------------ overview and costs
  async overview(now = new Date()) {
    const startOfDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const [subs, verified, paying, aiToday, answers, trialOnly] = await Promise.all([
      this.db.subscription.findMany({ where: { status: { in: ['ACTIVE', 'PAST_DUE'] } }, include: { plan: true } }),
      this.db.user.count({ where: { emailVerifiedAt: { not: null }, status: { not: 'DELETED' } } }),
      this.db.payment.findMany({ where: { status: 'SUCCEEDED' }, distinct: ['userId'], select: { userId: true } }),
      this.db.aiRequest.aggregate({ where: { createdAt: { gte: startOfDay } }, _sum: { costUsd: true }, _count: true }),
      this.db.answer.findMany({ where: { createdAt: { gte: startOfDay }, status: 'DONE', ttftMs: { not: null } }, select: { ttftMs: true } }),
      this.db.user.count({ where: { emailVerifiedAt: { not: null }, payments: { none: { status: 'SUCCEEDED' } } } }),
    ]);
    const mrrMinor = Math.round(subs.filter((s) => s.status === 'ACTIVE').reduce((a, s) => a + s.plan.priceMinor * (MONTHLY_FACTOR[s.plan.interval] ?? 0), 0));
    const ttfts = answers.map((a) => a.ttftMs!).sort((a, b) => a - b);
    return {
      mrrMinor, currency: 'PKR',
      activeSubscribers: subs.filter((s) => s.status === 'ACTIVE').length,
      pastDue: subs.filter((s) => s.status === 'PAST_DUE').length,
      trialUsers: trialOnly,
      conversion: verified ? paying.length / verified : 0,
      liveSessionsNow: this.registry.bySession.size,
      aiCostTodayUsd: Number(aiToday._sum.costUsd ?? 0),
      aiRequestsToday: aiToday._count,
      medianAnswerTtftMs: ttfts.length ? ttfts[Math.floor(ttfts.length / 2)] : null,
      ...(await this.crashFree(now)),
    };
  }

  /** Share of desktop sessions in the last 7 days with no crash reported during them (milestone 14 target: 99%). */
  async crashFree(now = new Date()) {
    const since = new Date(now.getTime() - 7 * 86_400_000);
    const [started, crashed] = await Promise.all([
      this.db.$queryRawUnsafe<{ n: bigint }[]>(`SELECT count(DISTINCT props->>'sessionId') n FROM analytics_events WHERE name = 'session.start' AND created_at >= $1 AND props ? 'sessionId'`, since),
      this.db.$queryRawUnsafe<{ n: bigint }[]>(`SELECT count(DISTINCT props->>'sessionId') n FROM analytics_events WHERE name IN ('app.crash', 'renderer.crash', 'child.crash') AND created_at >= $1 AND props ? 'sessionId'`, since),
    ]);
    const s = Number(started[0].n), c = Number(crashed[0].n);
    return { desktopSessions7d: s, crashedSessions7d: c, crashFreeRate7d: s ? (s - c) / s : null };
  }

  async costs(days = 14, now = new Date()) {
    const since = new Date(now.getTime() - days * 86_400_000);
    const [ai, sessions, byProvider, top] = await Promise.all([
      this.db.aiRequest.findMany({ where: { createdAt: { gte: since } }, select: { createdAt: true, costUsd: true } }),
      this.db.interviewSession.findMany({ where: { endedAt: { gte: since } }, select: { endedAt: true, billableSeconds: true } }),
      this.db.aiRequest.groupBy({ by: ['provider', 'model'], where: { createdAt: { gte: since } }, _sum: { costUsd: true, inputTokens: true, outputTokens: true }, _count: true, _avg: { ttftMs: true } }),
      this.db.aiRequest.groupBy({ by: ['userId'], where: { createdAt: { gte: since }, userId: { not: null } }, _sum: { costUsd: true }, orderBy: { _sum: { costUsd: 'desc' } }, take: 10 }),
    ]);
    const daily = new Map<string, { costUsd: number; seconds: number }>();
    for (let i = 0; i < days; i++) daily.set(day(new Date(now.getTime() - i * 86_400_000)), { costUsd: 0, seconds: 0 });
    for (const r of ai) { const d = daily.get(day(r.createdAt)); if (d) d.costUsd += Number(r.costUsd ?? 0); }
    for (const s of sessions) { const d = daily.get(day(s.endedAt!)); if (d) d.seconds += s.billableSeconds; }
    const users = await this.db.user.findMany({ where: { id: { in: top.map((t) => t.userId!) } }, select: { id: true, email: true } });
    return {
      daily: [...daily.entries()].sort().reverse().map(([date, v]) => ({ date, aiCostUsd: Number(v.costUsd.toFixed(4)), interviewHours: Number((v.seconds / 3600).toFixed(2)), costPerHourUsd: v.seconds ? Number((v.costUsd / (v.seconds / 3600)).toFixed(4)) : null })),
      byModel: byProvider.map((p) => ({ provider: p.provider, model: p.model, requests: p._count, costUsd: Number(p._sum.costUsd ?? 0), inputTokens: p._sum.inputTokens, outputTokens: p._sum.outputTokens, avgTtftMs: p._avg.ttftMs ? Math.round(p._avg.ttftMs) : null })),
      topUsers: top.map((t) => ({ userId: t.userId, email: users.find((u) => u.id === t.userId)?.email ?? null, costUsd: Number(t._sum.costUsd ?? 0) })),
      note: 'Costs are logged per request; routes without a confirmed price are counted as unknown (not included).',
    };
  }

  // ------------------------------------------------------------ users
  async searchUsers(q: string, status: string | undefined, cursor: string | undefined) {
    const where: Prisma.UserWhereInput = {
      ...(q ? { OR: [{ email: { contains: q, mode: 'insensitive' } }, { name: { contains: q, mode: 'insensitive' } }, ...(/^[0-9a-f-]{36}$/.test(q) ? [{ id: q }] : [])] } : {}),
      ...(status ? { status: status as 'ACTIVE' | 'SUSPENDED' | 'DELETED' } : {}),
    };
    const rows = await this.db.user.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 26, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}), select: { id: true, email: true, name: true, role: true, status: true, emailVerifiedAt: true, createdAt: true } });
    return { items: rows.slice(0, 25), nextCursor: rows.length > 25 ? rows[24].id : null };
  }

  async userDetail(id: string, now = new Date()) {
    const u = await this.db.user.findUnique({ where: { id }, include: { devices: { orderBy: { lastSeenAt: 'desc' } } } });
    if (!u) throw notFound('User');
    const [ledger, subs, payments, sessions] = await Promise.all([
      this.db.minuteLedger.findMany({ where: { userId: id }, orderBy: { createdAt: 'desc' } }),
      this.db.subscription.findMany({ where: { userId: id }, include: { plan: true }, orderBy: { createdAt: 'desc' } }),
      this.db.payment.findMany({ where: { userId: id }, include: { plan: true }, orderBy: { createdAt: 'desc' }, take: 30 }),
      // Session metadata only; transcripts need a reason (transcript()).
      this.db.interviewSession.findMany({ where: { userId: id }, orderBy: { createdAt: 'desc' }, take: 20, select: { id: true, mode: true, status: true, company: true, role: true, sttProvider: true, billableSeconds: true, startedAt: true, endedAt: true, createdAt: true, _count: { select: { utterances: true, answers: true } } } }),
    ]);
    const state = allocate(ledger as LedgerRow[]);
    return {
      user: { id: u.id, email: u.email, name: u.name, role: u.role, status: u.status, emailVerified: Boolean(u.emailVerifiedAt), mfaEnabled: Boolean(u.mfaSecretEnc), createdAt: u.createdAt, deletedAt: u.deletedAt },
      balanceSeconds: spendable(state, now),
      ledger: ledger.slice(0, 50).map((l) => ({ id: l.id, deltaSeconds: l.deltaSeconds, reason: l.reason, refType: l.refType, expiresAt: l.expiresAt, createdAt: l.createdAt })),
      subscriptions: subs.map((s) => ({ id: s.id, plan: publicPlan(s.plan), status: s.status, currentPeriodEnd: s.currentPeriodEnd, cancelAtPeriodEnd: s.cancelAtPeriodEnd })),
      payments: payments.map((p) => ({ id: p.id, plan: p.plan?.name ?? null, kind: p.kind, status: p.status, amountMinor: p.amountMinor, currency: p.currency, provider: p.provider, providerPaymentId: p.providerPaymentId, createdAt: p.createdAt })),
      devices: u.devices.map((d) => ({ id: d.id, label: d.label, platform: d.platform, appVersion: d.appVersion, lastSeenAt: d.lastSeenAt, revokedAt: d.revokedAt })),
      sessions: sessions.map((s) => ({ ...s, utterances: s._count.utterances, answers: s._count.answers, _count: undefined, live: this.registry.bySession.has(s.id) })),
    };
  }

  async grantCredit(actorId: string, userId: string, seconds: number, reason: string, now = new Date()) {
    if (!Number.isInteger(seconds) || seconds === 0 || Math.abs(seconds) > 100 * 3600) throw new AppError(422, ErrorCode.VALIDATION, 'Give a whole number of seconds, up to 100 hours either way.');
    await this.mustExist(userId);
    const entry = await this.db.minuteLedger.create({ data: { userId, deltaSeconds: seconds, reason: 'ADMIN_ADJUSTMENT', refType: 'admin', refId: null, expiresAt: seconds > 0 ? new Date(now.getTime() + 365 * 86_400_000) : null, idempotencyKey: `admin:${randomToken(12)}`, createdAt: now } });
    await this.log(actorId, 'credit_granted', 'user', userId, reason, { seconds, ledgerId: entry.id });
    return { balanceSeconds: await this.billing.spendable(userId, now) };
  }

  async setSuspended(actorId: string, userId: string, suspend: boolean, reason: string) {
    await this.mustExist(userId);
    await this.db.user.update({ where: { id: userId }, data: { status: suspend ? 'SUSPENDED' : 'ACTIVE' } });
    if (suspend) {
      await this.db.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
      await this.registry.byUser.get(userId)?.end('SUSPENDED');
    }
    await this.log(actorId, suspend ? 'user_suspended' : 'user_unsuspended', 'user', userId, reason);
  }

  async revokeDevice(actorId: string, userId: string, deviceId: string, reason: string) {
    const d = await this.db.device.findFirst({ where: { id: deviceId, userId } });
    if (!d) throw notFound('Device');
    await this.db.$transaction([
      this.db.device.update({ where: { id: deviceId }, data: { revokedAt: new Date() } }),
      this.db.refreshToken.updateMany({ where: { deviceId, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
    await this.log(actorId, 'device_revoked', 'device', deviceId, reason, { userId });
  }

  /** Re-sends the verification or password reset email (the two most common sign-in tickets). */
  async sendEmail(actorId: string, userId: string, kind: 'verify' | 'reset', reason: string) {
    const u = await this.mustExist(userId);
    if (kind === 'verify' && u.emailVerifiedAt) throw new AppError(409, ErrorCode.VALIDATION, 'This email is already confirmed.');
    const token = randomToken(32);
    const purpose = kind === 'verify' ? 'VERIFY_EMAIL' : 'RESET_PASSWORD';
    await this.db.emailToken.create({ data: { userId, purpose, tokenHash: sha256(token), expiresAt: new Date(Date.now() + (kind === 'verify' ? 24 * 3600_000 : 30 * 60_000)) } });
    const web = this.cfg.WEB_URL.replace(/\/$/, '');
    if (kind === 'verify') await this.mailer.send(u.email, 'Confirm your email', `Confirm your email to finish setting up Interviewly:\n${web}/verify-email?token=${token}\n\nThis link works for 24 hours.`);
    else await this.mailer.send(u.email, 'Reset your password', `Reset your Interviewly password:\n${web}/reset-password?token=${token}\n\nThis link works for 30 minutes. If you didn't ask for this, ignore this email.`);
    await this.log(actorId, kind === 'verify' ? 'verification_resent' : 'password_reset_sent', 'user', userId, reason);
  }

  async cancelSubscription(actorId: string, userId: string, reason: string) {
    const r = await this.billing.cancel(userId);
    await this.log(actorId, 'subscription_canceled', 'user', userId, reason);
    return r;
  }

  /** Staff refund: not limited by the self-service window, but always with a reason. */
  async refund(actorId: string, paymentId: string, reason: string) {
    const p = await this.db.payment.findUnique({ where: { id: paymentId } });
    if (!p) throw notFound('Payment');
    if (p.status !== 'SUCCEEDED') throw new AppError(409, ErrorCode.VALIDATION, `A ${p.status.toLowerCase()} payment cannot be refunded.`);
    await this.gateway.refund(p.providerPaymentId, p.amountMinor);
    await this.log(actorId, 'payment_refunded', 'payment', p.id, reason, { userId: p.userId, amountMinor: p.amountMinor });
    return { status: 'requested' };
  }

  /** Reading conversation content requires a reason and is audited (plan section 12). */
  async transcript(actorId: string, sessionId: string, reason: string) {
    const s = await this.db.interviewSession.findUnique({ where: { id: sessionId } });
    if (!s) throw notFound('Session');
    const [utts, answers] = await Promise.all([
      this.db.utterance.findMany({ where: { sessionId }, orderBy: { seq: 'asc' } }),
      this.db.answer.findMany({ where: { sessionId }, orderBy: { createdAt: 'asc' } }),
    ]);
    await this.log(actorId, 'transcript_viewed', 'session', sessionId, reason, { userId: s.userId });
    const key = this.cfg.dataKey;
    return {
      items: utts.map((u) => ({ seq: u.seq, speaker: u.speaker, text: decrypt(u.textEnc, key), startedMs: u.startedMs, isQuestion: u.isQuestion })),
      answers: answers.map((a) => ({ id: a.id, status: a.status, model: a.model, ttftMs: a.ttftMs, text: a.textEnc ? decrypt(a.textEnc, key) : '' })),
    };
  }

  async deleteUser(actorId: string, userId: string, reason: string) {
    const u = await this.mustExist(userId);
    await this.db.$transaction([
      this.db.user.update({ where: { id: userId }, data: { status: 'DELETED', deletedAt: new Date(), email: `deleted-${userId}@deleted.invalid`, name: null, passwordHash: null, mfaSecretEnc: null } }),
      this.db.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } }),
      this.db.document.updateMany({ where: { userId }, data: { deletedAt: new Date(), textEnc: null } }),
    ]);
    await this.registry.byUser.get(userId)?.end('SUSPENDED');
    await this.log(actorId, 'user_deleted', 'user', userId, reason, { emailHash: sha256(u.email) });
  }

  // ------------------------------------------------------------ payments and webhooks
  async payments(status?: string) {
    const rows = await this.db.payment.findMany({ where: status ? { status: status as never } : {}, include: { user: { select: { email: true } }, plan: true }, orderBy: { createdAt: 'desc' }, take: 100 });
    return { items: rows.map((p) => ({ id: p.id, userId: p.userId, email: p.user.email, plan: p.plan?.name ?? null, kind: p.kind, status: p.status, amountMinor: p.amountMinor, currency: p.currency, createdAt: p.createdAt })) };
  }

  async webhooks(onlyFailed: boolean) {
    const rows = await this.db.webhookEvent.findMany({ where: onlyFailed ? { processedAt: null } : {}, orderBy: { receivedAt: 'desc' }, take: 100 });
    return { items: rows.map((w) => ({ id: w.id, provider: w.provider, eventId: w.eventId, type: w.type, receivedAt: w.receivedAt, processedAt: w.processedAt, error: w.error })) };
  }

  /** Re-applies a stored webhook (its signature was checked when it arrived). Idempotent like the original. */
  async replayWebhook(actorId: string, id: string, reason: string) {
    const w = await this.db.webhookEvent.findUnique({ where: { id } });
    if (!w) throw notFound('Webhook event');
    await this.billing.replay(w.payload as never);
    await this.db.webhookEvent.update({ where: { id }, data: { processedAt: new Date(), error: null } });
    await this.log(actorId, 'webhook_replayed', 'webhook_event', id, reason, { eventId: w.eventId });
  }

  // ------------------------------------------------------------ coupons
  async coupons() {
    const rows = await this.db.coupon.findMany({ orderBy: { createdAt: 'desc' }, include: { _count: { select: { redemptions: true } } } });
    return { items: rows.map((c) => ({ ...c, redemptions: c._count.redemptions, _count: undefined })) };
  }

  async createCoupon(actorId: string, d: { code: string; type: 'PERCENT' | 'FIXED_AMOUNT' | 'BONUS_MINUTES'; value: number; maxRedemptions?: number; perUserLimit?: number; validUntil?: string; planCodes?: string[] }, reason: string) {
    if (d.type === 'PERCENT' && (d.value < 1 || d.value > 99)) throw new AppError(422, ErrorCode.VALIDATION, 'A percentage must be 1 to 99. Use bonus minutes or a credit grant for free hours.');
    try {
      const c = await this.db.coupon.create({ data: { code: d.code, type: d.type, value: d.value, maxRedemptions: d.maxRedemptions ?? null, perUserLimit: d.perUserLimit ?? 1, validUntil: d.validUntil ? new Date(d.validUntil) : null, planCodes: d.planCodes ?? [] } });
      await this.log(actorId, 'coupon_created', 'coupon', c.id, reason, { code: c.code, type: c.type, value: c.value });
      return c;
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002') throw new AppError(409, ErrorCode.VALIDATION, 'A coupon with this code already exists.');
      throw e;
    }
  }

  async setCouponActive(actorId: string, id: string, active: boolean, reason: string) {
    await this.db.coupon.update({ where: { id }, data: { active } });
    await this.log(actorId, active ? 'coupon_enabled' : 'coupon_disabled', 'coupon', id, reason);
  }

  // ------------------------------------------------------------ AI routing
  async aiRoutes(now = new Date()) {
    const since = new Date(now.getTime() - 86_400_000);
    const [routes, stats] = await Promise.all([
      this.db.aiRoute.findMany({ orderBy: [{ purpose: 'asc' }, { tier: 'asc' }, { priority: 'asc' }] }),
      this.db.aiRequest.groupBy({ by: ['provider', 'model', 'status'], where: { createdAt: { gte: since } }, _count: true, _avg: { ttftMs: true } }),
    ]);
    return {
      items: routes.map((r) => {
        const s = stats.filter((x) => x.provider === r.provider && x.model === r.model);
        const total = s.reduce((a, x) => a + x._count, 0);
        const ok = s.find((x) => x.status === 'OK');
        return { ...r, configured: this.router.providers.has(r.provider), last24h: { requests: total, errorRate: total ? 1 - (ok?._count ?? 0) / total : null, avgTtftMs: ok?._avg.ttftMs ? Math.round(ok._avg.ttftMs) : null } };
      }),
    };
  }

  async updateAiRoute(actorId: string, id: string, d: Prisma.AiRouteUpdateInput, reason: string) {
    const before = await this.db.aiRoute.findUnique({ where: { id } });
    if (!before) throw notFound('Route');
    const after = await this.db.aiRoute.update({ where: { id }, data: d });
    this.router.invalidate();
    await this.log(actorId, 'ai_route_updated', 'ai_route', id, reason, { before: { enabled: before.enabled, priority: before.priority, model: before.model }, after: { enabled: after.enabled, priority: after.priority, model: after.model } });
    return after;
  }

  // ------------------------------------------------------------ releases
  async releases() { return { items: await this.db.appRelease.findMany({ orderBy: { createdAt: 'desc' } }) }; }

  async createRelease(actorId: string, d: Prisma.AppReleaseCreateInput, reason: string) {
    const r = await this.db.appRelease.create({ data: d });
    await this.log(actorId, 'release_created', 'release', r.id, reason, { version: r.version, platform: r.platform, rollout: r.rolloutPercent });
    return r;
  }

  async updateRelease(actorId: string, id: string, d: { rolloutPercent?: number; minSupported?: string }, reason: string) {
    const r = await this.db.appRelease.update({ where: { id }, data: d });
    await this.log(actorId, 'release_updated', 'release', id, reason, d);
    return r;
  }

  logFlagChange(actorId: string, key: string, value: unknown, reason: string) { return this.log(actorId, 'flag_changed', 'flag', null, reason, { key, value }); }

  // ------------------------------------------------------------ audit log
  async auditLogs(q: { actorId?: string; action?: string; targetId?: string; cursor?: string }) {
    const rows = await this.db.auditLog.findMany({
      where: { ...(q.actorId ? { actorId: q.actorId } : {}), ...(q.action ? { action: { startsWith: q.action } } : {}), ...(q.targetId ? { targetId: q.targetId } : {}) },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 51, ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}),
      include: { actor: { select: { email: true } } },
    });
    return { items: rows.slice(0, 50).map((r) => ({ id: r.id, action: r.action, actor: r.actor?.email ?? null, actorId: r.actorId, targetType: r.targetType, targetId: r.targetId, reason: r.reason, meta: r.meta, createdAt: r.createdAt })), nextCursor: rows.length > 50 ? rows[49].id : null };
  }

  private async mustExist(id: string) {
    const u = await this.db.user.findUnique({ where: { id } });
    if (!u) throw notFound('User');
    return u;
  }
}
