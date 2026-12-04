// Telemetry intake and the crash-free sessions measure (milestone 14).
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { randomUUID } from 'node:crypto';
import { createApp } from '../src/bootstrap';
import { DevMailer } from '../src/platform/mailer';
import { PrismaService } from '../src/platform/prisma.service';
import { AdminService } from '../src/admin/admin.service';

let app: NestFastifyApplication;
beforeAll(async () => { ({ app } = await createApp({ logger: false })); await app.init(); await app.getHttpAdapter().getInstance().ready(); });
afterAll(async () => { await app.close(); });

const call = async (method: string, url: string, body?: unknown, token?: string) => {
  const r = await app.getHttpAdapter().getInstance().inject({ method: method as any, url, payload: body as any, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) } });
  return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null };
};
async function token() {
  const email = `tel-${Math.random().toString(36).slice(2)}@example.com`;
  await call('POST', '/v1/auth/register', { email, password: 'correct horse battery', acceptTermsVersion: '2026-12' });
  const t = [...app.get(DevMailer).outbox].reverse().find((m) => m.to === email)!.text.match(/token=([A-Za-z0-9_-]+)/)![1];
  await call('POST', '/v1/auth/verify-email', { token: t });
  return (await call('POST', '/v1/auth/login', { email, password: 'correct horse battery' })).body.accessToken as string;
}

test('accepts known events with short properties; refuses unknown names, long text and nesting; needs sign-in', async () => {
  const tok = await token();
  expect((await call('POST', '/v1/telemetry', { events: [{ name: 'app.start', props: { appVersion: '0.1.0', packaged: false } }] })).status).toBe(401);
  const ok = await call('POST', '/v1/telemetry', { events: [{ name: 'app.start', props: { appVersion: '0.1.0', packaged: false } }, { name: 'app.error', props: { message: 'boom' } }] }, tok);
  expect(ok).toEqual({ status: 202, body: { accepted: 2 } });
  expect((await call('POST', '/v1/telemetry', { events: [{ name: 'transcript.text', props: {} }] }, tok)).status).toBe(422);
  expect((await call('POST', '/v1/telemetry', { events: [{ name: 'app.error', props: { message: 'x'.repeat(301) } }] }, tok)).status).toBe(422);
  expect((await call('POST', '/v1/telemetry', { events: [{ name: 'app.error', props: { nested: { a: 1 } } }] }, tok)).status).toBe(422);
  expect((await call('POST', '/v1/telemetry', { events: Array.from({ length: 51 }, () => ({ name: 'app.start' })) }, tok)).status).toBe(422);
});

test('crash-free rate: sessions with a crash reported during them count against it', async () => {
  const tok = await token();
  const before = await app.get(AdminService).crashFree();
  const sessions = Array.from({ length: 10 }, () => randomUUID());
  await call('POST', '/v1/telemetry', { events: sessions.map((sessionId) => ({ name: 'session.start', sessionId })) }, tok);
  await call('POST', '/v1/telemetry', { events: [{ name: 'renderer.crash', sessionId: sessions[3], props: { reason: 'crashed' } }, { name: 'renderer.crash', sessionId: sessions[3], props: { reason: 'crashed' } }] }, tok);
  const after = await app.get(AdminService).crashFree();
  expect(after.desktopSessions7d - before.desktopSessions7d).toBe(10);
  expect(after.crashedSessions7d - before.crashedSessions7d).toBe(1);
  const row = await app.get(PrismaService).analyticsEvent.findFirst({ where: { name: 'renderer.crash' }, orderBy: { createdAt: 'desc' } });
  expect((row!.props as any).sessionId).toBe(sessions[3]);
});
