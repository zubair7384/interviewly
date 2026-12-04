// Real-time load test (milestone 15). Opens N live sessions against a running API, each streaming audio in
// real time (40 ms frames, interviewer channel, a question every 2.5 s) and receiving automatic answers, and
// measures:
// - time from the end of each question to the first answer words, as the server reports it;
// - API responsiveness while loaded (latency of /health);
// - errors and dropped sessions.
// The API must run with SPEECH_PROVIDERS=fake AI_FAKE=1 THROTTLE_DISABLED=1 against a test database, and this
// script needs the same DATABASE_URL and JWT_SECRET (it creates users and signs their tokens directly).
//
//   npm run load -w @interviewly/api -- --sessions 100 --seconds 60 --api http://127.0.0.1:3300
import { randomBytes } from 'node:crypto';
import WebSocket from 'ws';
import { PrismaClient } from '@prisma/client';
import { CHANNEL, encodeAudioFrame } from '@interviewly/contracts';
import { signJwt } from '../src/platform/crypto';

const arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const N = Number(arg('sessions', '50')), SECONDS = Number(arg('seconds', '60')), API = arg('api', 'http://127.0.0.1:3300');
const db = new PrismaClient();
const RATE = 16_000, FRAME = 640;
const tone = new Int16Array(FRAME), quiet = new Int16Array(FRAME);
for (let i = 0; i < FRAME; i++) tone[i] = Math.round(Math.sin((2 * Math.PI * 220 * i) / RATE) * 0.3 * 32767);
const q = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : NaN; };

async function makeUsers() {
  const tag = randomBytes(3).toString('hex');
  const users = await db.$transaction(Array.from({ length: N }, (_, i) => db.user.create({ data: { email: `load-${tag}-${i}@example.com`, passwordHash: 'x', emailVerifiedAt: new Date() } })));
  await db.minuteLedger.createMany({ data: users.map((u) => ({ userId: u.id, deltaSeconds: 36_000, reason: 'ADMIN_ADJUSTMENT' as const, refType: 'load', idempotencyKey: `load:${u.id}`, expiresAt: new Date(Date.now() + 86_400_000) })) });
  return users.map((u) => signJwt({ sub: u.id, role: 'USER' }, process.env.JWT_SECRET!, 3600));
}

interface Stats { fromQuestionEnd: number[]; answers: number; errors: string[]; closedEarly: number; framesSent: number }

async function client(token: string, stats: Stats, stopAt: number) {
  const r = await fetch(`${API}/v1/sessions`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ recordingReminderAccepted: true, policyVersion: 'load' }) });
  if (!r.ok) { stats.errors.push(`create ${r.status}`); return; }
  const { ws: t } = await r.json() as { ws: { url: string; ticket: string } };
  const ws = new WebSocket(`${t.url}?ticket=${t.ticket}`);
  let ended = false;
  ws.on('message', (d) => {
    const m = JSON.parse(String(d));
    if (m.type === 'answer.done') { stats.answers++; if (typeof m.data.fromQuestionEndMs === 'number') stats.fromQuestionEnd.push(m.data.fromQuestionEndMs); }
    if (m.type === 'error' && m.data.code !== 'RATE_LIMITED') stats.errors.push(m.data.code);
  });
  ws.on('close', (code) => { if (!ended && Date.now() < stopAt) { stats.closedEarly++; stats.errors.push(`closed ${code}`); } });
  await new Promise<void>((res, rej) => { ws.once('open', () => res()); ws.once('error', rej); });
  ws.send(JSON.stringify({ type: 'session.start', data: { clientVersion: 'load', platform: 'WINDOWS', sttMode: 'CLOUD' } }));
  // 1.5 s of speech then 1 s of silence, in real time, starting at a random offset so clients do not move in lockstep.
  await new Promise((res) => setTimeout(res, Math.random() * 2500));
  let seq = 0;
  const start = Date.now();
  await new Promise<void>((res) => {
    const tick = setInterval(() => {
      if (Date.now() >= stopAt || ws.readyState !== WebSocket.OPEN) { clearInterval(tick); res(); return; }
      const due = Math.floor((Date.now() - start) / 40);
      while (seq <= due) {
        const pos = (seq * 40) % 2500;
        ws.send(encodeAudioFrame({ channel: CHANNEL.SYSTEM, seq, captureMs: seq * 40, pcm: pos < 1500 ? tone : quiet }));
        seq++; stats.framesSent++;
      }
    }, 40);
  });
  ended = true;
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'session.end', data: {} }));
  await new Promise((res) => setTimeout(res, 300));
  ws.terminate();
}

async function main() {
  console.log(`creating ${N} users`);
  const tokens = await makeUsers();
  const stats: Stats = { fromQuestionEnd: [], answers: 0, errors: [], closedEarly: 0, framesSent: 0 };
  const health: number[] = [];
  const stopAt = Date.now() + SECONDS * 1000 + 5000;
  const probe = setInterval(async () => { const t = Date.now(); try { await fetch(`${API}/health`); health.push(Date.now() - t); } catch { health.push(10_000); } }, 500);
  console.log(`starting ${N} sessions for ${SECONDS} s`);
  const ramp = Array.from({ length: N }, (_, i) => new Promise((res) => setTimeout(res, i * 20)).then(() => client(tokens[i], stats, stopAt).catch((e) => { stats.errors.push(String(e.message ?? e)); })));
  await Promise.all(ramp);
  clearInterval(probe);
  const errs = stats.errors.reduce<Record<string, number>>((a, e) => { a[e] = (a[e] ?? 0) + 1; return a; }, {});
  const result = {
    sessions: N, seconds: SECONDS, framesSent: stats.framesSent, framesPerSecond: Math.round(stats.framesSent / SECONDS), answers: stats.answers,
    fromQuestionEndMs: { p50: q(stats.fromQuestionEnd, 0.5), p95: q(stats.fromQuestionEnd, 0.95), max: Math.max(...stats.fromQuestionEnd) },
    healthMs: { p50: q(health, 0.5), p95: q(health, 0.95), max: Math.max(...health) },
    closedEarly: stats.closedEarly, errors: errs,
  };
  console.log(JSON.stringify(result, null, 2));
  await db.$disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
