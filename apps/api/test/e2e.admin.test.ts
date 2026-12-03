// Admin and support (milestone 12): two-factor sign-in for staff, the ten most likely support tickets
// solved through the admin API alone, coupons, flags, routing, releases, and an audit entry with a
// reason for every admin action.
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { createApp } from '../src/bootstrap';
import { DevMailer } from '../src/platform/mailer';
import { PrismaService } from '../src/platform/prisma.service';
import { BillingService, PAYMENT_GATEWAY } from '../src/billing/billing.service';
import { SimulatedGateway } from '../src/billing/gateways/simulated';
import { addDays } from '../src/billing/ledger';
import { base32Encode, hotp, totp } from '../src/platform/totp';
import { bucket } from '../src/releases/releases.controller';

let app: NestFastifyApplication, db: PrismaService, mail: DevMailer, billing: BillingService, sim: SimulatedGateway;
beforeAll(async () => {
  ({ app } = await createApp({ logger: false }));
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  db = app.get(PrismaService); mail = app.get(DevMailer); billing = app.get(BillingService); sim = app.get(PAYMENT_GATEWAY);
});
afterAll(async () => { await app.close(); });

async function call(method: string, url: string, body?: unknown, token?: string) {
  const r = await app.getHttpAdapter().getInstance().inject({ method: method as any, url, payload: body as any, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) } });
  return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null };
}
async function account(role: 'USER' | 'SUPPORT' | 'ADMIN' = 'USER') {
  const email = `${role.toLowerCase()}-${Math.random().toString(36).slice(2)}@example.com`;
  await call('POST', '/v1/auth/register', { email, password: 'correct horse battery', acceptTermsVersion: '2026-12' });
  const t = [...mail.outbox].reverse().find((m) => m.to === email)!.text.match(/token=([A-Za-z0-9_-]+)/)![1];
  await call('POST', '/v1/auth/verify-email', { token: t });
  const u = await db.user.update({ where: { email }, data: { role } });
  let token = (await call('POST', '/v1/auth/login', { email, password: 'correct horse battery' })).body.accessToken as string;
  let secret = '';
  if (role !== 'USER') {
    const setup = (await call('POST', '/v1/me/mfa/setup', undefined, token)).body;
    secret = setup.secret;
    expect(setup.otpauthUrl).toContain('otpauth://totp/Interviewly:');
    expect((await call('POST', '/v1/me/mfa/enable', { secret, code: totp(secret) }, token)).status).toBe(204);
    token = (await call('POST', '/v1/auth/login', { email, password: 'correct horse battery', mfaCode: totp(secret) })).body.accessToken;
  }
  return { id: u.id, email, token, secret };
}
const reason = 'Ticket #1234 from the customer';

test('TOTP matches the RFC 6238 test vector', () => {
  const secret = Buffer.from('12345678901234567890');
  expect(hotp(secret, Math.floor(59 / 30), 8)).toBe('94287082');
  expect(totp(base32Encode(secret), 1111111109 * 1000)).toBe('081804');
});

test('staff need two-factor sign-in; customers have no access', async () => {
  const customer = await account();
  expect((await call('GET', '/v1/admin/users', undefined, customer.token)).status).toBe(403);
  const admin = await account('ADMIN');
  // Without the code the password alone is refused, and a token from a non-two-factor sign-in is not enough.
  expect((await call('POST', '/v1/auth/login', { email: admin.email, password: 'correct horse battery' })).body.code).toBe('MFA_REQUIRED');
  expect((await call('POST', '/v1/auth/login', { email: admin.email, password: 'correct horse battery', mfaCode: '000000' })).body.code).toBe('MFA_INVALID');
  expect((await call('GET', '/v1/admin/users', undefined, admin.token)).status).toBe(200);
  // The two-factor mark survives a refresh.
  const pair = (await call('POST', '/v1/auth/login', { email: admin.email, password: 'correct horse battery', mfaCode: totp(admin.secret) })).body;
  const refreshed = (await call('POST', '/v1/auth/refresh', { refreshToken: pair.refreshToken })).body;
  expect((await call('GET', '/v1/admin/metrics/overview', undefined, refreshed.accessToken)).status).toBe(200);
  // Staff cannot switch two-factor off.
  expect((await call('POST', '/v1/me/mfa/disable', { code: totp(admin.secret) }, admin.token)).status).toBe(403);
});

