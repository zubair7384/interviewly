// Plans, subscriptions, payments and the hour ledger (plan section 9, billing rules).
// - Access is granted only from a signed webhook, confirmed with the gateway server-side.
// - Every write is idempotent (webhook event ids, ledger idempotency keys) and serialised per user with
//   a transaction-scoped advisory lock, so duplicate or out-of-order webhooks cannot double-grant.
// - Methods take `now` so the 100-cycle reconciliation test can drive time.
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Plan, Prisma, Subscription } from '@prisma/client';
import { ErrorCode } from '@interviewly/contracts';
import { APP_CONFIG, type AppConfig } from '../platform/config';
import { PrismaService } from '../platform/prisma.service';
import { AppError, notFound } from '../platform/errors';
import { AuditService } from '../platform/audit.service';
import { addDays, addMonths, allocate, billedSeconds, dueExpiries, GRACE_SECONDS, spendable, type LedgerRow } from './ledger';
import type { GatewayEvent, PaymentGateway } from './gateways/types';

export const PAYMENT_GATEWAY = Symbol('PAYMENT_GATEWAY');
type Tx = Prisma.TransactionClient;

const REFUND_WINDOW_DAYS = 7;
const REFUND_MAX_USED_SECONDS = 30 * 60;
const PAST_DUE_GRACE_DAYS = 7;

export const publicPlan = (p: Plan) => ({
  code: p.code, name: p.name, currency: p.currency, priceMinor: p.priceMinor, interval: p.interval, liveSeconds: p.liveSeconds,
  mockLimit: p.mockLimit, modelTier: p.modelTier, rolloverMonths: p.rolloverMonths, validityDays: p.validityDays,
});

@Injectable()
export class BillingService {
  private readonly log = new Logger('Billing');

  constructor(
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
    private readonly db: PrismaService,
    private readonly audit: AuditService,
    @Inject(PAYMENT_GATEWAY) readonly gateway: PaymentGateway,
  ) {}

  // ------------------------------------------------------------ reading
  async plans() {
    return (await this.db.plan.findMany({ where: { active: true, code: { not: 'trial' } }, orderBy: { priceMinor: 'asc' } })).map(publicPlan);
  }

  async ledgerState(userId: string, tx: Tx = this.db) {
    const rows = await tx.minuteLedger.findMany({ where: { userId }, select: { id: true, deltaSeconds: true, reason: true, refId: true, expiresAt: true, createdAt: true } });
    return allocate(rows as LedgerRow[]);
  }

  async spendable(userId: string, now = new Date()) { return spendable(await this.ledgerState(userId), now); }

  async summary(userId: string, now = new Date()) {
    await this.ensureTrial(userId, now);
    const [state, sub, payments] = await Promise.all([
      this.ledgerState(userId),
      this.db.subscription.findFirst({ where: { userId, status: { in: ['ACTIVE', 'PAST_DUE', 'TRIALING'] } }, include: { plan: true }, orderBy: { createdAt: 'desc' } }),
      this.db.payment.findMany({ where: { userId }, include: { plan: true }, orderBy: { createdAt: 'desc' }, take: 20 }),
    ]);
    const live = state.buckets.filter((b) => b.remaining > 0 && (!b.expiresAt || b.expiresAt > now)).sort((a, b) => (a.expiresAt?.getTime() ?? Infinity) - (b.expiresAt?.getTime() ?? Infinity));
    const usedSince = async (since: Date) => -(await this.db.minuteLedger.aggregate({ where: { userId, reason: { in: ['SESSION_USAGE', 'GRACE_USAGE'] }, createdAt: { gte: since } }, _sum: { deltaSeconds: true } }))._sum.deltaSeconds!;
    return {
      balanceSeconds: spendable(state, now),
      graceSeconds: GRACE_SECONDS,
      credits: live.map((b) => ({ reason: b.reason, remainingSeconds: b.remaining, expiresAt: b.expiresAt })),
      subscription: sub ? { plan: publicPlan(sub.plan), status: sub.status, currentPeriodEnd: sub.currentPeriodEnd, cancelAtPeriodEnd: sub.cancelAtPeriodEnd } : null,
      payments: await Promise.all(payments.map(async (p) => ({
        id: p.id, plan: p.plan?.name ?? null, kind: p.kind, status: p.status, amountMinor: p.amountMinor, currency: p.currency, createdAt: p.createdAt,
        refundable: p.status === 'SUCCEEDED' && now.getTime() - p.createdAt.getTime() < REFUND_WINDOW_DAYS * 86_400_000 && (await usedSince(p.createdAt) ?? 0) < REFUND_MAX_USED_SECONDS,
      }))),
    };
  }

