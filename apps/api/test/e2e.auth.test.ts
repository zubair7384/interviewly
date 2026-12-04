// End-to-end: real NestJS app on Fastify against a PostgreSQL test database.
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { createApp } from '../src/bootstrap';
import { DevMailer } from '../src/platform/mailer';
import { PrismaService } from '../src/platform/prisma.service';
import { pkceChallenge, randomToken } from '../src/platform/crypto';

let app: NestFastifyApplication;
let mail: DevMailer;
let db: PrismaService;

type Res = { status: number; body: any; headers: Record<string, any> };
async function call(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, body?: unknown, token?: string): Promise<Res> {
  const r = await app.getHttpAdapter().getInstance().inject({
    method, url, payload: body as any,
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
  });
  return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null, headers: r.headers };
}

const lastToken = (to: string, path: string) => {
  const m = [...mail.outbox].reverse().find((x) => x.to === to && x.text.includes(path));
  return m?.text.match(/token=([A-Za-z0-9_-]+)/)?.[1] ?? '';
};

async function signUp(email: string, verify = true) {
  const r = await call('POST', '/v1/auth/register', { email, password: 'correct horse battery', name: 'Test User', acceptTermsVersion: '2026-12' });
  expect(r.status).toBe(201);
  if (verify) expect((await call('POST', '/v1/auth/verify-email', { token: lastToken(email, 'verify-email') })).status).toBe(204);
  const login = await call('POST', '/v1/auth/login', { email, password: 'correct horse battery' });
  expect(login.status).toBe(200);
  return login.body as { accessToken: string; refreshToken: string };
}

const device = (n: number) => ({ fingerprint: `device-fingerprint-${n}-xxxxxxxx`, platform: 'WINDOWS', appVersion: '0.1.0', label: `Laptop ${n}` });

beforeAll(async () => {
  ({ app } = await createApp({ logger: false }));
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  mail = app.get(DevMailer);
  db = app.get(PrismaService);
  await db.$executeRawUnsafe('TRUNCATE TABLE users, audit_logs CASCADE');
});

afterAll(async () => { await app.close(); });

describe('health', () => {
  it('reports database readiness', async () => {
    expect((await call('GET', '/health')).body).toEqual({ ok: true });
    expect((await call('GET', '/ready')).body).toEqual({ ok: true, database: 'up' });
  });
});

describe('registration and sign-in', () => {
  it('registers, sends a verification email, and refuses duplicates', async () => {
    const r = await call('POST', '/v1/auth/register', { email: 'Sara@Example.com', password: 'correct horse battery', acceptTermsVersion: '2026-12' });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ email: 'sara@example.com', emailVerified: false, role: 'USER' });
    expect(r.body.passwordHash).toBeUndefined();
    expect(lastToken('sara@example.com', 'verify-email')).not.toBe('');
    const dup = await call('POST', '/v1/auth/register', { email: 'sara@example.com', password: 'another password 1', acceptTermsVersion: '2026-12' });
    expect(dup.status).toBe(409);
    expect(dup.headers['content-type']).toContain('application/problem+json');
    expect(dup.body.code).toBe('EMAIL_TAKEN');
    const consents = await db.consentRecord.count({ where: { user: { email: 'sara@example.com' } } });
    expect(consents).toBe(2);
  });

  it('validates input with field-level errors', async () => {
    const r = await call('POST', '/v1/auth/register', { email: 'not-an-email', password: 'short', acceptTermsVersion: '' });
    expect(r.status).toBe(422);
    expect(r.body.code).toBe('VALIDATION_FAILED');
    expect(r.body.errors.map((e: any) => e.path)).toEqual(expect.arrayContaining(['email', 'password', 'acceptTermsVersion']));
  });

  it('verifies email once, and rejects wrong passwords without revealing accounts', async () => {
    const token = lastToken('sara@example.com', 'verify-email');
    expect((await call('POST', '/v1/auth/verify-email', { token })).status).toBe(204);
    expect((await call('POST', '/v1/auth/verify-email', { token })).status).toBe(400);
    const wrong = await call('POST', '/v1/auth/login', { email: 'sara@example.com', password: 'wrong password!' });
    const unknown = await call('POST', '/v1/auth/login', { email: 'nobody@example.com', password: 'wrong password!' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.detail).toBe(unknown.body.detail);
  });

  it('protects /me and returns the profile with a token', async () => {
    const t = await signUp('me@example.com');
    expect((await call('GET', '/v1/me')).status).toBe(401);
    expect((await call('GET', '/v1/me', undefined, 'not.a.jwt')).status).toBe(401);
    const me = await call('GET', '/v1/me', undefined, t.accessToken);
    expect(me.body).toMatchObject({ email: 'me@example.com', emailVerified: true });
    const upd = await call('PATCH', '/v1/me', { name: 'New Name', country: 'pk' }, t.accessToken);
    expect(upd.body).toMatchObject({ name: 'New Name', country: 'PK' });
    expect((await call('PATCH', '/v1/me', { role: 'ADMIN' }, t.accessToken)).status).toBe(422);
  });
});

