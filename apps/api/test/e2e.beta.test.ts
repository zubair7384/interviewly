// Beta release (milestone 17): invite-only sign-up, the feedback loop (submit, triage list, top issues),
// feedback in data export and deletion, and the update manifest the desktop app checks.
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { randomUUID } from 'node:crypto';
import { createApp } from '../src/bootstrap';
import { DevMailer } from '../src/platform/mailer';
import { PrismaService } from '../src/platform/prisma.service';
import { FlagsService } from '../src/flags/flags.service';
import { totp } from '../src/platform/totp';

let app: NestFastifyApplication, db: PrismaService, mail: DevMailer;
beforeAll(async () => {
  ({ app } = await createApp({ logger: false }));
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  db = app.get(PrismaService); mail = app.get(DevMailer);
});
afterAll(async () => { await app.close(); });

async function call(method: string, url: string, body?: unknown, token?: string) {
  const r = await app.getHttpAdapter().getInstance().inject({ method: method as any, url, payload: body as any, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) } });
  return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null };
}
const password = 'correct horse battery';
async function account(role: 'USER' | 'ADMIN' = 'USER') {
  const email = `beta-${role.toLowerCase()}-${Math.random().toString(36).slice(2)}@example.com`;
  expect((await call('POST', '/v1/auth/register', { email, password, acceptTermsVersion: '2026-12' })).status).toBe(201);
  const t = [...mail.outbox].reverse().find((m) => m.to === email)!.text.match(/token=([A-Za-z0-9_-]+)/)![1];
  await call('POST', '/v1/auth/verify-email', { token: t });
  const u = await db.user.update({ where: { email }, data: { role } });
  let token = (await call('POST', '/v1/auth/login', { email, password })).body.accessToken as string;
  if (role !== 'USER') {
    const { secret } = (await call('POST', '/v1/me/mfa/setup', undefined, token)).body;
    await call('POST', '/v1/me/mfa/enable', { secret, code: totp(secret) }, token);
    token = (await call('POST', '/v1/auth/login', { email, password, mfaCode: totp(secret) })).body.accessToken;
  }
  return { id: u.id, email, token };
}
const setFlag = async (admin: string, key: string, value: unknown) => {
  expect((await call('PUT', `/v1/admin/flags/${key}`, { value, reason: 'Beta cohort setup' }, admin)).status).toBe(200);
  (app.get(FlagsService) as any).cache = null;
};

test('invite-only sign-up: closed sign-ups accept a listed invite code (any case) and refuse others', async () => {
  const admin = await account('ADMIN');
  await setFlag(admin.token, 'signup.invite_codes', 'BETA-LAHORE, beta-karachi');
  await setFlag(admin.token, 'signup.open', false);
  try {
    const reg = (inviteCode?: string) => call('POST', '/v1/auth/register', { email: `inv-${randomUUID()}@example.com`, password, acceptTermsVersion: '2026-12', ...(inviteCode !== undefined ? { inviteCode } : {}) });
    const none = await reg();
    expect(none.status).toBe(403);
    expect(none.body.detail).toContain('invite-only');
    const wrong = await reg('BETA-ISLAMABAD');
    expect(wrong.status).toBe(403);
    expect(wrong.body.detail).toContain('not valid');
    const ok = await reg('Beta-Karachi ');
    expect(ok.status).toBe(201);
    const audit = await db.auditLog.findFirst({ where: { action: 'user.registered', targetId: ok.body.id } });
    expect((audit!.meta as any).inviteCode).toBe('BETA-KARACHI');
    // No codes configured: sign-ups are simply paused.
    await setFlag(admin.token, 'signup.invite_codes', '');
    expect((await reg('BETA-KARACHI')).body.detail).toContain('paused');
  } finally {
    await setFlag(admin.token, 'signup.open', true);
    await setFlag(admin.token, 'signup.invite_codes', '');
  }
});