  // ------------------------------------------------------------ trial
  /** 20 free minutes, once per account, after the email is confirmed. */
  async ensureTrial(userId: string, now = new Date()) {
    const user = await this.db.user.findUnique({ where: { id: userId }, select: { emailVerifiedAt: true } });
    if (!user?.emailVerifiedAt) return;
    const trial = await this.db.plan.findUnique({ where: { code: 'trial' } });
    if (!trial) return;
    await this.db.minuteLedger.createMany({ data: [{ userId, deltaSeconds: trial.liveSeconds, reason: 'TRIAL_GRANT', refType: 'plan', refId: trial.id, expiresAt: addDays(now, trial.validityDays ?? 30), idempotencyKey: `trial:${userId}`, createdAt: now }], skipDuplicates: true });
  }

  // ------------------------------------------------------------ checkout
  /** Checks a coupon for this user and plan and returns the price to charge and any bonus minutes. */
  async priceWithCoupon(userId: string, plan: Plan, code: string | undefined, now = new Date()) {
    if (!code) return { amountMinor: plan.priceMinor, coupon: null as null | { id: string; bonusSeconds: number } };
    const c = await this.db.coupon.findUnique({ where: { code } });
    const bad = (why: string) => new AppError(422, ErrorCode.VALIDATION, why);
    if (!c || !c.active || (c.validFrom && c.validFrom > now) || (c.validUntil && c.validUntil < now)) throw bad('This coupon is not valid.');
    if (c.planCodes.length && !c.planCodes.includes(plan.code)) throw bad('This coupon does not apply to this plan.');
    const [all, mine] = await Promise.all([
      this.db.couponRedemption.count({ where: { couponId: c.id } }),
      this.db.couponRedemption.count({ where: { couponId: c.id, userId } }),
    ]);
    if (c.maxRedemptions !== null && all >= c.maxRedemptions) throw bad('This coupon has been used up.');
    if (mine >= c.perUserLimit) throw bad('You have already used this coupon.');
    let amountMinor = plan.priceMinor, bonusSeconds = 0;
    if (c.type === 'PERCENT') amountMinor = Math.round((plan.priceMinor * (100 - c.value)) / 100);
    else if (c.type === 'FIXED_AMOUNT') amountMinor = plan.priceMinor - c.value;
    else bonusSeconds = c.value * 60;
    if (amountMinor < 10_000) throw bad('This coupon cannot bring the price below Rs 100.');
    return { amountMinor, coupon: { id: c.id, bonusSeconds } };
  }

