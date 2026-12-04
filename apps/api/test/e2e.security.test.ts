// Security and privacy checks (milestone 16): data export, real deletion, retention, access control across
// every resource type, rate limits, token tampering.
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { createApp } from '../src/bootstrap';
import { DevMailer } from '../src/platform/mailer';
import { PrismaService } from '../src/platform/prisma.service';
import { DocumentsService } from '../src/documents/documents.service';
import { PrivacyService } from '../src/privacy/privacy.service';
import { encrypt, signJwt } from '../src/platform/crypto';
import { loadConfig } from '../src/platform/config';

let app: NestFastifyApplication, db: PrismaService;
beforeAll(async () => { ({ app } = await createApp({ logger: false })); await app.init(); await app.getHttpAdapter().getInstance().ready(); db = app.get(PrismaService); });
afterAll(async () => { await app.get(DocumentsService).idle(); await app.close(); });

const call = async (method: string, url: string, body?: unknown, token?: string, headers: Record<string, string> = {}) => {
  const r = await app.getHttpAdapter().getInstance().inject({ method: method as any, url, payload: body as any, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...headers } });
  return { status: r.statusCode, body: r.body && r.headers['content-type']?.toString().includes('json') ? JSON.parse(r.body) : r.body, headers: r.headers };
};
async function user(email = `sec-${Math.random().toString(36).slice(2)}@example.com`) {
  await call('POST', '/v1/auth/register', { email, password: 'correct horse battery', acceptTermsVersion: '2026-12' });
  const t = [...app.get(DevMailer).outbox].reverse().find((m) => m.to === email)!.text.match(/token=([A-Za-z0-9_-]+)/)![1];
  await call('POST', '/v1/auth/verify-email', { token: t });
  const token = (await call('POST', '/v1/auth/login', { email, password: 'correct horse battery' })).body.accessToken as string;
  return { email, token, id: (await db.user.findUniqueOrThrow({ where: { email } })).id };
}
const key = loadConfig().dataKey;
async function withContent(u: { id: string; token: string }) {
  await call('POST', '/v1/documents', { kind: 'RESUME', title: 'CV', text: 'Sara Ahmed, backend engineer at Indus Ledger since 2021. Led the PostgreSQL migration.' }, u.token);
  await app.get(DocumentsService).idle();
  const s = await db.interviewSession.create({ data: { userId: u.id, mode: 'LIVE', company: 'Acme', status: 'ENDED', endedAt: new Date() } });
  await db.utterance.create({ data: { sessionId: s.id, seq: 1, speaker: 'INTERVIEWER', textEnc: new Uint8Array(encrypt('Why Kafka?', key)), startedMs: 0, endedMs: 1, isQuestion: true } });
  await db.answer.create({ data: { sessionId: s.id, tier: 'FAST', model: 'fake', status: 'DONE', textEnc: new Uint8Array(encrypt('Because of replay.', key)) } });
  await call('PATCH', '/v1/me/settings', { customInstructions: 'Mention my AWS certificate.' }, u.token);
  return s;
}

