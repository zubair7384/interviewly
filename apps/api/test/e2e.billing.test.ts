// Billing end to end with the simulated hosted-checkout gateway: checkout, signed webhooks, renewals,
// failures, refunds, cancellation, chargebacks, usage, and 100 simulated monthly cycles reconciled
// against the ledger (milestone 11 acceptance).
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { createApp } from '../src/bootstrap';
import { DevMailer } from '../src/platform/mailer';
import { PrismaService } from '../src/platform/prisma.service';
import { BillingService, PAYMENT_GATEWAY } from '../src/billing/billing.service';
import { SimulatedGateway } from '../src/billing/gateways/simulated';
import { addDays, addMonths } from '../src/billing/ledger';

let app: NestFastifyApplication, db: PrismaService, billing: BillingService, sim: SimulatedGateway;

beforeAll(async () => {
  ({ app } = await createApp({ logger: false }));
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  db = app.get(PrismaService); billing = app.get(BillingService); sim = app.get(PAYMENT_GATEWAY);
});
afterAll(async () => { await app.close(); });

const inject = (method: string, url: string, body?: unknown, token?: string, headers: Record<string, string> = {}) =>
  app.getHttpAdapter().getInstance().inject({ method: method as any, url, payload: body as any, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body !== undefined && typeof body !== 'string' && !Buffer.isBuffer(body) ? { 'content-type': 'application/json' } : {}), ...headers } });

async function user() {
  const email = `bill-${Math.random().toString(36).slice(2)}@example.com`;
  await inject('POST', '/v1/auth/register', { email, password: 'correct horse battery', acceptTermsVersion: '2026-12' });
  const t = [...app.get(DevMailer).outbox].reverse().find((m) => m.to === email)!.text.match(/token=([A-Za-z0-9_-]+)/)![1];
  await inject('POST', '/v1/auth/verify-email', { token: t });
  const token = JSON.parse((await inject('POST', '/v1/auth/login', { email, password: 'correct horse battery' })).body).accessToken;
  const id = (await db.user.findUniqueOrThrow({ where: { email } })).id;
  return { token, id };
}

/** Starts a checkout as the API would, then pays on the simulated hosted page; returns the signed webhook. */
async function buy(userId: string, plan: string, now: Date, pay = true) {
  const { paymentId } = await billing.startCheckout(userId, plan, now);
  const p = await db.payment.findUniqueOrThrow({ where: { id: paymentId } });
  const delivery = sim.complete((p.raw as any).checkoutRef, pay, now)!;
  return { paymentId, delivery };
}
const deliver = (d: { body: Buffer; headers: Record<string, string> }, now: Date) => billing.handleWebhook(d.body, d.headers, now);
const H = 3600;

