// Mock interviews end to end: questions generated, answers recorded over the real-time socket on the
// microphone channel, report scored per answer, allowance enforced, no live hours used.
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import WebSocket from 'ws';
import { CHANNEL, encodeAudioFrame } from '@interviewly/contracts';
import { createApp } from '../src/bootstrap';
import { DevMailer } from '../src/platform/mailer';
import { PrismaService } from '../src/platform/prisma.service';
import { BillingService, PAYMENT_GATEWAY } from '../src/billing/billing.service';
import { SimulatedGateway } from '../src/billing/gateways/simulated';
import { AiRouter } from '../src/ai/router';
import { frames, silence, sleep, tone } from './helpers/audio';

let app: NestFastifyApplication, base: string, db: PrismaService;
beforeAll(async () => {
  ({ app } = await createApp({ logger: false }));
  await app.listen(0, '127.0.0.1');
  base = (await app.getUrl()).replace('[::1]', '127.0.0.1');
  db = app.get(PrismaService);
});
afterAll(async () => { await app.close(); });

async function http(method: string, path: string, body?: unknown, token?: string) {
  const r = await fetch(`${base}${path}`, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text();
  return { status: r.status, body: t ? JSON.parse(t) : null };
}
async function user() {
  const email = `mock-${Math.random().toString(36).slice(2)}@example.com`;
  await http('POST', '/v1/auth/register', { email, password: 'correct horse battery', acceptTermsVersion: '2026-12' });
  const t = [...app.get(DevMailer).outbox].reverse().find((m) => m.to === email)!.text.match(/token=([A-Za-z0-9_-]+)/)![1];
  await http('POST', '/v1/auth/verify-email', { token: t });
  const token = (await http('POST', '/v1/auth/login', { email, password: 'correct horse battery' })).body.accessToken as string;
  return { token, id: (await db.user.findUniqueOrThrow({ where: { email } })).id };
}

test('a mock interview: questions, spoken answers, a scored report; no live hours used and no suggested answers', async () => {
  const u = await user();
  const ledgerBefore = await db.minuteLedger.count({ where: { userId: u.id } });
  expect((await http('GET', '/v1/mock-sessions/allowance', undefined, u.token)).body).toEqual({ limit: 1, used: 0, remaining: 1 });
  const created = await http('POST', '/v1/mock-sessions', { focus: 'mixed', count: 3, role: 'Backend engineer' }, u.token);
  expect(created.status).toBe(201);
  expect(created.body.questions).toHaveLength(3);
  const { session, questions, ws: t } = created.body;

  const ws = new WebSocket(`${t.url}?ticket=${t.ticket}`);
  const events: any[] = [];
  ws.on('message', (d) => events.push(JSON.parse(String(d))));
  await new Promise((r) => ws.once('open', r));
  ws.send(JSON.stringify({ type: 'session.start', data: { clientVersion: 'web', platform: 'WINDOWS', sttMode: 'CLOUD' } }));
  let seq = 0;
  const speak = async () => { for (const pcm of [...frames(tone(1500)), ...frames(silence(800))]) { ws.send(encodeAudioFrame({ channel: CHANNEL.MIC, seq, captureMs: seq++ * 40, pcm })); await sleep(2); } };
  const waitFor = async (pred: (e: any) => boolean) => { for (let i = 0; i < 200; i++) { if (events.some(pred)) return; await sleep(25); } throw new Error(`timeout; got ${events.map((e) => e.type)}`); };

  for (const i of [0, 1]) { // answer two questions, skip the third
    ws.send(JSON.stringify({ type: 'mock.question', data: { index: i } }));
    await waitFor((e) => e.type === 'transcript.final' && e.data.mockIndex === i);
    const before = events.filter((e) => e.type === 'transcript.final' && e.data.speaker === 'CANDIDATE').length;
    await speak();
    await waitFor(() => events.filter((e) => e.type === 'transcript.final' && e.data.speaker === 'CANDIDATE').length > before);
  }
  ws.send(JSON.stringify({ type: 'mock.question', data: { index: 2 } }));
  await waitFor((e) => e.type === 'transcript.final' && e.data.mockIndex === 2);
  expect(events.some((e) => e.type === 'answer.start')).toBe(false);

  expect((await http('POST', `/v1/mock-sessions/${session.id}/finish`, {}, u.token)).status).toBe(202);
  let report: any;
  for (let i = 0; i < 100; i++) { report = (await http('GET', `/v1/mock-sessions/${session.id}/report`, undefined, u.token)).body; if (report.status === 'READY') break; await sleep(50); }
  expect(report.status).toBe('READY');
  expect(report.scores).toMatchObject({ answered: 2, total: 3 });
  expect(report.questions.map((q: any) => q.question)).toEqual(questions.map((q: any) => q.text));
  expect(report.questions[0].answer).toMatch(/measuring where the time goes/);
  expect(report.questions[0].improvedAnswer.length).toBeGreaterThan(20);
  expect(report.scores.perQuestion[0].overall).toBeGreaterThan(0);
  expect(report.scores.perQuestion[2].overall).toBe(0);
  expect(report.questions[2].gaps[0]).toContain('No answer');
  expect(report.strengths.length).toBeGreaterThan(0);
  expect(report.scores.overall).toBeGreaterThan(0);

  // Mock interviews do not use live hours.
  expect(await db.minuteLedger.count({ where: { userId: u.id } })).toBe(ledgerBefore);
  // Content is encrypted at rest.
  const row = await db.report.findUniqueOrThrow({ where: { sessionId: session.id } });
  expect(Buffer.from(row.suggestedEnc!).toString('utf8')).not.toContain('measuring');
  // The transcript shows questions and answers in order.
  const tr = (await http('GET', `/v1/sessions/${session.id}/transcript`, undefined, u.token)).body.items;
  expect(tr.map((x: any) => x.speaker)).toEqual(['INTERVIEWER', 'CANDIDATE', 'INTERVIEWER', 'CANDIDATE', 'INTERVIEWER']);
}, 30_000);

test('allowance: the trial includes one mock; a pack adds two per hour; other users cannot see a report', async () => {
  const u = await user();
  await http('POST', '/v1/mock-sessions', { count: 2 }, u.token);
  const second = await http('POST', '/v1/mock-sessions', { count: 2 }, u.token);
  expect(second.status).toBe(402);
  const billing = app.get(BillingService), sim = app.get<SimulatedGateway>(PAYMENT_GATEWAY);
  const { paymentId } = await billing.startCheckout(u.id, 'pack_3h');
  const p = await db.payment.findUniqueOrThrow({ where: { id: paymentId } });
  const d = sim.complete((p.raw as any).checkoutRef, true, new Date())!;
  await billing.handleWebhook(d.body, d.headers);
  expect((await http('GET', '/v1/mock-sessions/allowance', undefined, u.token)).body).toMatchObject({ limit: 7, used: 1, remaining: 6 });
  const third = await http('POST', '/v1/mock-sessions', { count: 2, focus: 'technical' }, u.token);
  expect(third.status).toBe(201);
  const other = await user();
  expect((await http('GET', `/v1/mock-sessions/${third.body.session.id}/report`, undefined, other.token)).status).toBe(404);
  expect((await http('POST', '/v1/sessions', { mode: 'MOCK', recordingReminderAccepted: true, policyVersion: '2026-12' }, u.token)).status).toBe(422);
});

test('without a model, questions come from the built-in bank so practice still works', async () => {
  const fake = app.get(AiRouter).providers.get('fake') as any;
  fake.options.failBeforeFirstToken = true;
  try {
    const u = await user();
    const r = await http('POST', '/v1/mock-sessions', { focus: 'system_design', count: 2 }, u.token);
    expect(r.status).toBe(201);
    expect(r.body.questions[0].text).toMatch(/design a URL shortener/i);
  } finally { fake.options.failBeforeFirstToken = false; }
});
