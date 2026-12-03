// End-to-end: resume and job pipeline, retrieval, session context and answer streaming, with the offline
// fake model and deterministic fake embeddings (AI_FAKE=1 in test/env.ts).
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { createApp } from '../src/bootstrap';
import { DevMailer } from '../src/platform/mailer';
import { PrismaService } from '../src/platform/prisma.service';
import { DocumentsService, chunkText } from '../src/documents/documents.service';
import { AnswerService } from '../src/ai/answer.service';
import { AiRouter } from '../src/ai/router';
import { FakeChatProvider } from '../src/ai/providers/fake';

let app: NestFastifyApplication, mail: DevMailer, db: PrismaService, docs: DocumentsService;

beforeAll(async () => {
  ({ app } = await createApp({ logger: false }));
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  mail = app.get(DevMailer); db = app.get(PrismaService); docs = app.get(DocumentsService);
});
afterAll(async () => { await app.close(); });

async function call(method: string, url: string, body?: unknown, token?: string) {
  const r = await app.getHttpAdapter().getInstance().inject({ method: method as any, url, payload: body as any, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) } });
  return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null };
}
async function user() {
  const email = `doc-${Math.random().toString(36).slice(2)}@example.com`;
  await call('POST', '/v1/auth/register', { email, password: 'correct horse battery', acceptTermsVersion: '2026-12' });
  const token = [...mail.outbox].reverse().find((m) => m.to === email)!.text.match(/token=([A-Za-z0-9_-]+)/)![1];
  await call('POST', '/v1/auth/verify-email', { token });
  return (await call('POST', '/v1/auth/login', { email, password: 'correct horse battery' })).body.accessToken as string;
}

const RESUME = `Sara Ahmed
Senior Backend Engineer, Lahore

Experience
Bazaar Technologies, Senior Backend Engineer, 2022 to present
- Led the migration from MySQL to PostgreSQL with zero downtime using logical replication.
- Cut p95 checkout latency from 900 ms to 250 ms by adding Redis caching and query indexes.

Careem, Software Engineer, 2019 to 2022
- Built the driver payouts service in Node.js handling 2 million transactions a month.
- Ran the incident review process for the payments team.

Skills
Node.js, TypeScript, PostgreSQL, Redis, Kafka, AWS, Docker

Education
LUMS, BSc Computer Science, 2019`;

test('chunking keeps paragraphs together and splits long text on sentences', () => {
  const chunks = chunkText(RESUME, 200);
  expect(chunks.length).toBeGreaterThan(2);
  expect(chunks.every((c) => c.length <= 320)).toBe(true);
  expect(chunks.join(' ')).toContain('logical replication');
});