describe('API', () => {
  test('plans are public; checkout returns a hosted page; the webhook endpoint checks signatures', async () => {
    const plans = JSON.parse((await inject('GET', '/v1/plans')).body);
    expect(plans.map((p: any) => p.code)).toEqual(expect.arrayContaining(['pack_3h', 'pro_monthly', 'premium_annual']));
    expect(plans.find((p: any) => p.code === 'pro_monthly')).toMatchObject({ priceMinor: 600000, currency: 'PKR', liveSeconds: 15 * H });
    expect(plans.some((p: any) => p.code === 'trial')).toBe(false);

    const u = await user();
    const r = await inject('POST', '/v1/billing/checkout', { planCode: 'pack_3h' }, u.token);
    expect(r.statusCode).toBe(201);
    const { checkoutUrl, paymentId } = JSON.parse(r.body);
    expect(checkoutUrl).toMatch(/\/v1\/billing\/simulated\/checkout\/sim_co_/);
    const page = await inject('GET', new URL(checkoutUrl).pathname);
    expect(page.body).toContain('PKR 2,000');

    // Paying through the hosted page redirects back to the web app; the grant waits for the webhook.
    const done = await inject('POST', new URL(checkoutUrl).pathname, 'result=pay', undefined, { 'content-type': 'application/x-www-form-urlencoded' });
    expect(done.statusCode).toBe(303);
    expect(done.headers.location).toContain(`/app/billing?checkout=done&payment=${paymentId}`);
    for (let i = 0; i < 40 && (await db.payment.findUniqueOrThrow({ where: { id: paymentId } })).status !== 'SUCCEEDED'; i++) await new Promise((x) => setTimeout(x, 50));
    const summary = JSON.parse((await inject('GET', '/v1/billing/summary', undefined, u.token)).body);
    expect(summary.balanceSeconds).toBe(3 * H + 1200); // pack plus the 20-minute trial
    expect(summary.payments[0]).toMatchObject({ id: paymentId, status: 'SUCCEEDED', refundable: true });

    const forged = await inject('POST', '/v1/billing/webhooks', JSON.stringify({ id: 'x', type: 'payment.succeeded' }), undefined, { 'content-type': 'application/json', 'x-sim-signature': `t=${Math.floor(Date.now() / 1000)},v1=${'0'.repeat(64)}` });
    expect(forged.statusCode).toBe(401);
  });

  test('a signed webhook delivered to the endpoint is applied once, however often it arrives; stale ones are refused', async () => {
    const u = await user();
    const now = new Date();
    const { paymentId, delivery } = await buy(u.id, 'pack_10h', now);
    for (let i = 0; i < 3; i++) {
      const r = await inject('POST', '/v1/billing/webhooks', delivery.body, undefined, delivery.headers);
      expect(r.statusCode).toBe(200);
    }
    expect(await db.minuteLedger.count({ where: { idempotencyKey: `grant:${paymentId}` } })).toBe(1);
    expect(await billing.spendable(u.id)).toBe(10 * H + 1200); // pack plus the trial granted at email confirmation
    const old = sim.sign({ ...delivery.event, id: 'stale-event' }, new Date(Date.now() - 10 * 60_000));
    expect((await inject('POST', '/v1/billing/webhooks', old.body, undefined, old.headers)).statusCode).toBe(401);
  });

  test('sessions need hours; usage is billed per started minute; the trial is granted once', async () => {
    const u = await user();
    await billing.ensureTrial(u.id); await billing.ensureTrial(u.id);
    expect(await billing.spendable(u.id)).toBe(1200);
    const s = await db.interviewSession.create({ data: { userId: u.id, mode: 'LIVE' } });
    expect(await billing.recordUsage(u.id, s.id, 61)).toEqual({ billedSeconds: 120 });
    await billing.recordUsage(u.id, s.id, 61); // idempotent
    expect(await billing.spendable(u.id)).toBe(1080);
    const s2 = await db.interviewSession.create({ data: { userId: u.id, mode: 'LIVE' } });
    await billing.recordUsage(u.id, s2.id, 1500); // more than is left: the rest is grace usage
    expect(await billing.spendable(u.id)).toBe(1080 - 1500);
    expect((await db.minuteLedger.findUnique({ where: { idempotencyKey: `grace:${s2.id}` } }))?.deltaSeconds).toBe(-420);
    const r = await inject('POST', '/v1/sessions', { recordingReminderAccepted: true, policyVersion: '2026-12' }, u.token);
    expect(r.statusCode).toBe(402);
    expect(JSON.parse(r.body).code).toBe('NO_HOURS');
    // Buying a pack settles the grace minutes first.
    await deliver((await buy(u.id, 'pack_3h', new Date())).delivery, new Date());
    expect(await billing.spendable(u.id)).toBe(3 * H - 420);
  });
});

