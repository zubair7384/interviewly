// Soak: 60 minutes of interview audio on both channels through one live session, sent faster than real
// time. Milestone 7 target: a 60-minute session without drift or crash. Checks that every utterance
// comes back exactly once, timestamps stay aligned with the capture clock after an hour, numbering has no
// gaps, and server memory does not grow with session length. Run with: npm run test:soak -w @interviewly/api
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import WebSocket from 'ws';
import { CHANNEL, encodeAudioFrame } from '@interviewly/contracts';
import { createApp } from '../src/bootstrap';
import { DevMailer } from '../src/platform/mailer';
import { PrismaService } from '../src/platform/prisma.service';
import { frames, silence, sleep, tone } from './helpers/audio';

const MINUTES = Number(process.env.SOAK_MINUTES ?? 60);
const UTTERANCE_MS = 1600, PAUSE_MS = 960, FRAME_MS = 40; // whole 40 ms frames, so the capture clock is exact
let app: NestFastifyApplication;

beforeAll(async () => {
  process.env.REALTIME_AUDIO_AHEAD_MS = String(MINUTES * 60_000 + 60_000);
  process.env.FAKE_SPEECH_SCRIPT = 'Tell me about yourself and your background?|Thanks, that makes sense.';
  ({ app } = await createApp({ logger: false }));
  await app.listen(0, '127.0.0.1');
});
afterAll(async () => { await app.close(); });

test(`${MINUTES}-minute session: no lost or repeated utterances, no timestamp drift, flat memory`, async () => {
  const base = (await app.getUrl()).replace('[::1]', '127.0.0.1');
  const post = async (path: string, body: unknown, token?: string) => (await fetch(`${base}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) })).text().then((t) => (t ? JSON.parse(t) : null));
  const email = `soak-${Date.now()}@example.com`;
  await post('/v1/auth/register', { email, password: 'correct horse battery', acceptTermsVersion: '2026-12' });
  await post('/v1/auth/verify-email', { token: app.get(DevMailer).outbox.find((m) => m.to === email)!.text.match(/token=([A-Za-z0-9_-]+)/)![1] });
  const { accessToken } = await post('/v1/auth/login', { email, password: 'correct horse battery' });
  const { session, ws: t } = await post('/v1/sessions', { recordingReminderAccepted: true, policyVersion: '2026-12' }, accessToken);

  const ws = new WebSocket(`${t.url}?ticket=${t.ticket}`);
  const finals: any[] = [];
  let errors = 0;
  ws.on('message', (d) => { const m = JSON.parse(String(d)); if (m.type === 'transcript.final') finals.push(m.data); if (m.type === 'error' && m.data.code !== 'RATE_LIMITED') errors++; });
  await new Promise((r) => ws.once('open', r));
  ws.send(JSON.stringify({ type: 'session.start', data: { clientVersion: 'soak', platform: 'WINDOWS', sttMode: 'CLOUD' } }));
  await sleep(200);

  // One cycle: the interviewer speaks while the candidate is silent, then the reverse.
  const speech = frames(tone(UTTERANCE_MS), FRAME_MS), pause = frames(silence(PAUSE_MS), FRAME_MS), quiet = frames(silence(UTTERANCE_MS + PAUSE_MS), FRAME_MS);
  const cycleMs = 2 * (UTTERANCE_MS + PAUSE_MS);
  const cycles = Math.floor((MINUTES * 60_000) / cycleMs);
  const seq = { 1: 0, 2: 0 };
  const send = (channel: 1 | 2, pcm: Int16Array) => ws.send(encodeAudioFrame({ channel, seq: seq[channel], captureMs: seq[channel]++ * FRAME_MS, pcm }));
  const heap: number[] = [];
  const t0 = Date.now();
  for (let c = 0; c < cycles; c++) {
    for (const f of [...speech, ...pause]) send(CHANNEL.SYSTEM, f);
    for (const f of quiet) send(CHANNEL.MIC, f);
    for (const f of [...speech, ...pause]) send(CHANNEL.MIC, f);
    for (const f of quiet) send(CHANNEL.SYSTEM, f);
    while (ws.bufferedAmount > 256 * 1024) await sleep(2);
    if (c % 25 === 0) await sleep(5); // let the fake provider's endpoint timers fire
    if (c === Math.floor(cycles * 0.2) || c === cycles - 1) { (global as any).gc?.(); heap.push(process.memoryUsage().heapUsed); }
  }
  // Wait for the last finals.
  for (let i = 0; i < 300 && finals.length < cycles * 2; i++) await sleep(50);
  const elapsed = Date.now() - t0;
  ws.send(JSON.stringify({ type: 'session.end', data: {} }));
  await new Promise((r) => ws.once('close', r));

  const interviewer = finals.filter((f) => f.speaker === 'INTERVIEWER'), candidate = finals.filter((f) => f.speaker === 'CANDIDATE');
  const lastI = interviewer.at(-1), expectedStart = (cycles - 1) * cycleMs;
  const growthMb = (heap[1] - heap[0]) / 1_048_576;
  const stored = await app.get(PrismaService).utterance.count({ where: { sessionId: session.id } });
  console.log(`soak: ${MINUTES} min of audio x 2 channels in ${(elapsed / 1000).toFixed(1)} s; ${finals.length} finals (expected ${cycles * 2}); stored ${stored}; ` +
    `last interviewer start ${lastI?.startedMs} ms vs ${expectedStart} ms expected; heap growth 20%->100% ${growthMb.toFixed(1)} MB; errors ${errors}`);

  expect(errors).toBe(0);
  expect(interviewer).toHaveLength(cycles);
  expect(candidate).toHaveLength(cycles);
  expect(finals.map((f) => f.utteranceSeq)).toEqual(Array.from({ length: cycles * 2 }, (_, i) => i + 1));
  expect(Math.abs(lastI.startedMs - expectedStart)).toBeLessThanOrEqual(FRAME_MS);
  expect(stored).toBe(cycles * 2);
  expect(growthMb).toBeLessThan(40);
}, 600_000);