  async startCheckout(userId: string, planCode: string, now = new Date(), couponCode?: string) {
    const [user, plan] = await Promise.all([this.db.user.findUniqueOrThrow({ where: { id: userId } }), this.db.plan.findUnique({ where: { code: planCode } })]);
    if (!plan || !plan.active || plan.code === 'trial') throw notFound('Plan');
    if (!user.emailVerifiedAt) throw new AppError(403, ErrorCode.EMAIL_NOT_VERIFIED, 'Confirm your email before buying.');
    const recurring = plan.interval !== 'ONE_TIME';
    if (recurring) {
      const active = await this.db.subscription.findFirst({ where: { userId, status: { in: ['ACTIVE', 'PAST_DUE'] } } });
      if (active) throw new AppError(409, ErrorCode.VALIDATION, 'You already have a plan. Cancel it first, or buy an hour pack.');
    }
    if (plan.code === 'extra_1h') {
      const active = await this.db.subscription.findFirst({ where: { userId, status: 'ACTIVE' } });
      if (!active) throw new AppError(409, ErrorCode.VALIDATION, 'Extra hours can be added to a plan. Buy an hour pack instead.');
    }
    const price = await this.priceWithCoupon(userId, plan, couponCode, now);
    const payment = await this.db.payment.create({ data: {
      userId, planId: plan.id, provider: this.gateway.provider, providerPaymentId: `pending:${crypto.randomUUID()}`,
      amountMinor: price.amountMinor, currency: plan.currency, kind: recurring ? 'SUBSCRIPTION' : plan.code === 'extra_1h' ? 'EXTRA_HOURS' : 'HOUR_PACK', status: 'PENDING',
      raw: price.coupon ? { couponId: price.coupon.id, bonusSeconds: price.coupon.bonusSeconds } : {}, createdAt: now,
    } });
    const web = this.cfg.WEB_URL.replace(/\/$/, '');
    const r = await this.gateway.createCheckout({
      ourRef: payment.id, userId, email: user.email, amountMinor: price.amountMinor, currency: plan.currency, description: `Interviewly ${plan.name}`,
      recurring, interval: recurring ? (plan.interval as 'MONTH' | 'YEAR') : undefined,
      successUrl: `${web}/app/billing?checkout=done&payment=${payment.id}`, cancelUrl: `${web}/app/billing?checkout=canceled`,
    });
    await this.db.payment.update({ where: { id: payment.id }, data: { raw: { ...(payment.raw as object), checkoutRef: r.providerRef } } });
    return { paymentId: payment.id, checkoutUrl: r.checkoutUrl };
  }

  // ------------------------------------------------------------ webhooks
  /** Verifies, stores once, confirms with the gateway and applies a webhook. Returns false for a forged or stale one. */
  async handleWebhook(rawBody: Buffer, headers: Record<string, string | string[] | undefined>, now = new Date()) {
    const event = this.gateway.verifyWebhook(rawBody, headers, now);
    if (!event) return false;
    const stored = await this.db.webhookEvent.createMany({ data: [{ provider: this.gateway.provider, eventId: event.id, type: event.type, payload: event as unknown as Prisma.InputJsonValue, receivedAt: now }], skipDuplicates: true });
    if (!stored.count) {
      const prev = await this.db.webhookEvent.findUnique({ where: { provider_eventId: { provider: this.gateway.provider, eventId: event.id } } });
      if (prev?.processedAt) return true; // delivered before; nothing to do
    }
    try {
      await this.apply(event, now);
      await this.db.webhookEvent.update({ where: { provider_eventId: { provider: this.gateway.provider, eventId: event.id } }, data: { processedAt: now, error: null } });
    } catch (e) {
      await this.db.webhookEvent.update({ where: { provider_eventId: { provider: this.gateway.provider, eventId: event.id } }, data: { error: (e as Error).message.slice(0, 500) } });
      throw e;
    }
    return true;
  }

  /** Re-applies a stored, already-verified webhook (admin replay). */
  replay(e: GatewayEvent, now = new Date()) { return this.apply(e, now); }