describe('subscriptions', () => {
  test('monthly plan: grant, renewal, failed renewal with retry, cancel at period end', async () => {
    const u = await user();
    const t0 = new Date('2027-02-01T09:00:00Z');
    const { delivery } = await buy(u.id, 'pro_monthly', t0);
    await deliver(delivery, t0);
    let sub = await db.subscription.findFirstOrThrow({ where: { userId: u.id } });
    expect(sub).toMatchObject({ status: 'ACTIVE' });
    expect(sub.currentPeriodEnd.toISOString()).toBe('2027-03-01T09:00:00.000Z');

    const t1 = sub.currentPeriodEnd;
    await deliver(sim.renew(sub.providerSubscriptionId!, false, t1)!, t1);
    expect((await db.subscription.findUniqueOrThrow({ where: { id: sub.id } })).status).toBe('PAST_DUE');
    const t2 = addDays(t1, 3);
    await deliver(sim.renew(sub.providerSubscriptionId!, true, t2)!, t2); // a retry goes through
    sub = await db.subscription.findUniqueOrThrow({ where: { id: sub.id } });
    expect(sub.status).toBe('ACTIVE');
    expect(sub.currentPeriodEnd.toISOString()).toBe('2027-04-01T09:00:00.000Z');
    expect(await db.minuteLedger.count({ where: { userId: u.id, reason: 'PLAN_GRANT' } })).toBe(2);

    await billing.cancel(u.id, addDays(t2, 1));
    expect(sim.subscriptions.get(sub.providerSubscriptionId!)!.canceled).toBe(true);
    await billing.sweep(addDays(t2, 2), u.id);
    expect((await db.subscription.findUniqueOrThrow({ where: { id: sub.id } })).status).toBe('ACTIVE'); // until period end
    await billing.sweep(addDays(sub.currentPeriodEnd, 1), u.id);
    expect((await db.subscription.findUniqueOrThrow({ where: { id: sub.id } })).status).toBe('CANCELED');
    expect((await billing.reconcile(u.id)).problems).toEqual([]);
  });

  test('renewal that never succeeds: past due, then expired after 7 days; hours roll over one month then expire', async () => {
    const u = await user();
    const t0 = new Date('2027-05-10T00:00:00Z');
    await deliver((await buy(u.id, 'basic_monthly', t0)).delivery, t0);
    const sub = await db.subscription.findFirstOrThrow({ where: { userId: u.id } });
    await deliver(sim.renew(sub.providerSubscriptionId!, false, sub.currentPeriodEnd)!, sub.currentPeriodEnd);
    await billing.sweep(addDays(sub.currentPeriodEnd, 8), u.id);
    expect((await db.subscription.findUniqueOrThrow({ where: { id: sub.id } })).status).toBe('EXPIRED');
    // The May grant (5 h) is usable until 10 July (one month of rollover), then written off.
    expect(await billing.spendable(u.id, new Date('2027-07-09T00:00:00Z'))).toBe(5 * H);
    await billing.sweep(new Date('2027-07-11T00:00:00Z'), u.id);
    expect(await billing.spendable(u.id, new Date('2027-07-11T00:00:00Z'))).toBe(0);
    expect((await db.minuteLedger.findFirst({ where: { userId: u.id, reason: 'EXPIRY', deltaSeconds: -5 * H } }))).not.toBeNull();
  });

  test('yearly plan grants the monthly allowance each month', async () => {
    const u = await user();
    const t0 = new Date('2027-01-15T00:00:00Z');
    await deliver((await buy(u.id, 'pro_annual', t0)).delivery, t0);
    await billing.sweep(new Date('2027-04-16T00:00:00Z'), u.id);
    await billing.sweep(new Date('2027-04-16T00:00:00Z'), u.id); // idempotent
    expect(await db.minuteLedger.count({ where: { userId: u.id, reason: 'PLAN_GRANT' } })).toBe(4); // Jan, Feb, Mar, Apr
  });
});