describe('refresh tokens', () => {
  it('rotates, and revokes the family when an old token is reused', async () => {
    const t = await signUp('rotate@example.com');
    const r1 = await call('POST', '/v1/auth/refresh', { refreshToken: t.refreshToken });
    expect(r1.status).toBe(200);
    expect(r1.body.refreshToken).not.toBe(t.refreshToken);
    const reuse = await call('POST', '/v1/auth/refresh', { refreshToken: t.refreshToken });
    expect(reuse.status).toBe(401);
    expect(reuse.body.code).toBe('TOKEN_REUSED');
    const after = await call('POST', '/v1/auth/refresh', { refreshToken: r1.body.refreshToken });
    expect(after.status).toBe(401);
  });

  it('logs out by revoking the family', async () => {
    const t = await signUp('logout@example.com');
    expect((await call('POST', '/v1/auth/logout', { refreshToken: t.refreshToken })).status).toBe(204);
    expect((await call('POST', '/v1/auth/refresh', { refreshToken: t.refreshToken })).status).toBe(401);
  });
});

describe('desktop sign-in with PKCE', () => {
  it('requires a verified email', async () => {
    const t = await signUp('unverified@example.com', false);
    const verifier = randomToken(48);
    const r = await call('POST', '/v1/auth/desktop/authorize', { codeChallenge: pkceChallenge(verifier), codeChallengeMethod: 'S256', state: 'state-123456', device: device(1) }, t.accessToken);
    expect(r.status).toBe(403);
    expect(r.body.code).toBe('EMAIL_NOT_VERIFIED');
  });

  it('exchanges a code once, with the right verifier, for device-bound tokens', async () => {
    const t = await signUp('desktop@example.com');
    const verifier = randomToken(48);
    const auth = await call('POST', '/v1/auth/desktop/authorize', { codeChallenge: pkceChallenge(verifier), codeChallengeMethod: 'S256', state: 'state-abcdef', device: device(1) }, t.accessToken);
    expect(auth.status).toBe(200);
    expect(auth.body.redirect).toMatch(/^interviewly:\/\/auth\?code=.+&state=state-abcdef$/);
    expect((await call('POST', '/v1/auth/desktop/token', { code: auth.body.code, codeVerifier: randomToken(48) })).status).toBe(401);
    const tok = await call('POST', '/v1/auth/desktop/token', { code: auth.body.code, codeVerifier: verifier });
    expect(tok.status).toBe(200);
    expect((await call('POST', '/v1/auth/desktop/token', { code: auth.body.code, codeVerifier: verifier })).status).toBe(401);
    const devices = await call('GET', '/v1/me/devices', undefined, tok.body.accessToken);
    expect(devices.body).toHaveLength(1);
    expect(devices.body[0]).toMatchObject({ platform: 'WINDOWS', label: 'Laptop 1', current: true });
  });

  it('enforces the device limit, and signing a device out invalidates its tokens', async () => {
    const t = await signUp('limit@example.com');
    const link = async (n: number) => {
      const v = randomToken(48);
      const a = await call('POST', '/v1/auth/desktop/authorize', { codeChallenge: pkceChallenge(v), codeChallengeMethod: 'S256', state: `state-${n}-xxxx`, device: device(n) }, t.accessToken);
      if (a.status !== 200) return a;
      return call('POST', '/v1/auth/desktop/token', { code: a.body.code, codeVerifier: v });
    };
    const d1 = await link(1);
    expect((await link(2)).status).toBe(200);
    const third = await link(3);
    expect(third.status).toBe(403);
    expect(third.body.code).toBe('DEVICE_LIMIT');
    const list = await call('GET', '/v1/me/devices', undefined, t.accessToken);
    const first = list.body.find((d: any) => d.label === 'Laptop 1');
    expect((await call('DELETE', `/v1/me/devices/${first.id}`, undefined, t.accessToken)).status).toBe(204);
    expect((await call('GET', '/v1/me', undefined, d1.body.accessToken)).status).toBe(401);
    expect((await call('POST', '/v1/auth/refresh', { refreshToken: d1.body.refreshToken })).status).toBe(401);
    expect((await link(3)).status).toBe(200);
  });
});