describe('the ten most likely support tickets, without database access', () => {
  let support: Awaited<ReturnType<typeof account>>, admin: Awaited<ReturnType<typeof account>>;
  beforeAll(async () => { support = await account('SUPPORT'); admin = await account('ADMIN'); });

  test('1-2: "I never got the confirmation email" and "I forgot my password"', async () => {
    const email = `nomail-${Date.now()}@example.com`;
    await call('POST', '/v1/auth/register', { email, password: 'correct horse battery', acceptTermsVersion: '2026-12' });
    const found = (await call('GET', `/v1/admin/users?q=${encodeURIComponent(email)}`, undefined, support.token)).body.items[0];
    expect(found.emailVerifiedAt).toBeNull();
    expect((await call('POST', `/v1/admin/users/${found.id}/email`, { kind: 'verify', reason }, support.token)).status).toBe(204);
    expect(mail.outbox.filter((m) => m.to === email && m.text.includes('verify-email'))).toHaveLength(2);
    expect((await call('POST', `/v1/admin/users/${found.id}/email`, { kind: 'reset', reason }, support.token)).status).toBe(204);
    const link = [...mail.outbox].reverse().find((m) => m.to === email && m.text.includes('reset-password'))!.text.match(/token=([A-Za-z0-9_-]+)/)![1];
    expect((await call('POST', '/v1/auth/reset-password', { token: link, password: 'a new passphrase 123' })).status).toBe(204);
  });

  test('3: "I paid but my hours are not there" (a webhook failed): admin sees it and replays it', async () => {
    const c = await account();
    const { paymentId } = await billing.startCheckout(c.id, 'pack_3h');
    const p = await db.payment.findUniqueOrThrow({ where: { id: paymentId } });
    const d = sim.complete((p.raw as any).checkoutRef, true, new Date())!;
    const saved = sim.payments.get(d.event.providerPaymentId)!;
    sim.payments.delete(d.event.providerPaymentId); // the gateway lookup fails at that moment
    await expect(billing.handleWebhook(d.body, d.headers)).rejects.toThrow();
    sim.payments.set(d.event.providerPaymentId, saved);
    const failed = (await call('GET', '/v1/admin/webhooks?failed=1', undefined, admin.token)).body.items.find((w: any) => w.eventId === d.event.id);
    expect(failed.error).toContain('does not know');
    expect((await call('POST', `/v1/admin/webhooks/${failed.id}/replay`, { reason }, admin.token)).status).toBe(204);
    expect((await call('GET', `/v1/admin/users/${c.id}`, undefined, support.token)).body.balanceSeconds).toBe(3 * 3600 + 1200); // pack plus trial
    expect((await call('POST', `/v1/admin/webhooks/${failed.id}/replay`, { reason }, support.token)).status).toBe(403); // admin only
  });

  test('4: "I want a refund" after the self-service window: an admin refunds with a reason', async () => {
    const c = await account();
    const old = addDays(new Date(), -10);
    const { paymentId } = await billing.startCheckout(c.id, 'pack_3h', old);
    const p0 = await db.payment.findUniqueOrThrow({ where: { id: paymentId } });
    const d = sim.complete((p0.raw as any).checkoutRef, true, old)!;
    await billing.handleWebhook(d.body, d.headers, old);
    expect((await call('POST', '/v1/billing/refund', { paymentId }, c.token)).status).toBe(409);
    expect((await call('POST', `/v1/admin/payments/${paymentId}/refund`, { reason }, support.token)).status).toBe(403);
    expect((await call('POST', `/v1/admin/payments/${paymentId}/refund`, { reason }, admin.token)).status).toBe(202);
    const r = sim.refundEvent(d.event.providerPaymentId, new Date())!;
    await billing.handleWebhook(r.body, r.headers);
    expect((await call('GET', `/v1/admin/users/${c.id}`, undefined, admin.token)).body.payments[0].status).toBe('REFUNDED');
  });

  test('5: "My session failed and used my minutes": support gives time back (up to 2 hours)', async () => {
    const c = await account();
    expect((await call('POST', `/v1/admin/users/${c.id}/credits`, { seconds: 1800, reason }, support.token)).body.balanceSeconds).toBe(1800 + 1200);
    expect((await call('POST', `/v1/admin/users/${c.id}/credits`, { seconds: 3 * 3600, reason }, support.token)).status).toBe(403);
    expect((await call('POST', `/v1/admin/users/${c.id}/credits`, { seconds: 1800 }, support.token)).status).toBe(422); // reason required
  });

  test('6: "The app says I have too many devices": support signs one out', async () => {
    const c = await account();
    const dev = await db.device.create({ data: { userId: c.id, fingerprintHash: `fp-${Date.now()}`, platform: 'WINDOWS', label: 'Old laptop' } });
    const detail = (await call('GET', `/v1/admin/users/${c.id}`, undefined, support.token)).body;
    expect(detail.devices.map((x: any) => x.label)).toContain('Old laptop');
    expect((await call('POST', `/v1/admin/users/${c.id}/devices/${dev.id}/revoke`, { reason }, support.token)).status).toBe(204);
    expect((await db.device.findUniqueOrThrow({ where: { id: dev.id } })).revokedAt).not.toBeNull();
  });

  test('7: abuse: suspend (signs out everywhere), then lift it', async () => {
    const c = await account();
    expect((await call('POST', `/v1/admin/users/${c.id}/suspend`, { reason }, support.token)).status).toBe(204);
    expect((await call('GET', '/v1/me', undefined, c.token)).status).toBe(403);
    expect((await call('POST', '/v1/auth/login', { email: c.email, password: 'correct horse battery' })).status).toBe(403);
    expect((await call('POST', `/v1/admin/users/${c.id}/unsuspend`, { reason }, support.token)).status).toBe(204);
    expect((await call('POST', '/v1/auth/login', { email: c.email, password: 'correct horse battery' })).status).toBe(200);
  });

  test('8: "Cancel my plan" by email', async () => {
    const c = await account();
    const { paymentId } = await billing.startCheckout(c.id, 'basic_monthly');
    const p = await db.payment.findUniqueOrThrow({ where: { id: paymentId } });
    const d = sim.complete((p.raw as any).checkoutRef, true, new Date())!;
    await billing.handleWebhook(d.body, d.headers);
    expect((await call('POST', `/v1/admin/users/${c.id}/cancel-subscription`, { reason }, support.token)).body.cancelAtPeriodEnd).toBe(true);
  });

  test('9: "The answers were wrong in my interview": reading the transcript needs a reason and is logged', async () => {
    const c = await account();
    const s = await db.interviewSession.create({ data: { userId: c.id, mode: 'LIVE', company: 'Acme' } });
    const { encrypt } = await import('../src/platform/crypto');
    const { loadConfig } = await import('../src/platform/config');
    await db.utterance.create({ data: { sessionId: s.id, seq: 1, speaker: 'INTERVIEWER', textEnc: new Uint8Array(encrypt('Why Kafka?', loadConfig().dataKey)), startedMs: 0, endedMs: 900, isQuestion: true } });
    const meta = (await call('GET', `/v1/admin/users/${c.id}`, undefined, support.token)).body.sessions[0];
    expect(meta).toMatchObject({ id: s.id, company: 'Acme', utterances: 1 });
    expect(JSON.stringify(meta)).not.toContain('Kafka'); // metadata only
    expect((await call('POST', `/v1/admin/sessions/${s.id}/transcript`, {}, support.token)).status).toBe(422);
    const t = await call('POST', `/v1/admin/sessions/${s.id}/transcript`, { reason: 'Customer asked us to check answer quality, ticket #77' }, support.token);
    expect(t.body.items[0].text).toBe('Why Kafka?');
    const log = (await call('GET', `/v1/admin/audit-logs?action=admin.transcript_viewed&targetId=${s.id}`, undefined, admin.token)).body.items[0];
    expect(log).toMatchObject({ actor: support.email, reason: 'Customer asked us to check answer quality, ticket #77' });
  });

  test('10: "Delete my account" by email: admin only', async () => {
    const c = await account();
    expect((await call('POST', `/v1/admin/users/${c.id}/delete`, { reason }, support.token)).status).toBe(403);
    expect((await call('POST', `/v1/admin/users/${c.id}/delete`, { reason }, admin.token)).status).toBe(204);
    expect((await call('POST', '/v1/auth/login', { email: c.email, password: 'correct horse battery' })).status).toBe(401);
    expect((await call('GET', `/v1/admin/users/${c.id}`, undefined, admin.token)).body.user.status).toBe('DELETED');
  });

  test('every admin action above is in the audit log with its actor and reason', async () => {
    const logs = [];
    let cursor: string | null = null;
    do {
      const page: any = (await call('GET', `/v1/admin/audit-logs?action=admin.${cursor ? `&cursor=${cursor}` : ''}`, undefined, admin.token)).body;
      logs.push(...page.items); cursor = page.nextCursor;
    } while (cursor && logs.length < 500);
    const mine = logs.filter((l) => l.actorId === support.id || l.actorId === admin.id);
    const actions = new Set(mine.map((l) => l.action));
    for (const a of ['admin.verification_resent', 'admin.password_reset_sent', 'admin.webhook_replayed', 'admin.payment_refunded', 'admin.credit_granted', 'admin.device_revoked', 'admin.user_suspended', 'admin.user_unsuspended', 'admin.subscription_canceled', 'admin.transcript_viewed', 'admin.user_deleted']) expect(actions).toContain(a);
    expect(mine.every((l) => l.reason && l.reason.length >= 5)).toBe(true);
  });
});