describe('refunds and chargebacks', () => {
  test('refund within 7 days and under 30 minutes used: hours taken back, plan canceled', async () => {
    const u = await user();
    const t0 = new Date();
    const { paymentId, delivery } = await buy(u.id, 'pro_monthly', t0);
    await deliver(delivery, t0);
    const s = await db.interviewSession.create({ data: { userId: u.id, mode: 'LIVE' } });
    await billing.recordUsage(u.id, s.id, 600);
    const r = await inject('POST', '/v1/billing/refund', { paymentId }, u.token);
    expect(r.statusCode).toBe(202);
    const p = await db.payment.findUniqueOrThrow({ where: { id: paymentId } });
    await deliver(sim.refundEvent(p.providerPaymentId, new Date())!, new Date());
    expect((await db.payment.findUniqueOrThrow({ where: { id: paymentId } })).status).toBe('REFUNDED');
    expect((await db.subscription.findFirstOrThrow({ where: { userId: u.id } })).status).toBe('CANCELED');
    // The trial's 20 minutes paid for the 10 used (soonest expiry first is the trial... or the grant): either way nothing of the plan remains.
    const state = await billing.ledgerState(u.id);
    expect(state.buckets.find((b) => b.reason === 'PLAN_GRANT')!.remaining).toBe(0);
    expect((await billing.reconcile(u.id)).problems).toEqual([]);
  });

  test('no refund after 7 days or after 30 minutes of use', async () => {
    const u = await user();
    const old = addDays(new Date(), -8);
    const a = await buy(u.id, 'pack_3h', old);
    await deliver(a.delivery, old);
    expect((await inject('POST', '/v1/billing/refund', { paymentId: a.paymentId }, u.token)).statusCode).toBe(409);
    const b = await buy(u.id, 'pack_3h', new Date());
    await deliver(b.delivery, new Date());
    const s = await db.interviewSession.create({ data: { userId: u.id, mode: 'LIVE' } });
    await billing.recordUsage(u.id, s.id, 1800);
    const r = await inject('POST', '/v1/billing/refund', { paymentId: b.paymentId }, u.token);
    expect(r.statusCode).toBe(409);
    expect(JSON.parse(r.body).detail).toContain('30 minutes');
  });

  test('a chargeback takes the hours back and blocks the account', async () => {
    const u = await user();
    const { paymentId, delivery } = await buy(u.id, 'pack_10h', new Date());
    await deliver(delivery, new Date());
    const p = await db.payment.findUniqueOrThrow({ where: { id: paymentId } });
    await deliver(sim.dispute(p.providerPaymentId, new Date())!, new Date());
    expect((await db.user.findUniqueOrThrow({ where: { id: u.id } })).status).toBe('SUSPENDED');
    expect((await db.payment.findUniqueOrThrow({ where: { id: paymentId } })).status).toBe('DISPUTED');
    expect(await billing.spendable(u.id)).toBe(1200); // only the trial is left
  });
});

