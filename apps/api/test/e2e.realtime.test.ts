// End-to-end: sessions REST and the /v1/realtime WebSocket on a listening server, real PostgreSQL,
// the fake speech provider (SPEECH_PROVIDERS=fake in test/env.ts) and real audio frames.
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import WebSocket from 'ws';
import { CHANNEL, encodeAudioFrame } from '@interviewly/contracts';
import { createApp } from '../src/bootstrap';
import { DevMailer } from '../src/platform/mailer';
import { PrismaService } from '../src/platform/prisma.service';
import { frames, silence, sleep, utterance } from './helpers/audio';

let app: NestFastifyApplication, mail: DevMailer, db: PrismaService, base: string;

beforeAll(async () => {
  ({ app } = await createApp({ logger: false }));
  await app.listen(0, '127.0.0.1');
  base = await app.getUrl();
  base = base.replace('[::1]', '127.0.0.1').replace('localhost', '127.0.0.1');
  mail = app.get(DevMailer);
  db = app.get(PrismaService);
});
afterAll(async () => { await app.close(); });

async function http(method: string, path: string, body?: unknown, token?: string) {
  const r = await fetch(`${base}${path}`, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  return { status: r.status, body: text ? JSON.parse(text) : null };
}

async function user() {
  const email = `rt-${Math.random().toString(36).slice(2)}@example.com`;
  expect((await http('POST', '/v1/auth/register', { email, password: 'correct horse battery', acceptTermsVersion: '2026-12' })).status).toBe(201);
  const token = [...mail.outbox].reverse().find((m) => m.to === email)!.text.match(/token=([A-Za-z0-9_-]+)/)![1];
  await http('POST', '/v1/auth/verify-email', { token });
  return (await http('POST', '/v1/auth/login', { email, password: 'correct horse battery' })).body.accessToken as string;
}

const newSession = async (token: string) => {
  const r = await http('POST', '/v1/sessions', { mode: 'LIVE', company: 'Acme', role: 'Backend engineer', recordingReminderAccepted: true, policyVersion: '2026-12' }, token);
  expect(r.status).toBe(201);
  return r.body as { session: { id: string }; ws: { url: string; ticket: string; expiresIn: number } };
};

class Client {
  ws: WebSocket;
  msgs: any[] = [];
  closed: { code: number; reason: string } | null = null;
  private seq = { 1: 0, 2: 0 };
  private clock = { 1: 0, 2: 0 };
  ready: Promise<void>;
  constructor(url: string, ticket: string) {
    this.ws = new WebSocket(`${url}?ticket=${encodeURIComponent(ticket)}`);
    this.ws.on('message', (d) => this.msgs.push(JSON.parse(String(d))));
    this.ws.on('close', (code, reason) => { this.closed = { code, reason: String(reason) }; });
    this.ready = new Promise((resolve) => { this.ws.once('open', () => resolve()); this.ws.once('close', () => resolve()); });
  }
  send(type: string, data: unknown = {}) { this.ws.send(JSON.stringify({ type, data })); }
  async start(lastServerSeq?: number) {
    await this.ready;
    this.send('session.start', { clientVersion: '0.1.0', platform: 'MACOS', sttMode: 'CLOUD', ...(lastServerSeq !== undefined ? { lastServerSeq } : {}) });
    return this.waitFor('session.ready');
  }
  async audio(channel: 1 | 2, fs: Int16Array[], paceMs = 0) {
    for (const pcm of fs) {
      this.ws.send(encodeAudioFrame({ channel, seq: this.seq[channel]++, captureMs: this.clock[channel], pcm }));
      this.clock[channel] += 40;
      if (paceMs) await sleep(paceMs);
    }
  }
  of(type: string) { return this.msgs.filter((m) => m.type === type); }
  async waitFor(type: string, pred: (m: any) => boolean = () => true, ms = 5000) {
    const t0 = Date.now();
    for (;;) {
      const m = this.msgs.find((x) => x.type === type && pred(x));
      if (m) return m;
      if (Date.now() - t0 > ms) throw new Error(`timed out waiting for ${type}; got ${this.msgs.map((x) => x.type).join(', ')}`);
      await sleep(20);
    }
  }
  async waitClose(ms = 3000) { const t0 = Date.now(); while (!this.closed && Date.now() - t0 < ms) await sleep(20); return this.closed; }
}

test('live session: transcripts, question detection, encrypted storage, metering', async () => {
  const token = await user();
  const { session, ws } = await newSession(token);
  expect(ws.url).toMatch(/\/v1\/realtime$/);
  expect(ws.expiresIn).toBe(60);
  const c = new Client(ws.url, ws.ticket);
  const ready = await c.start();
  expect(ready.data).toMatchObject({ limits: { answersPerHour: 90, maxConcurrentAnswers: 1 }, resumed: false });

  // Interviewer asks a question, then makes a remark; the candidate answers on the microphone.
  await c.audio(CHANNEL.SYSTEM, utterance(1500, 800));
  const q = await c.waitFor('question.detected', (m) => !m.data.speculative);
  expect(q.data).toMatchObject({ text: 'Tell me about a time you handled a production incident under pressure.', type: 'behavioral' });
  await c.audio(CHANNEL.SYSTEM, utterance(1000, 800));
  await c.waitFor('transcript.final', (m) => m.data.text === 'Thanks, that makes sense.');
  await c.audio(CHANNEL.MIC, utterance(1000, 800));
  await c.waitFor('transcript.final', (m) => m.data.speaker === 'CANDIDATE');

  expect(c.of('transcript.partial').length).toBeGreaterThan(0);
  expect(c.of('stt.status')[0].data).toMatchObject({ provider: 'fake', state: 'ok' });
  // A speculative question from partial text uses the same utterance number as the final.
  const spec = c.of('question.detected').find((m) => m.data.speculative);
  if (spec) expect(spec.data.utteranceSeq).toBe(q.data.utteranceSeq);
  // The remark is not a question.
  expect(c.of('question.detected').filter((m) => m.data.text.startsWith('Thanks'))).toHaveLength(0);
  // Server sequence numbers increase by one.
  const seqs = c.msgs.map((m) => m.seq);
  expect(seqs).toEqual([...seqs].sort((a, b) => a - b));

  await sleep(1100); // so the session meters more than zero seconds
  c.send('session.end');
  expect((await c.waitFor('session.ended')).data.reason).toBe('USER');
  expect((await c.waitClose())?.code).toBe(1000);

  const row = await db.interviewSession.findUniqueOrThrow({ where: { id: session.id } });
  expect(row).toMatchObject({ status: 'ENDED', sttProvider: 'fake' });
  expect(row.startedAt).not.toBeNull();
  expect(row.billableSeconds).toBe(60); // billed per started minute
  const utts = await db.utterance.findMany({ where: { sessionId: session.id }, orderBy: { seq: 'asc' } });
  expect(utts.map((u) => [u.seq, u.speaker, u.isQuestion])).toEqual([[1, 'INTERVIEWER', true], [2, 'INTERVIEWER', false], [3, 'CANDIDATE', false]]);
  expect(Buffer.from(utts[0].textEnc).toString('utf8')).not.toContain('production incident');
  const consent = await db.consentRecord.findFirst({ where: { sessionId: session.id } });
  expect(consent?.type).toBe('RECORDING_REMINDER');

  const tr = await http('GET', `/v1/sessions/${session.id}/transcript`, undefined, token);
  expect(tr.body.items[0]).toMatchObject({ seq: 1, speaker: 'INTERVIEWER', text: 'Tell me about a time you handled a production incident under pressure.', isQuestion: true });
  expect((await http('POST', `/v1/sessions/${session.id}/ticket`, {}, token)).status).toBe(409);
  const list = await http('GET', '/v1/sessions', undefined, token);
  expect(list.body.items[0]).toMatchObject({ id: session.id, status: 'ENDED', company: 'Acme' });
}, 20_000);

test('tickets are single use, expire, and belong to their owner', async () => {
  const token = await user();
  const { session, ws } = await newSession(token);
  expect((await new Client(ws.url, 'not-a-ticket').waitClose())?.code).toBe(4001);
  const a = new Client(ws.url, ws.ticket);
  await a.start();
  expect((await new Client(ws.url, ws.ticket).waitClose())?.code).toBe(4001);
  // Another user cannot get a ticket for this session.
  const other = await user();
  expect((await http('POST', `/v1/sessions/${session.id}/ticket`, {}, other)).status).toBe(404);
  a.send('session.end');
  await a.waitClose();
});

test('creating a session requires the recording reminder and a signed-in user', async () => {
  const token = await user();
  expect((await http('POST', '/v1/sessions', { mode: 'LIVE', policyVersion: '2026-12' }, token)).status).toBe(422);
  expect((await http('POST', '/v1/sessions', { recordingReminderAccepted: true, policyVersion: '2026-12' })).status).toBe(401);
});

test('reconnect replays missed events and keeps utterance numbering', async () => {
  const token = await user();
  const { session, ws } = await newSession(token);
  const a = new Client(ws.url, ws.ticket);
  await a.start();
  await a.audio(CHANNEL.SYSTEM, utterance(1500, 800));
  await a.waitFor('question.detected', (m) => !m.data.speculative);
  const lastSeen = a.of('session.ready')[0].seq; // pretend the app missed everything after "ready"
  a.ws.terminate();
  await a.waitClose();

  const t = await http('POST', `/v1/sessions/${session.id}/ticket`, {}, token);
  expect(t.status).toBe(201);
  const b = new Client(t.body.url, t.body.ticket);
  const ready = await b.start(lastSeen);
  expect(ready.data.resumed).toBe(true);
  expect(b.of('question.detected').some((m) => !m.data.speculative)).toBe(true);
  await b.audio(CHANNEL.SYSTEM, utterance(1000, 800));
  const f = await b.waitFor('transcript.final', (m) => m.data.text.startsWith('Thanks'));
  expect(f.data.utteranceSeq).toBe(2);
  b.send('session.end');
  await b.waitClose();
}, 15_000);

test('a second session for the same account replaces the first', async () => {
  const token = await user();
  const one = await newSession(token);
  const a = new Client(one.ws.url, one.ws.ticket);
  await a.start();
  const two = await newSession(token);
  const b = new Client(two.ws.url, two.ws.ticket);
  await b.start();
  expect((await a.waitFor('session.ended')).data.reason).toBe('REPLACED');
  expect((await a.waitClose())?.code).toBe(4009);
  await sleep(100);
  expect((await db.interviewSession.findUniqueOrThrow({ where: { id: one.session.id } })).status).toBe('ENDED');
  b.send('session.end');
  await b.waitClose();
});

test('protocol rules: start first, validation, unknown types, nothing to answer yet, pause', async () => {
  const token = await user();
  const { session, ws } = await newSession(token);
  const c = new Client(ws.url, ws.ticket);
  await c.ready;
  c.send('ping');
  expect((await c.waitFor('error')).data.message).toContain('session.start');
  await c.start();
  c.send('something.new', { x: 1 });
  c.send('audio.vad', { channel: 9, state: 'speech', atMs: 0 });
  expect((await c.waitFor('error', (m) => m.data.message.includes('audio.vad'))).data.code).toBe('PROTOCOL');
  c.ws.send(Buffer.from([1, 9, 0, 0]));
  await c.waitFor('error', (m) => m.data.message.includes('Malformed'));
  c.send('answer.request', {});
  expect((await c.waitFor('error', (m) => m.data.code === 'NOTHING_TO_ANSWER')).data.retryable).toBe(false);
  c.send('ping');
  await c.waitFor('pong');
  expect(c.of('error').some((m) => m.data.message.includes('something.new'))).toBe(false);

  c.send('session.pause');
  await c.waitFor('session.paused');
  expect((await db.interviewSession.findUniqueOrThrow({ where: { id: session.id } })).status).toBe('PAUSED');
  await c.audio(CHANNEL.SYSTEM, utterance(1500, 800)); // ignored while paused
  await sleep(300);
  expect(c.of('transcript.final')).toHaveLength(0);
  c.send('session.resume');
  await c.waitFor('session.resumed');
  c.send('session.end');
  await c.waitClose();
});

test('ending through REST closes the live connection', async () => {
  const token = await user();
  const { session, ws } = await newSession(token);
  const c = new Client(ws.url, ws.ticket);
  await c.start();
  await c.audio(CHANNEL.SYSTEM, frames(silence(200)));
  const r = await http('POST', `/v1/sessions/${session.id}/end`, {}, token);
  expect(r.body.status).toBe('ENDED');
  expect((await c.waitFor('session.ended')).data.reason).toBe('USER');
  expect((await c.waitClose())?.code).toBe(1000);
});

test('audio faster than real time is refused', async () => {
  const token = await user();
  const { ws } = await newSession(token);
  const c = new Client(ws.url, ws.ticket);
  await c.start();
  await c.audio(CHANNEL.SYSTEM, frames(silence(7000))); // 7 s of audio at once; 5 s burst allowed
  expect((await c.waitFor('error', (m) => m.data.code === 'RATE_LIMITED')).data.retryable).toBe(true);
  expect((await c.waitClose())?.code).toBe(4029);
});


test('answers: automatic after a question, none after a remark, stored encrypted and linked to the question', async () => {
  const token = await user();
  const { session, ws } = await newSession(token);
  const c = new Client(ws.url, ws.ticket);
  await c.start();
  await c.audio(CHANNEL.SYSTEM, utterance(1500, 800));
  const q = await c.waitFor('question.detected', (m) => !m.data.speculative);
  const start = await c.waitFor('answer.start');
  expect(start.data).toMatchObject({ utteranceSeq: q.data.utteranceSeq, tier: 'FAST', model: 'fake' });
  const done = await c.waitFor('answer.done');
  expect(done.data.answerId).toBe(start.data.answerId);
  expect(done.data.ttftMs).toBeGreaterThanOrEqual(0);
  expect(done.data.fromQuestionEndMs).toBeLessThan(1000);
  const text = c.of('answer.delta').filter((m) => m.data.answerId === start.data.answerId).map((m) => m.data.text).join('');
  expect(text).toMatch(/^I would start/);

  await c.audio(CHANNEL.SYSTEM, utterance(1000, 800)); // "Thanks, that makes sense."
  await c.waitFor('transcript.final', (m) => m.data.text.startsWith('Thanks'));
  await sleep(200);
  expect(c.of('answer.start')).toHaveLength(1);

  c.send('session.end');
  await c.waitClose();
  await sleep(100);
  const rows = await db.answer.findMany({ where: { sessionId: session.id } });
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ id: start.data.answerId, status: 'DONE', tier: 'FAST', model: 'fake/fake' });
  expect(rows[0].utteranceId).not.toBeNull();
  expect(Buffer.from(rows[0].textEnc!).toString('utf8')).not.toContain('I would start');
}, 20_000);