test('feedback: users submit, staff list, rank top issues and triage with a reason; message encrypted', async () => {
  const user = await account(), other = await account(), admin = await account('ADMIN');
  expect((await call('POST', '/v1/feedback', { category: 'AUDIO', rating: 2, source: 'DESKTOP' })).status).toBe(401);
  expect((await call('POST', '/v1/feedback', { category: 'AUDIO', source: 'DESKTOP' }, user.token)).status).toBe(422); // neither rating nor message
  expect((await call('POST', '/v1/feedback', { category: 'AUDIO', rating: 6, source: 'DESKTOP' }, user.token)).status).toBe(422);
  expect((await call('POST', '/v1/feedback', { category: 'AUDIO', rating: 3, source: 'DESKTOP', extra: 1 }, user.token)).status).toBe(422);
  expect((await call('POST', '/v1/feedback', { category: 'AUDIO', message: 'x'.repeat(2001), source: 'WEB' }, user.token)).status).toBe(422);

  // A session id is kept only when it is the sender's own session.
  const own = await db.interviewSession.create({ data: { userId: user.id, mode: 'LIVE' } });
  const theirs = await db.interviewSession.create({ data: { userId: other.id, mode: 'LIVE' } });
  const a = await call('POST', '/v1/feedback', { category: 'AUDIO', rating: 1, message: 'Interviewer audio cut out after ten minutes on Zoom.', sessionId: own.id, source: 'DESKTOP', appVersion: '0.2.0', platform: 'WINDOWS' }, user.token);
  expect(a.status).toBe(201);
  const b = await call('POST', '/v1/feedback', { category: 'ANSWERS', rating: 5, sessionId: theirs.id, source: 'WEB' }, user.token);
  await call('POST', '/v1/feedback', { category: 'AUDIO', rating: 2, source: 'DESKTOP' }, other.token);

  const rowA = await db.feedback.findUnique({ where: { id: a.body.id } });
  expect(rowA!.sessionId).toBe(own.id);
  expect(Buffer.from(rowA!.messageEnc!).toString('utf8')).not.toContain('Zoom');
  expect((await db.feedback.findUnique({ where: { id: b.body.id } }))!.sessionId).toBeNull();

  expect((await call('GET', '/v1/admin/feedback', undefined, user.token)).status).toBe(403);
  const list = await call('GET', '/v1/admin/feedback?category=AUDIO&status=NEW', undefined, admin.token);
  expect(list.status).toBe(200);
  const item = list.body.items.find((i: any) => i.id === a.body.id);
  expect(item).toMatchObject({ rating: 1, category: 'AUDIO', message: 'Interviewer audio cut out after ten minutes on Zoom.', email: user.email, appVersion: '0.2.0', platform: 'WINDOWS' });
  expect(list.body.items.every((i: any) => i.category === 'AUDIO' && i.status === 'NEW')).toBe(true);

  const sum = (await call('GET', '/v1/admin/feedback/summary', undefined, admin.token)).body;
  const audio = sum.openByCategory.find((c: any) => c.category === 'AUDIO');
  expect(audio.open).toBeGreaterThanOrEqual(2);
  expect(audio.lowRatings).toBeGreaterThanOrEqual(2);

  expect((await call('PATCH', `/v1/admin/feedback/${a.body.id}`, { status: 'FIXED' }, admin.token)).status).toBe(422); // reason needed
  const t = await call('PATCH', `/v1/admin/feedback/${a.body.id}`, { status: 'TRIAGED', issueRef: 'GH-142', reason: 'Reproduced with Zoom on Windows 11' }, admin.token);
  expect(t.body).toEqual({ id: a.body.id, status: 'TRIAGED', issueRef: 'GH-142' });
  expect(await db.auditLog.count({ where: { action: 'admin.feedback_triaged', targetId: a.body.id, actorId: admin.id } })).toBe(1);
});

test('feedback is in the data export, and deletion removes the message and the link to the account', async () => {
  const user = await account();
  const f = await call('POST', '/v1/feedback', { category: 'OVERLAY', rating: 4, message: 'Overlay font could be larger.', source: 'WEB' }, user.token);
  const exp = await call('GET', '/v1/me/export', undefined, user.token);
  expect(exp.body.feedback).toEqual([expect.objectContaining({ category: 'OVERLAY', rating: 4, message: 'Overlay font could be larger.' })]);
  expect((await call('DELETE', '/v1/me', undefined, user.token)).status).toBe(200);
  const row = await db.feedback.findUnique({ where: { id: f.body.id } });
  expect(row).toMatchObject({ userId: null, messageEnc: null, rating: 4, category: 'OVERLAY' });
});

test('update manifest: beta channel, rollout bucket and minimum version', async () => {
  const admin = await account('ADMIN');
  const v = `9.${Math.floor(Math.random() * 900) + 100}.0`;
  const created = await call('POST', '/v1/admin/releases', { platform: 'MACOS', arch: 'arm64', version: v, channel: 'BETA', minSupported: '0.1.0', url: `https://downloads.example.com/beta/${v}/Interviewly-${v}-arm64.dmg`, sha256: 'a'.repeat(64), rolloutPercent: 100, reason: 'Beta build for the first cohort' }, admin.token);
  expect(created.status).toBe(201);
  try {
    const m = (await call('GET', `/v1/releases/latest?platform=MACOS&arch=arm64&channel=BETA&version=0.1.0&installId=${randomUUID()}`)).body;
    expect(m.latest.version).toBe(v);
    expect(m.mustUpdate).toBe(false);
    const stable = (await call('GET', `/v1/releases/latest?platform=MACOS&arch=arm64&channel=STABLE&version=0.1.0`)).body;
    expect(stable.latest?.version).not.toBe(v);
    expect((await call('PATCH', `/v1/admin/releases/${created.body.id}`, { minSupported: v, reason: 'Old builds have a capture bug' }, admin.token)).status).toBe(200);
    const forced = (await call('GET', `/v1/releases/latest?platform=MACOS&arch=arm64&channel=BETA&version=0.1.0&installId=x`)).body;
    expect(forced.mustUpdate).toBe(true);
  } finally {
    await db.appRelease.delete({ where: { id: created.body.id } });
  }
});
