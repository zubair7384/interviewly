// Server overhead on the answer path: 200 questions through the WebSocket gateway, speech fake, model fake
// with a first token after 0 ms. Measures the time from the server receiving the final transcript to the
// first answer words, which is everything the server adds on top of the speech and model providers
// (detection, context, retrieval, routing, logging). Milestone 15 target: under 100 ms at p95.
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import WebSocket from 'ws';
import { CHANNEL, encodeAudioFrame } from '@interviewly/contracts';
import { createApp } from '../src/bootstrap';
import { DevMailer } from '../src/platform/mailer';
import { AiRouter } from '../src/ai/router';
import { frames, silence, sleep, tone } from './helpers/audio';

const N = Number(process.env.LATENCY_QUESTIONS ?? 200);
let app: NestFastifyApplication;
beforeAll(async () => {
  process.env.REALTIME_AUDIO_AHEAD_MS = String(24 * 3_600_000);
  process.env.FAKE_SPEECH_SCRIPT = 'How would you design a cache for a busy product page?';
  ({ app } = await createApp({ logger: false }));
  await app.listen(0, '127.0.0.1');
  (app.get(AiRouter).providers.get('fake') as any).options.firstTokenMs = 0;
});
afterAll(async () => { await app.close(); });

test(`server adds little latency over ${N} questions`, async () => {
  const base = (await app.getUrl()).replace('[::1]', '127.0.0.1');
  const post = async (path: string, body: unknown, token?: string) => (await fetch(`${base}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) })).text().then((t) => (t ? JSON.parse(t) : null));
  const email = `lat-${Date.now()}@example.com`;
  await post('/v1/auth/register', { email, password: 'correct horse battery', acceptTermsVersion: '2026-12' });
  await post('/v1/auth/verify-email', { token: app.get(DevMailer).outbox.find((m) => m.to === email)!.text.match(/token=([A-Za-z0-9_-]+)/)![1] });
  const { accessToken } = await post('/v1/auth/login', { email, password: 'correct horse battery' });
  const done: any[] = [];
  const speech = [...frames(tone(1200)), ...frames(silence(800))];
  // A session allows 90 answers an hour, so the benchmark uses a new session every 80 questions.
  for (let start = 0; start < N; start += 80) {
    const { ws: t } = await post('/v1/sessions', { recordingReminderAccepted: true, policyVersion: '2026-12' }, accessToken);
    const ws = new WebSocket(`${t.url}?ticket=${t.ticket}`);
    ws.on('message', (d) => { const m = JSON.parse(String(d)); if (m.type === 'answer.done') done.push(m.data); });
    await new Promise((r) => ws.once('open', r));
    ws.send(JSON.stringify({ type: 'session.start', data: { clientVersion: 'bench', platform: 'WINDOWS', sttMode: 'CLOUD' } }));
    await sleep(100);
    let seq = 0;
    for (let i = start; i < Math.min(N, start + 80); i++) {
      for (const pcm of speech) ws.send(encodeAudioFrame({ channel: CHANNEL.SYSTEM, seq: seq, captureMs: seq++ * 40, pcm }));
      for (let k = 0; k < 200 && done.length < i + 1; k++) await sleep(5);
    }
    ws.send(JSON.stringify({ type: 'session.end', data: {} }));
    await new Promise((r) => ws.once('close', r));
  }
  const ms = done.map((d) => d.fromQuestionEndMs).filter((x) => typeof x === 'number').sort((a, b) => a - b);
  const q = (p: number) => ms[Math.min(ms.length - 1, Math.floor(p * ms.length))];
  console.log(`latency: ${done.length} answers; server time from final transcript to first words p50 ${q(0.5)} ms, p95 ${q(0.95)} ms, max ${ms.at(-1)} ms`);
  expect(done.length).toBe(N);
  expect(q(0.95)).toBeLessThan(100);
}, 300_000);