describe('data export', () => {
  test('contains the account, documents, transcripts, answers, settings, payments and ledger, decrypted', async () => {
    const u = await user();
    const s = await withContent(u);
    const r = await call('GET', '/v1/me/export', undefined, u.token);
    expect(r.status).toBe(200);
    expect(String(r.headers['content-disposition'])).toMatch(/attachment; filename="interviewly-data-/);
    const d = r.body;
    expect(d.account.email).toBe(u.email);
    expect(d.documents[0].text).toContain('Indus Ledger');
    expect(d.sessions.find((x: any) => x.id === s.id).transcript[0].text).toBe('Why Kafka?');
    expect(d.sessions.find((x: any) => x.id === s.id).answers[0].text).toBe('Because of replay.');
    expect(d.settings.customInstructions).toBe('Mention my AWS certificate.');
    expect(d.hourLedger[0]).toMatchObject({ reason: 'TRIAL_GRANT', deltaSeconds: 1200 });
    expect(JSON.stringify(d)).not.toMatch(/passwordHash|mfaSecret|tokenHash/);
  });
  test('needs sign-in and only ever returns the caller\'s data', async () => {
    expect((await call('GET', '/v1/me/export')).status).toBe(401);
    const a = await user(), b = await user();
    await withContent(a);
    const d = (await call('GET', '/v1/me/export', undefined, b.token)).body;
    expect(d.documents).toHaveLength(0);
    expect(JSON.stringify(d)).not.toContain('Indus Ledger');
  });
});

describe('deletion', () => {
  test('removes content now, keeps anonymised accounting records, frees the email, signs out everywhere', async () => {
    const u = await user();
    const s = await withContent(u);
    expect((await call('DELETE', '/v1/me', undefined, u.token)).body).toEqual({ status: 'deleted' });
    expect(await db.document.count({ where: { userId: u.id } })).toBe(0);
    expect(await db.utterance.count({ where: { sessionId: s.id } })).toBe(0);
    expect(await db.answer.count({ where: { sessionId: s.id } })).toBe(0);
    expect(await db.userSettings.count({ where: { userId: u.id } })).toBe(0);
    expect(await db.refreshToken.count({ where: { userId: u.id } })).toBe(0);
    const row = await db.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(row).toMatchObject({ status: 'DELETED', name: null, passwordHash: null, email: `deleted-${u.id}@deleted.invalid` });
    expect(await db.minuteLedger.count({ where: { userId: u.id } })).toBeGreaterThan(0); // kept for accounting
    expect((await db.interviewSession.findUniqueOrThrow({ where: { id: s.id } })).company).toBeNull();
    // The same address can sign up again as a new account.
    expect((await call('POST', '/v1/auth/register', { email: u.email, password: 'another passphrase 1', acceptTermsVersion: '2026-12' })).status).toBe(201);
    expect((await call('GET', '/v1/me', undefined, u.token)).status).toBe(401);
  });
});

describe('retention', () => {
  test('transcripts, answers and reports go once a session is past the user\'s retention period', async () => {
    const u = await user();
    await call('PATCH', '/v1/me/settings', { retentionDays: 7 }, u.token);
    const old = await db.interviewSession.create({ data: { userId: u.id, mode: 'LIVE', status: 'ENDED', endedAt: new Date(Date.now() - 8 * 86_400_000) } });
    const recent = await db.interviewSession.create({ data: { userId: u.id, mode: 'LIVE', status: 'ENDED', endedAt: new Date(Date.now() - 2 * 86_400_000) } });
    for (const s of [old, recent]) await db.utterance.create({ data: { sessionId: s.id, seq: 1, speaker: 'INTERVIEWER', textEnc: new Uint8Array(encrypt('hello', key)), startedMs: 0, endedMs: 1 } });
    await app.get(PrivacyService).sweepRetention();
    expect(await db.utterance.count({ where: { sessionId: old.id } })).toBe(0);
    expect(await db.utterance.count({ where: { sessionId: recent.id } })).toBe(1);
    expect((await db.interviewSession.findUniqueOrThrow({ where: { id: recent.id } })).retentionUntil).not.toBeNull();
  });
});

describe('access control', () => {
  test('one user cannot read or change another user\'s resources (every resource type)', async () => {
    const a = await user(), b = await user();
    const s = await withContent(a);
    const doc = (await call('GET', '/v1/documents', undefined, a.token)).body.items[0];
    const mock = (await call('POST', '/v1/mock-sessions', { count: 2 }, a.token)).body;
    const pay = await db.payment.create({ data: { userId: a.id, provider: 'MANUAL', providerPaymentId: `p-${Date.now()}`, amountMinor: 1000, currency: 'PKR', kind: 'HOUR_PACK', status: 'SUCCEEDED', raw: {} } });
    const dev = await db.device.create({ data: { userId: a.id, fingerprintHash: `fp-${Date.now()}`, platform: 'WINDOWS' } });
    const attempts: [string, string, unknown?][] = [
      ['GET', `/v1/sessions/${s.id}`], ['GET', `/v1/sessions/${s.id}/transcript`], ['POST', `/v1/sessions/${s.id}/ticket`, {}], ['POST', `/v1/sessions/${s.id}/end`, {}],
      ['GET', `/v1/documents/${doc.id}`], ['DELETE', `/v1/documents/${doc.id}`], ['POST', `/v1/documents/${doc.id}/reprocess`, {}],
      ['GET', `/v1/mock-sessions/${mock.session.id}`], ['GET', `/v1/mock-sessions/${mock.session.id}/report`], ['POST', `/v1/mock-sessions/${mock.session.id}/finish`, {}], ['POST', `/v1/mock-sessions/${mock.session.id}/ticket`, {}],
      ['POST', '/v1/billing/refund', { paymentId: pay.id }], ['DELETE', `/v1/me/devices/${dev.id}`],
    ];
    for (const [m, url, body] of attempts) {
      const r = await call(m, url, body, b.token);
      expect([403, 404]).toContain(r.status);
    }
    // Nothing changed for the owner.
    expect((await call('GET', `/v1/documents/${doc.id}`, undefined, a.token)).status).toBe(200);
    expect((await db.device.findUniqueOrThrow({ where: { id: dev.id } })).revokedAt).toBeNull();
  });

  test('tampered, unsigned, expired and wrongly signed tokens are refused', async () => {
    const u = await user();
    const cfg = loadConfig();
    const [h, p, sig] = u.token.split('.');
    const payload = JSON.parse(Buffer.from(p, 'base64url').toString());
    const forgedRole = `${h}.${Buffer.from(JSON.stringify({ ...payload, role: 'ADMIN' })).toString('base64url')}.${sig}`;
    const none = `${Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url')}.${p}.`;
    const expired = signJwt({ sub: u.id, role: 'USER' }, cfg.JWT_SECRET, 60, Date.now() - 3_600_000);
    const otherKey = signJwt({ sub: u.id, role: 'ADMIN' }, 'some-other-secret-that-is-also-long-enough-123', 600);
    for (const t of [forgedRole, none, expired, otherKey]) expect((await call('GET', '/v1/me', undefined, t)).status).toBe(401);
    expect((await call('GET', '/v1/admin/users', undefined, otherKey)).status).toBe(401);
  });
});

describe('rate limits (enabled for this test)', () => {
  test('sign-in attempts are limited per address', async () => {
    process.env.THROTTLE_IN_TEST = '1';
    try {
      const statuses: number[] = [];
      for (let i = 0; i < 12; i++) statuses.push((await call('POST', '/v1/auth/login', { email: 'nobody@example.com', password: 'wrong password 1' }, undefined, { 'x-forwarded-for': '203.0.113.9' })).status);
      expect(statuses.slice(0, 10).every((s) => s === 401)).toBe(true);
      expect(statuses.slice(10)).toEqual([429, 429]);
    } finally { delete process.env.THROTTLE_IN_TEST; }
  });
});

describe('headers', () => {
  test('API responses carry defensive headers and no framework banner', async () => {
    const r = await call('GET', '/health');
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['x-frame-options']).toBe('DENY');
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.headers['x-powered-by']).toBeUndefined();
  });
});