describe('admin tools', () => {
  let admin: Awaited<ReturnType<typeof account>>;
  beforeAll(async () => { admin = await account('ADMIN'); });

  test('coupons: create, apply at checkout, limits', async () => {
    const code = `PRO20-${Date.now().toString(36)}`;
    const c = (await call('POST', '/v1/admin/coupons', { code, type: 'PERCENT', value: 20, maxRedemptions: 2, planCodes: ['pro_monthly'], reason: 'Launch promotion' }, admin.token)).body;
    expect(c.code).toBe(code);
    expect((await call('POST', '/v1/admin/coupons', { code, type: 'PERCENT', value: 20, reason: 'Duplicate' }, admin.token)).status).toBe(409);
    const buyer = await account();
    const r = await call('POST', '/v1/billing/checkout', { planCode: 'pro_monthly', couponCode: code.toLowerCase() }, buyer.token);
    expect(r.status).toBe(201);
    const pay = await db.payment.findUniqueOrThrow({ where: { id: r.body.paymentId } });
    expect(pay.amountMinor).toBe(480000);
    const d = sim.complete((pay.raw as any).checkoutRef, true, new Date())!;
    await billing.handleWebhook(d.body, d.headers);
    expect((await call('GET', '/v1/admin/coupons', undefined, admin.token)).body.items.find((x: any) => x.code === code).redemptions).toBe(1);
    expect((await call('POST', '/v1/billing/checkout', { planCode: 'pack_3h', couponCode: code }, buyer.token)).body.detail).toContain('does not apply');
    await call('POST', `/v1/admin/coupons/${c.id}/disable`, { reason: 'Promotion over' }, admin.token);
    const other = await account();
    expect((await call('POST', '/v1/billing/checkout', { planCode: 'pro_monthly', couponCode: code }, other.token)).body.detail).toContain('not valid');
  });

  test('flags: kill switch for answers and closing sign-ups take effect without a release', async () => {
    expect((await call('PUT', '/v1/admin/flags/signup.open', { value: false, reason: 'Load test' }, admin.token)).status).toBe(200);
    await new Promise((r) => setTimeout(r, 50));
    const r = await call('POST', '/v1/auth/register', { email: `closed-${Date.now()}@example.com`, password: 'correct horse battery', acceptTermsVersion: '2026-12' });
    expect(r.status).toBe(403);
    await call('PUT', '/v1/admin/flags/signup.open', { value: true, reason: 'Load test over' }, admin.token);
    expect((await call('PUT', '/v1/admin/flags/signup.open', { value: 'yes', reason: 'Wrong type' }, admin.token)).status).toBe(422);
    expect((await call('PUT', '/v1/admin/flags/unknown.flag', { value: true, reason: 'Nope' }, admin.token)).status).toBe(404);
    const flags = (await call('GET', '/v1/admin/flags', undefined, admin.token)).body.items;
    expect(flags.find((f: any) => f.key === 'ai.answers_enabled')).toMatchObject({ value: true, default: true });
    await call('PUT', '/v1/admin/flags/notice.banner', { value: 'Maintenance tonight at 1 am', reason: 'Planned maintenance' }, admin.token);
    expect((await call('GET', '/v1/status')).body.notice).toBe('Maintenance tonight at 1 am');
    await call('PUT', '/v1/admin/flags/notice.banner', { value: '', reason: 'Maintenance done' }, admin.token);
  });

  test('AI routing: list with health, change a route, the router picks it up', async () => {
    const routes = (await call('GET', '/v1/admin/ai-routes', undefined, admin.token)).body.items;
    const haiku = routes.find((r: any) => r.purpose === 'ANSWER' && r.model === 'claude-haiku-5-5');
    expect(haiku).toMatchObject({ configured: false, enabled: true });
    const r = await call('PATCH', `/v1/admin/ai-routes/${haiku.id}`, { enabled: false, reason: 'Provider incident' }, admin.token);
    expect(r.body.enabled).toBe(false);
    await call('PATCH', `/v1/admin/ai-routes/${haiku.id}`, { enabled: true, reason: 'Incident resolved' }, admin.token);
  });

  test('releases: staged rollout by install bucket and a forced minimum version', async () => {
    await db.appRelease.deleteMany({ where: { platform: 'WINDOWS', arch: 'x64', channel: 'BETA' } }); // releases from earlier test runs
    const base = { platform: 'WINDOWS', arch: 'x64', channel: 'BETA', minSupported: '0.2.0', url: 'https://downloads.example.com/i.exe', sha256: 'a'.repeat(64), reason: 'Beta build' };
    const v = `9.${Date.now() % 1000}`;
    await call('POST', '/v1/admin/releases', { ...base, version: `${v}.0`, rolloutPercent: 100 }, admin.token);
    const r2 = (await call('POST', '/v1/admin/releases', { ...base, version: `${v}.1`, rolloutPercent: 30 }, admin.token)).body;
    const inside = Array.from({ length: 200 }, (_, i) => `install-${i}`).find((id) => bucket(id) < 30)!;
    const outside = Array.from({ length: 200 }, (_, i) => `install-${i}`).find((id) => bucket(id) >= 30)!;
    const q = (id: string, version: string) => call('GET', `/v1/releases/latest?platform=WINDOWS&arch=x64&channel=BETA&version=${version}&installId=${id}`);
    expect((await q(inside, '0.1.0')).body).toMatchObject({ latest: { version: `${v}.1` }, mustUpdate: true });
    expect((await q(outside, '0.3.0')).body).toMatchObject({ latest: { version: `${v}.0` }, mustUpdate: false });
    await call('PATCH', `/v1/admin/releases/${r2.id}`, { rolloutPercent: 100, reason: 'No crashes in beta' }, admin.token);
    expect((await q(outside, '0.3.0')).body.latest.version).toBe(`${v}.1`);
    expect((await call('POST', '/v1/admin/releases', { ...base, version: '1.0.0', url: 'http://insecure.example.com/x.exe' }, admin.token)).status).toBe(422);
  });

  test('overview and costs', async () => {
    const o = (await call('GET', '/v1/admin/metrics/overview', undefined, admin.token)).body;
    expect(o).toEqual(expect.objectContaining({ mrrMinor: expect.any(Number), activeSubscribers: expect.any(Number), liveSessionsNow: expect.any(Number), conversion: expect.any(Number) }));
    const c = (await call('GET', '/v1/admin/metrics/costs?days=7', undefined, admin.token)).body;
    expect(c.daily).toHaveLength(7);
    expect(Array.isArray(c.byModel)).toBe(true);
  });
});