describe('settings', () => {
  it('stores custom instructions encrypted and returns them decrypted', async () => {
    const t = await signUp('settings@example.com');
    const r = await call('PATCH', '/v1/me/settings', { customInstructions: 'Keep answers under 120 words.', retentionDays: 7, hideFromScreenShare: true, overlay: { fontSize: 18 } }, t.accessToken);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ customInstructions: 'Keep answers under 120 words.', retentionDays: 7, overlay: { fontSize: 18 } });
    const row = await db.userSettings.findFirstOrThrow({ where: { user: { email: 'settings@example.com' } } });
    expect(Buffer.from(row.customInstructionsEnc!).includes(Buffer.from('120 words'))).toBe(false);
    expect((await call('PATCH', '/v1/me/settings', { retentionDays: 45 }, t.accessToken)).status).toBe(422);
  });
});

describe('password reset and account deletion', () => {
  it('resets the password and signs out every session', async () => {
    const t = await signUp('reset@example.com');
    expect((await call('POST', '/v1/auth/forgot-password', { email: 'nobody@example.com' })).status).toBe(204);
    expect((await call('POST', '/v1/auth/forgot-password', { email: 'reset@example.com' })).status).toBe(204);
    const token = lastToken('reset@example.com', 'reset-password');
    expect((await call('POST', '/v1/auth/reset-password', { token, password: 'a brand new password' })).status).toBe(204);
    expect((await call('POST', '/v1/auth/refresh', { refreshToken: t.refreshToken })).status).toBe(401);
    expect((await call('POST', '/v1/auth/login', { email: 'reset@example.com', password: 'correct horse battery' })).status).toBe(401);
    expect((await call('POST', '/v1/auth/login', { email: 'reset@example.com', password: 'a brand new password' })).status).toBe(200);
  });

  it('closes the account on deletion', async () => {
    const t = await signUp('delete@example.com');
    expect((await call('DELETE', '/v1/me', undefined, t.accessToken)).status).toBe(200);
    expect((await call('GET', '/v1/me', undefined, t.accessToken)).status).toBe(401);
    expect((await call('POST', '/v1/auth/login', { email: 'delete@example.com', password: 'correct horse battery' })).status).toBe(401);
    expect(await db.auditLog.count({ where: { action: 'privacy.account_deleted' } })).toBeGreaterThanOrEqual(1);
  });
});

describe('security headers', () => {
  it('sets defensive headers', async () => {
    const r = await call('GET', '/health');
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['x-frame-options']).toBe('DENY');
    expect(r.headers['cache-control']).toBe('no-store');
  });
});