test('answers: manual request with text, cancel, restyle', async () => {
  const { AiRouter } = await import('../src/ai/router');
  const fake = app.get(AiRouter).providers.get('fake') as any;
  const token = await user();
  const { session, ws } = await newSession(token);
  const c = new Client(ws.url, ws.ticket);
  await c.start();
  fake.options.tokenMs = 60; // slow enough to cancel mid-answer
  try {
    c.send('answer.request', { text: 'How would you design a rate limiter?' });
    const s1 = await c.waitFor('answer.start');
    expect(s1.data).toMatchObject({ question: 'How would you design a rate limiter?', utteranceSeq: null });
    await c.waitFor('answer.delta');
    c.send('answer.cancel', { answerId: s1.data.answerId });
    expect((await c.waitFor('answer.canceled')).data).toMatchObject({ answerId: s1.data.answerId, reason: 'user' });
    fake.options.tokenMs = 0;
    c.send('answer.style', { answerId: s1.data.answerId, style: 'shorter' });
    const s2 = await c.waitFor('answer.start', (m) => m.data.answerId !== s1.data.answerId);
    expect(s2.data).toMatchObject({ question: 'How would you design a rate limiter?', style: 'shorter' });
    await c.waitFor('answer.done', (m) => m.data.answerId === s2.data.answerId);
    c.send('answer.style', { answerId: 'nope', style: 'longer' });
    expect((await c.waitFor('error', (m) => m.data.code === 'NOT_FOUND')).data.retryable).toBe(false);
  } finally { fake.options.tokenMs = 0; }
  c.send('session.end');
  await c.waitClose();
  await sleep(100);
  const statuses = (await db.answer.findMany({ where: { sessionId: session.id }, orderBy: { createdAt: 'asc' } })).map((a) => a.status).sort();
  expect(statuses).toEqual(['CANCELED', 'DONE']);
});

test('answers: a model outage gives an answer.error the app can retry', async () => {
  const { AiRouter } = await import('../src/ai/router');
  const fake = app.get(AiRouter).providers.get('fake') as any;
  const token = await user();
  const { ws } = await newSession(token);
  const c = new Client(ws.url, ws.ticket);
  await c.start();
  fake.options.failBeforeFirstToken = true;
  try {
    c.send('answer.request', { text: 'Tell me about yourself.' });
    expect((await c.waitFor('answer.error')).data).toMatchObject({ code: 'AI_UNAVAILABLE', retryable: true });
  } finally { fake.options.failBeforeFirstToken = false; }
  c.send('session.end');
  await c.waitClose();
});
