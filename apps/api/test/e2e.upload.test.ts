// Resume upload: PDF, Word and text files are read in a child process; other files are refused.
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { createApp } from '../src/bootstrap';
import { DevMailer } from '../src/platform/mailer';
import { PrismaService } from '../src/platform/prisma.service';
import { DocumentsService } from '../src/documents/documents.service';
import { decrypt } from '../src/platform/crypto';
import { loadConfig } from '../src/platform/config';
import { docxWithText, pdfWithText } from './helpers/files';

let app: NestFastifyApplication, token: string;
const LINES = ['Ayesha Qureshi', 'Senior Software Engineer at Indus Ledger, 2021 to present', 'Cut page load time by 42% across checkout', 'Skills: Python, Django, PostgreSQL, Celery'];

beforeAll(async () => {
  ({ app } = await createApp({ logger: false }));
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  const f = app.getHttpAdapter().getInstance();
  const email = `up-${Date.now()}@example.com`;
  await f.inject({ method: 'POST', url: '/v1/auth/register', payload: { email, password: 'correct horse battery', acceptTermsVersion: '2026-12' } });
  const t = [...app.get(DevMailer).outbox].reverse().find((m) => m.to === email)!.text.match(/token=([A-Za-z0-9_-]+)/)![1];
  await f.inject({ method: 'POST', url: '/v1/auth/verify-email', payload: { token: t } });
  token = JSON.parse((await f.inject({ method: 'POST', url: '/v1/auth/login', payload: { email, password: 'correct horse battery' } })).body).accessToken;
});
afterAll(async () => { await app.get(DocumentsService).idle(); await app.close(); });

async function upload(name: string, type: string, data: Buffer, query = '') {
  const boundary = '----interviewlytest';
  const body = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${name}"\r\nContent-Type: ${type}\r\n\r\n`),
    data, Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  const r = await app.getHttpAdapter().getInstance().inject({ method: 'POST', url: `/v1/documents/upload${query}`, payload: body, headers: { authorization: `Bearer ${token}`, 'content-type': `multipart/form-data; boundary=${boundary}` } });
  return { status: r.statusCode, body: JSON.parse(r.body) };
}
const storedText = async (id: string) => decrypt((await app.get(PrismaService).document.findUniqueOrThrow({ where: { id } })).textEnc!, loadConfig().dataKey);

test('PDF: text extracted, document created from the file name', async () => {
  const r = await upload('Ayesha Qureshi CV.pdf', 'application/pdf', pdfWithText(LINES));
  expect(r.status).toBe(202);
  expect(r.body).toMatchObject({ kind: 'RESUME', title: 'Ayesha Qureshi CV', status: 'PROCESSING' });
  const text = await storedText(r.body.id);
  expect(text).toContain('Indus Ledger');
  expect(text).toContain('42%');
}, 30_000);

test('Word (.docx) and plain text', async () => {
  const d = await upload('cv.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', docxWithText(LINES), '?title=Word%20resume');
  expect(d.status).toBe(202);
  expect(d.body.title).toBe('Word resume');
  expect(await storedText(d.body.id)).toContain('Cut page load time by 42% across checkout');
  const t = await upload('job.txt', 'text/plain', Buffer.from(`Acme is hiring.\n${LINES.join('\n')}`), '?kind=JOB_DESCRIPTION');
  expect(t.body.kind).toBe('JOB_DESCRIPTION');
}, 30_000);

test('the file type comes from its content: a renamed binary is refused, an empty or scanned PDF explains why', async () => {
  const exe = Buffer.concat([Buffer.from([0x4d, 0x5a, 0x90, 0x00]), Buffer.alloc(200)]);
  expect((await upload('resume.pdf', 'application/pdf', exe)).status).toBe(415);
  const blank = await upload('scan.pdf', 'application/pdf', pdfWithText([]));
  expect(blank.status).toBe(422);
  expect(blank.body.detail).toMatch(/No text found/);
  const broken = await upload('broken.pdf', 'application/pdf', Buffer.from('%PDF-1.4\nthis is not a real pdf'));
  expect(broken.status).toBe(422);
}, 30_000);

test('files over 5 MB are refused', async () => {
  const big = Buffer.alloc(5 * 1024 * 1024 + 10, 0x61);
  expect((await upload('big.txt', 'text/plain', big)).status).toBe(422);
}, 30_000);