test('resume pipeline: stored encrypted, summarised, chunked with embeddings, retrievable; deleting removes content', async () => {
  const token = await user();
  const router = app.get(AiRouter);
  const fake = router.providers.get('fake') as FakeChatProvider;
  fake.options.reply = (req) => req.json
    ? JSON.stringify({ name: 'Sara Ahmed', headline: 'Senior Backend Engineer', yearsExperience: 7, skills: ['Node.js', 'PostgreSQL'], experience: [{ company: 'Bazaar Technologies', role: 'Senior Backend Engineer', start: '2022', end: 'present', highlights: ['Led the MySQL to PostgreSQL migration with zero downtime'] }], projects: [], education: [{ institution: 'LUMS', degree: 'BSc Computer Science' }] })
    : 'I led a zero-downtime migration to PostgreSQL.\n- Used logical replication.\n- Cut over in under a minute.';
  try {
    const r = await call('POST', '/v1/documents', { kind: 'RESUME', title: 'My resume', text: RESUME }, token);
    expect(r.status).toBe(202);
    expect(r.body.status).toBe('PROCESSING');
    await docs.idle();
    const got = await call('GET', `/v1/documents/${r.body.id}`, undefined, token);
    expect(got.body.status).toBe('READY');
    expect(got.body.summary).toMatchObject({ name: 'Sara Ahmed', experience: [{ company: 'Bazaar Technologies' }] });

    const row = await db.document.findUniqueOrThrow({ where: { id: r.body.id } });
    expect(Buffer.from(row.textEnc!).toString('utf8')).not.toContain('Bazaar');
    expect(JSON.stringify(row.summary)).not.toContain('Sara');
    const counts = await db.$queryRawUnsafe<{ n: bigint; e: bigint }[]>('SELECT count(*) n, count(embedding) e FROM document_chunks WHERE document_id = $1::uuid', r.body.id);
    expect(Number(counts[0].n)).toBeGreaterThan(0);
    expect(Number(counts[0].e)).toBe(Number(counts[0].n));

    const me = (await db.document.findUniqueOrThrow({ where: { id: r.body.id } })).userId;
    const passages = await docs.relevantPassages(me, [r.body.id], 'How did you migrate from MySQL to PostgreSQL with zero downtime?', 1);
    expect(passages[0]).toContain('logical replication');

    // Attach it to a session; the answer prompt carries the profile and the relevant passage.
    const s = await call('POST', '/v1/sessions', { resumeId: r.body.id, company: 'Acme', role: 'Backend engineer', recordingReminderAccepted: true, policyVersion: '2026-12' }, token);
    expect(s.status).toBe(201);
    const answers = app.get(AnswerService);
    const seen: any[] = [];
    const orig = fake.stream.bind(fake);
    fake.stream = (req) => { seen.push(req); return orig(req); };
    let text = '', route = '';
    for await (const c of answers.stream({ sessionId: s.body.session.id, question: 'Why did you choose Postgres, and how did you migrate without downtime?', type: 'technical', recent: [{ speaker: 'INTERVIEWER', text: 'Thanks for joining.' }] })) {
      if (c.type === 'text') text += c.text;
      if (c.type === 'start') route = c.info.route.provider;
    }
    fake.stream = orig;
    expect(route).toBe('fake');
    expect(text).toContain('PostgreSQL');
    const sent = seen.find((x) => !x.json);
    expect(sent.system).toContain('"company":"Bazaar Technologies"');
    expect(sent.system).toContain('Backend engineer at Acme');
    expect(sent.messages[0].content).toContain('logical replication');
    expect(sent.messages[0].content).toContain('Interviewer: Thanks for joining.');

    // Another user cannot use this resume.
    const other = await user();
    expect((await call('POST', '/v1/sessions', { resumeId: r.body.id, recordingReminderAccepted: true, policyVersion: '2026-12' }, other)).status).toBe(404);
    expect((await call('GET', `/v1/documents/${r.body.id}`, undefined, other)).status).toBe(404);

    expect((await call('DELETE', `/v1/documents/${r.body.id}`, undefined, token)).status).toBe(204);
    const gone = await db.document.findUniqueOrThrow({ where: { id: r.body.id } });
    expect(gone.textEnc).toBeNull();
    expect(await db.documentChunk.count({ where: { documentId: r.body.id } })).toBe(0);
    expect((await call('GET', '/v1/documents', undefined, token)).body.items).toHaveLength(0);
  } finally {
    fake.options.reply = undefined;
  }
});

test('a model reply that is not valid JSON marks the document as failed, and it can be reprocessed', async () => {
  const token = await user();
  const fake = app.get(AiRouter).providers.get('fake') as FakeChatProvider;
  fake.options.reply = 'Sorry, I cannot help with that.';
  const r = await call('POST', '/v1/documents', { kind: 'JOB_DESCRIPTION', title: 'Acme backend role', text: 'Acme is hiring a backend engineer with Node.js and PostgreSQL experience to build payments services.' }, token);
  await docs.idle();
  expect((await call('GET', `/v1/documents/${r.body.id}`, undefined, token)).body.status).toBe('FAILED');
  fake.options.reply = undefined;
  expect((await call('POST', `/v1/documents/${r.body.id}/reprocess`, {}, token)).status).toBe(202);
  await docs.idle();
  expect((await call('GET', `/v1/documents/${r.body.id}`, undefined, token)).body.status).toBe('READY');
});

test('validation: too short, wrong kind, unknown fields', async () => {
  const token = await user();
  expect((await call('POST', '/v1/documents', { kind: 'RESUME', title: 'x', text: 'short' }, token)).status).toBe(422);
  expect((await call('POST', '/v1/documents', { kind: 'NOTE', title: 'x', text: 'x'.repeat(50) }, token)).status).toBe(422);
  expect((await call('POST', '/v1/documents', { kind: 'RESUME', title: 'x', text: 'x'.repeat(50), extra: 1 }, token)).status).toBe(422);
});

test('the classifier decides uncertain utterances and fails closed when no model answers', async () => {
  const answers = app.get(AnswerService);
  expect((await answers.classify('I wonder how you would approach scaling the payments service')).isQuestion).toBe(true);
  expect((await answers.classify('We are a team of twelve engineers based in Karachi')).isQuestion).toBe(false);
  const fake = app.get(AiRouter).providers.get('fake') as FakeChatProvider;
  fake.options.failBeforeFirstToken = true;
  expect(await answers.classify('Anything at all, you')).toEqual({ isQuestion: false, type: 'other' });
  fake.options.failBeforeFirstToken = false;
});