test('100 simulated monthly cycles reconcile to the ledger with no drift', async () => {
  // A deterministic pseudo-random mix of everything that happens to paying customers, including duplicate
  // and out-of-order webhooks, across five customers and 100 billing cycles in total.
  let seed = 42;
  const rand = () => { seed = (seed * 1103515245 + 12345) % 2 ** 31; return seed / 2 ** 31; };
  const customers = await Promise.all(Array.from({ length: 5 }, () => user()));
  const stats = { renewals: 0, failures: 0, retries: 0, refunds: 0, packs: 0, sessions: 0, duplicates: 0, reordered: 0, cancels: 0, resubscribes: 0 };
  const start = new Date('2028-01-01T08:00:00Z');
  for (const [ci, c] of customers.entries()) {
    let now = addDays(start, ci);
    await deliver((await buy(c.id, ci % 2 ? 'basic_monthly' : 'pro_monthly', now)).delivery, now);
    for (let cycle = 0; cycle < 20; cycle++) {
      let sub = await db.subscription.findFirst({ where: { userId: c.id, status: { in: ['ACTIVE', 'PAST_DUE'] } }, orderBy: { createdAt: 'desc' } });
      // During the month: a few sessions and sometimes a pack.
      for (let k = 0; k < 3; k++) {
        const s = await db.interviewSession.create({ data: { userId: c.id, mode: 'LIVE' } });
        await billing.recordUsage(c.id, s.id, Math.floor(rand() * 4 * H), addDays(now, 3 + k * 7));
        stats.sessions++;
      }
      if (rand() < 0.15) {
        const at = addDays(now, 10);
        const { delivery } = await buy(c.id, 'pack_3h', at);
        await deliver(delivery, at);
        if (rand() < 0.5) { await deliver(delivery, addDays(at, 0)); stats.duplicates++; }
        stats.packs++;
      }
      if (sub && rand() < 0.08) {
        // Refund request inside the window is only possible right after paying; model it as a dispute-free cancel.
        await billing.cancel(c.id, addDays(now, 12)); stats.cancels++;
      }
      // End of the period: renew, fail and retry, or lapse.
      const periodEnd = sub ? sub.currentPeriodEnd : addMonths(now, 1);
      if (sub && !sub.cancelAtPeriodEnd && !(await db.subscription.findUniqueOrThrow({ where: { id: sub.id } })).cancelAtPeriodEnd) {
        const roll = rand();
        if (roll < 0.75) {
          const d = sim.renew(sub.providerSubscriptionId!, true, periodEnd)!;
          await deliver(d, periodEnd); stats.renewals++;
          if (rand() < 0.3) { await deliver(d, addDays(periodEnd, 1)); stats.duplicates++; }
        } else if (roll < 0.95) {
          const fail = sim.renew(sub.providerSubscriptionId!, false, periodEnd)!;
          const retry = sim.renew(sub.providerSubscriptionId!, true, addDays(periodEnd, 2))!;
          if (rand() < 0.5) { await deliver(retry, addDays(periodEnd, 2)); await deliver(fail, addDays(periodEnd, 2)); stats.reordered++; }
          else { await deliver(fail, periodEnd); await deliver(retry, addDays(periodEnd, 2)); }
          stats.failures++; stats.retries++;
        } else {
          await deliver(sim.renew(sub.providerSubscriptionId!, false, periodEnd, true)!, periodEnd); stats.failures++;
        }
      }
      now = addMonths(periodEnd, 0);
      await billing.sweep(addDays(now, 8), c.id);
      // Customers without a plan come back after a while.
      sub = await db.subscription.findFirst({ where: { userId: c.id, status: { in: ['ACTIVE', 'PAST_DUE'] } } });
      if (!sub && rand() < 0.6) { const at = addDays(now, 9); await deliver((await buy(c.id, 'pro_monthly', at)).delivery, at); stats.resubscribes++; now = at; }
      else now = addDays(now, 1);
    }
    // A refund on the latest payment, if it is still inside the window.
    const last = await db.payment.findFirst({ where: { userId: c.id, status: 'SUCCEEDED' }, orderBy: { createdAt: 'desc' } });
    if (last && ci === 0) {
      const at = addDays(last.createdAt, 1);
      try { await billing.requestRefund(c.id, last.id, at); await deliver(sim.refundEvent(last.providerPaymentId, at)!, at); stats.refunds++; } catch { /* over 30 minutes used: not eligible, which is correct */ }
    }
  }
  const results = await Promise.all(customers.map((c) => billing.reconcile(c.id)));
  console.log(`billing cycles: ${JSON.stringify(stats)}; ledger sums ${results.map((r) => r.ledgerSum).join(', ')}`);
  for (const r of results) expect(r.problems).toEqual([]);
  // Every succeeded payment granted exactly once; no grant without a payment.
  for (const c of customers) {
    const paid = await db.payment.count({ where: { userId: c.id, status: { in: ['SUCCEEDED', 'REFUNDED'] } } });
    const grants = await db.minuteLedger.count({ where: { userId: c.id, idempotencyKey: { startsWith: 'grant:' } } });
    expect(grants).toBe(paid);
  }
  expect(stats.renewals + stats.failures).toBeGreaterThanOrEqual(60);
}, 240_000);