  private async apply(e: GatewayEvent, now: Date) {
    // Never trust the body alone: ask the gateway what actually happened.
    const confirmed = await this.gateway.fetchPayment(e.providerPaymentId);
    if (!confirmed) throw new Error(`Gateway does not know payment ${e.providerPaymentId}.`);
    const payment = await this.findPayment(e);
    if (!payment) { this.log.warn(`webhook ${e.id} for an unknown payment ${e.providerPaymentId}`); return; }
    await this.db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))', payment.userId);
      switch (e.type) {
        case 'payment.succeeded': if (confirmed.status === 'SUCCEEDED' || confirmed.status === 'REFUNDED') await this.onPaid(tx, payment.id, e, now); break;
        case 'payment.failed': if (confirmed.status === 'FAILED') await this.onFailed(tx, payment.id, e, now); break;
        case 'refund.succeeded': if (confirmed.status === 'REFUNDED') await this.onRefunded(tx, payment.id, now, 'REFUNDED'); break;
        case 'dispute.created': await this.onRefunded(tx, payment.id, now, 'DISPUTED'); break;
        case 'subscription.canceled': await tx.subscription.updateMany({ where: { provider: this.gateway.provider, providerSubscriptionId: e.providerSubscriptionId }, data: { cancelAtPeriodEnd: true, canceledAt: now } }); break;
      }
    }, { timeout: 15_000 });
  }

  /** Finds our payment row, creating one for automatic renewals (which carry no reference of ours). */
  private async findPayment(e: GatewayEvent) {
    const byProvider = await this.db.payment.findUnique({ where: { provider_providerPaymentId: { provider: this.gateway.provider, providerPaymentId: e.providerPaymentId } } });
    if (byProvider) return byProvider;
    if (e.ourRef) {
      const ours = await this.db.payment.findUnique({ where: { id: e.ourRef } });
      if (ours && ours.providerPaymentId.startsWith('pending:')) return this.db.payment.update({ where: { id: ours.id }, data: { providerPaymentId: e.providerPaymentId } });
      return ours;
    }
    if (e.providerSubscriptionId) {
      const sub = await this.db.subscription.findUnique({ where: { provider_providerSubscriptionId: { provider: this.gateway.provider, providerSubscriptionId: e.providerSubscriptionId } } });
      if (!sub) return null;
      return this.db.payment.upsert({
        where: { provider_providerPaymentId: { provider: this.gateway.provider, providerPaymentId: e.providerPaymentId } },
        create: { userId: sub.userId, subscriptionId: sub.id, planId: sub.planId, provider: this.gateway.provider, providerPaymentId: e.providerPaymentId, amountMinor: e.amountMinor, currency: e.currency, kind: 'SUBSCRIPTION', status: 'PENDING', raw: { renewal: true } },
        update: {},
      });
    }
    return null;
  }

  private async onPaid(tx: Tx, paymentId: string, e: GatewayEvent, now: Date) {
    const p = await tx.payment.findUniqueOrThrow({ where: { id: paymentId }, include: { plan: true } });
    if (p.status === 'SUCCEEDED' || p.status === 'REFUNDED' || p.status === 'DISPUTED') return; // applied already
    if (e.amountMinor !== p.amountMinor || e.currency !== p.currency) throw new Error(`Amount mismatch on payment ${p.id}.`);
    await tx.payment.update({ where: { id: p.id }, data: { status: 'SUCCEEDED', raw: { ...(p.raw as object), event: e.id } } });
    const plan = p.plan!;
    if (p.kind === 'SUBSCRIPTION') {
      let sub: Subscription | null = p.subscriptionId ? await tx.subscription.findUnique({ where: { id: p.subscriptionId } }) : null;
      if (!sub) {
        const end = plan.interval === 'YEAR' ? addMonths(now, 12) : addMonths(now, 1);
        sub = await tx.subscription.create({ data: { userId: p.userId, planId: plan.id, provider: this.gateway.provider, providerSubscriptionId: e.providerSubscriptionId ?? null, status: 'ACTIVE', currentPeriodStart: now, currentPeriodEnd: end, createdAt: now } });
        await tx.payment.update({ where: { id: p.id }, data: { subscriptionId: sub.id } });
      } else {
        // Renewal: the new period starts where the old one ended, so a retry within the 7-day window keeps
        // the billing date. After a longer lapse the plan restarts from now.
        const start = now.getTime() - sub.currentPeriodEnd.getTime() <= PAST_DUE_GRACE_DAYS * 86_400_000 ? sub.currentPeriodEnd : now;
        sub = await tx.subscription.update({ where: { id: sub.id }, data: { status: 'ACTIVE', currentPeriodStart: start, currentPeriodEnd: plan.interval === 'YEAR' ? addMonths(start, 12) : addMonths(start, 1) } });
      }
      await this.grantMonth(tx, sub, plan, 0, `grant:${p.id}`);
    } else {
      await tx.minuteLedger.create({ data: { userId: p.userId, deltaSeconds: plan.liveSeconds, reason: p.kind === 'EXTRA_HOURS' ? 'EXTRA_PURCHASE' : 'PACK_PURCHASE', refType: 'payment', refId: p.id, expiresAt: addDays(now, plan.validityDays ?? 365), idempotencyKey: `grant:${p.id}`, createdAt: now } });
    }
    const raw = p.raw as { couponId?: string; bonusSeconds?: number };
    if (raw.couponId) {
      await tx.couponRedemption.create({ data: { couponId: raw.couponId, userId: p.userId, paymentId: p.id } });
      if (raw.bonusSeconds) await tx.minuteLedger.create({ data: { userId: p.userId, deltaSeconds: raw.bonusSeconds, reason: 'ADMIN_ADJUSTMENT', refType: 'coupon', refId: raw.couponId, expiresAt: addDays(now, 365), idempotencyKey: `bonus:${p.id}`, createdAt: now } });
    }
    await this.audit.record('billing.payment_succeeded', { actorId: p.userId, targetType: 'payment', targetId: p.id, meta: { plan: plan.code, amountMinor: p.amountMinor, coupon: raw.couponId ?? null } });
  }

  /** Monthly allowance for month `index` of the subscription period; unused hours roll over `rolloverMonths`. */
  private async grantMonth(tx: Tx, sub: Subscription, plan: Plan, index: number, key: string) {
    const start = addMonths(sub.currentPeriodStart, index);
    const exists = await tx.minuteLedger.findUnique({ where: { idempotencyKey: key } });
    if (exists) return;
    await tx.minuteLedger.create({ data: { userId: sub.userId, deltaSeconds: plan.liveSeconds, reason: 'PLAN_GRANT', refType: 'subscription', refId: sub.id, expiresAt: addMonths(start, 1 + plan.rolloverMonths), idempotencyKey: key, createdAt: start } });
  }

  private async onFailed(tx: Tx, paymentId: string, e: GatewayEvent, now: Date) {
    const p = await tx.payment.findUniqueOrThrow({ where: { id: paymentId } });
    if (p.status === 'SUCCEEDED') return; // a late failure for a payment that went through
    await tx.payment.update({ where: { id: p.id }, data: { status: 'FAILED' } });
    if (p.subscriptionId) {
      await tx.subscription.update({ where: { id: p.subscriptionId }, data: { status: e.final ? 'EXPIRED' : 'PAST_DUE', ...(e.final ? { canceledAt: now } : {}) } });
    }
  }

  /** Refund or chargeback: take back what is left of the hours this payment granted. */
  private async onRefunded(tx: Tx, paymentId: string, now: Date, status: 'REFUNDED' | 'DISPUTED') {
    const p = await tx.payment.findUniqueOrThrow({ where: { id: paymentId } });
    if (p.status === status) return;
    await tx.payment.update({ where: { id: p.id }, data: { status } });
    for (const key of [`grant:${p.id}`, `bonus:${p.id}`]) {
      const grant = await tx.minuteLedger.findUnique({ where: { idempotencyKey: key } });
      if (!grant) continue;
      const state = await this.ledgerState(p.userId, tx);
      const left = state.buckets.find((b) => b.creditId === grant.id)?.remaining ?? 0;
      if (left > 0) await tx.minuteLedger.create({ data: { userId: p.userId, deltaSeconds: -left, reason: 'REFUND_REVERSAL', refType: 'payment', refId: grant.id, idempotencyKey: `reversal:${key}`, createdAt: now } });
    }
    if (p.subscriptionId) await tx.subscription.update({ where: { id: p.subscriptionId }, data: { status: 'CANCELED', canceledAt: now, cancelAtPeriodEnd: false } });
    if (status === 'DISPUTED') await tx.user.update({ where: { id: p.userId }, data: { status: 'SUSPENDED' } }); // automatic block after a chargeback
  }

  // ------------------------------------------------------------ customer actions
  /** Full refund within 7 days if under 30 minutes were used since the payment (plan section 9). */
  async requestRefund(userId: string, paymentId: string, now = new Date()) {
    const p = await this.db.payment.findUnique({ where: { id: paymentId } });
    if (!p || p.userId !== userId) throw notFound('Payment');
    if (p.status !== 'SUCCEEDED') throw new AppError(409, ErrorCode.VALIDATION, 'This payment cannot be refunded.');
    if (now.getTime() - p.createdAt.getTime() > REFUND_WINDOW_DAYS * 86_400_000) throw new AppError(409, ErrorCode.VALIDATION, 'Refunds are available for 7 days after a payment.');
    const used = -((await this.db.minuteLedger.aggregate({ where: { userId, reason: { in: ['SESSION_USAGE', 'GRACE_USAGE'] }, createdAt: { gte: p.createdAt } }, _sum: { deltaSeconds: true } }))._sum.deltaSeconds ?? 0);
    if (used >= REFUND_MAX_USED_SECONDS) throw new AppError(409, ErrorCode.VALIDATION, 'Refunds are available when less than 30 minutes were used.');
    await this.gateway.refund(p.providerPaymentId, p.amountMinor);
    await this.audit.record('billing.refund_requested', { actorId: userId, targetType: 'payment', targetId: p.id });
    // The ledger changes when the provider's refund webhook arrives.
    return { status: 'requested' };
  }

  /** One-click cancel: access continues to the end of the period. */
  async cancel(userId: string, now = new Date()) {
    const sub = await this.db.subscription.findFirst({ where: { userId, status: { in: ['ACTIVE', 'PAST_DUE'] } } });
    if (!sub) throw notFound('Subscription');
    if (sub.providerSubscriptionId) await this.gateway.cancelSubscription(sub.providerSubscriptionId);
    await this.db.subscription.update({ where: { id: sub.id }, data: { cancelAtPeriodEnd: true, canceledAt: now } });
    await this.audit.record('billing.canceled', { actorId: userId, targetType: 'subscription', targetId: sub.id });
    return { cancelAtPeriodEnd: true, currentPeriodEnd: sub.currentPeriodEnd };
  }

  // ------------------------------------------------------------ usage
  /** Records a finished session: billed per started minute; anything beyond the balance is grace usage. */
  async recordUsage(userId: string, sessionId: string, meteredSeconds: number, now = new Date()) {
    const seconds = billedSeconds(meteredSeconds);
    if (!seconds) return { billedSeconds: 0 };
    await this.db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))', userId);
      if (await tx.minuteLedger.findUnique({ where: { idempotencyKey: `usage:${sessionId}` } })) return;
      const available = Math.max(0, spendable(await this.ledgerState(userId, tx), now));
      const normal = Math.min(seconds, available), grace = seconds - normal;
      await tx.minuteLedger.create({ data: { userId, deltaSeconds: -normal, reason: 'SESSION_USAGE', refType: 'session', refId: sessionId, idempotencyKey: `usage:${sessionId}`, createdAt: now } });
      if (grace) await tx.minuteLedger.create({ data: { userId, deltaSeconds: -grace, reason: 'GRACE_USAGE', refType: 'session', refId: sessionId, idempotencyKey: `grace:${sessionId}`, createdAt: now } });
    });
    return { billedSeconds: seconds };
  }

  // ------------------------------------------------------------ scheduled work
  /** Writes off expired credit, grants monthly allowances on yearly plans, ends lapsed and canceled plans. */
  async sweep(now = new Date(), userId?: string) {
    const users = userId ? [userId] : (await this.db.minuteLedger.findMany({ where: { expiresAt: { lte: now } }, distinct: ['userId'], select: { userId: true } })).map((r) => r.userId);
    for (const u of users) {
      await this.db.$transaction(async (tx) => {
        await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))', u);
        for (const b of dueExpiries(await this.ledgerState(u, tx), now)) {
          await tx.minuteLedger.createMany({ data: [{ userId: u, deltaSeconds: -b.remaining, reason: 'EXPIRY', refType: 'ledger', refId: b.creditId, idempotencyKey: `expiry:${b.creditId}`, createdAt: b.expiresAt! }], skipDuplicates: true });
        }
      });
    }
    const subs = await this.db.subscription.findMany({ where: { status: { in: ['ACTIVE', 'PAST_DUE'] }, ...(userId ? { userId } : {}) }, include: { plan: true } });
    for (const s of subs) {
      if (s.plan.interval === 'YEAR' && s.status === 'ACTIVE') {
        for (let i = 1; i < 12 && addMonths(s.currentPeriodStart, i) <= now && addMonths(s.currentPeriodStart, i) < s.currentPeriodEnd; i++) {
          await this.db.$transaction(async (tx) => {
            await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))', s.userId);
            await this.grantMonth(tx, s, s.plan, i, `grant:${s.id}:${s.currentPeriodStart.toISOString()}:${i}`);
          });
        }
      }
      if (s.cancelAtPeriodEnd && s.currentPeriodEnd <= now) await this.db.subscription.update({ where: { id: s.id }, data: { status: 'CANCELED' } });
      else if (s.status === 'PAST_DUE' && addDays(s.currentPeriodEnd, PAST_DUE_GRACE_DAYS) <= now) await this.db.subscription.update({ where: { id: s.id }, data: { status: 'EXPIRED', canceledAt: now } });
    }
  }

  /**
   * Recomputes the expected balance from first principles (payments, sessions, expiries) and compares it
   * with the ledger. Drift means a grant, usage or reversal was written twice or not at all.
   */
  async reconcile(userId: string) {
    const [rows, payments] = await Promise.all([
      this.db.minuteLedger.findMany({ where: { userId } }),
      this.db.payment.findMany({ where: { userId }, include: { plan: true } }),
    ]);
    const problems: string[] = [];
    const byKey = new Map(rows.map((r) => [r.idempotencyKey, r]));
    for (const p of payments) {
      const grant = byKey.get(`grant:${p.id}`);
      const shouldHaveGrant = p.status === 'SUCCEEDED' || p.status === 'REFUNDED' || p.status === 'DISPUTED';
      if (shouldHaveGrant && !grant) problems.push(`payment ${p.id} (${p.status}) has no grant`);
      if (!shouldHaveGrant && grant) problems.push(`payment ${p.id} (${p.status}) was granted`);
      if (grant && grant.deltaSeconds !== p.plan!.liveSeconds) problems.push(`payment ${p.id} granted ${grant.deltaSeconds} s`);
      if ((p.status === 'REFUNDED' || p.status === 'DISPUTED') && grant) {
        const state = allocate(rows as LedgerRow[]);
        if ((state.buckets.find((b) => b.creditId === grant.id)?.remaining ?? 0) !== 0) problems.push(`refunded payment ${p.id} still has hours`);
      }
    }
    const state = allocate(rows as LedgerRow[]);
    const sum = rows.reduce((a, r) => a + r.deltaSeconds, 0);
    if (sum !== state.sum) problems.push('sum mismatch');
    const expected = state.buckets.reduce((a, b) => a + b.remaining, 0) - state.overdraft;
    if (expected !== sum) problems.push(`buckets ${expected} s vs ledger sum ${sum} s`);
    if (state.overdraft > GRACE_SECONDS * 4) problems.push(`overdraft ${state.overdraft} s`);
    return { ledgerSum: sum, overdraft: state.overdraft, problems };
  }
}
