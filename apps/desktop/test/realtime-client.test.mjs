// Desktop real-time client against the real API (built), PostgreSQL and the fake speech provider.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { RealtimeClient } = require('../dist/main/realtime-client.js');
const here = dirname(fileURLToPath(import.meta.url));
const PORT = 3990 + Math.floor(Math.random() * 9);
const API = `http://127.0.0.1:${PORT}`;
let api, log = '';

before(async () => {
  api = spawn(process.execPath, [join(here, '..', '..', 'api', 'dist', 'main.js')], {
    env: { ...process.env, NODE_ENV: 'development', PORT: String(PORT), HOST: '127.0.0.1', DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgresql://interviewly:interviewly@127.0.0.1:5432/interviewly_test',
      JWT_SECRET: 'desktop-test-secret-that-is-long-enough-123456', DATA_KEY: Buffer.alloc(32, 9).toString('base64'), SPEECH_PROVIDERS: 'fake', AI_FAKE: '1',
      ANTHROPIC_API_KEY: '', OPENAI_API_KEY: '', GEMINI_API_KEY: '', REDIS_URL: '' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  api.stdout.on('data', (d) => (log += d)); api.stderr.on('data', (d) => (log += d));
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`${API}/health`)).ok) return; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  throw new Error(`API did not start:\n${log}`);
});
after(() => api?.kill());

const post = async (path, body, token) => { const r = await fetch(`${API}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) }); const t = await r.text(); return t ? JSON.parse(t) : null; };
async function token() {
  const email = `rtc-${randomBytes(4).toString('hex')}@example.com`;
  await post('/v1/auth/register', { email, password: 'correct horse battery', acceptTermsVersion: '2026-12' });
  let t; for (let i = 0; i < 50 && !t; i++) { const m = [...log.matchAll(/verify-email\?token=([A-Za-z0-9_-]+)/g)].pop(); if (m && log.lastIndexOf(email) < log.lastIndexOf(m[0])) t = m[1]; else await new Promise((r) => setTimeout(r, 50)); }
  await post('/v1/auth/verify-email', { token: t });
  return (await post('/v1/auth/login', { email, password: 'correct horse battery' })).accessToken;
}
const RATE = 16000;
const tone = (ms) => { const n = (ms / 1000) * RATE, o = new Int16Array(n); for (let i = 0; i < n; i++) o[i] = Math.round(Math.sin(2 * Math.PI * 220 * i / RATE) * 0.3 * 32767); return o; };
const silence = (ms) => new Int16Array((ms / 1000) * RATE);
const frames = (pcm) => { const out = []; for (let i = 0; i < pcm.length; i += 640) out.push(pcm.slice(i, i + 640)); return out; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const waitFor = async (events, pred, ms = 5000) => { const t0 = Date.now(); for (;;) { const e = events.find(pred); if (e) return e; if (Date.now() - t0 > ms) throw new Error(`timeout; got ${events.map((x) => x.type)}`); await sleep(20); } };

function client(tok) {
  const c = new RealtimeClient({ apiUrl: API, getToken: async () => tok, clientVersion: '0.1.0', platform: 'MACOS' });
  const events = [], states = [];
  c.on('event', (e) => events.push(e)); c.on('state', (s) => states.push(s));
  let clock = 0;
  const speak = async (ms) => { for (const f of [...frames(tone(ms)), ...frames(silence(800))]) { c.sendAudio(1, f, clock); clock += 40; await sleep(4); } };
  return { c, events, states, speak };
}

test('starts a session, streams audio and receives a detected question', async () => {
  const { c, events, states, speak } = client(await token());
  const ready = await c.start({ company: 'Acme', policyVersion: '2026-12' });
  assert.equal(ready.type, 'session.ready');
  assert.equal(c.state, 'live');
  await speak(1500);
  const q = await waitFor(events, (e) => e.type === 'question.detected' && !e.data.speculative);
  assert.match(q.data.text, /production incident/);
  await c.end();
  assert.equal(c.state, 'ended');
  assert.deepEqual(states, ['connecting', 'live', 'ended']);
});

test('survives a network drop: reconnects with a new ticket, replays missed events once, keeps numbering', async () => {
  const { c, events, states, speak } = client(await token());
  await c.start({ policyVersion: '2026-12' });
  await speak(1500);
  await waitFor(events, (e) => e.type === 'question.detected' && !e.data.speculative);
  c.simulateNetworkDrop();
  await waitFor(events, (e) => e.type === 'session.ready' && e.data.resumed, 8000);
  assert.ok(states.includes('reconnecting'));
  const seqs = events.map((e) => e.seq);
  assert.equal(new Set(seqs).size, seqs.length, 'no event delivered twice');
  await speak(1000);
  const f = await waitFor(events, (e) => e.type === 'transcript.final' && e.data.text.startsWith('Thanks'));
  assert.equal(f.data.utteranceSeq, 2);
  await c.end();
});

test('a second app session for the same account ends the first without reconnecting', async () => {
  const tok = await token();
  const a = client(tok), b = client(tok);
  await a.c.start({ policyVersion: '2026-12' });
  const ended = new Promise((r) => a.c.once('ended', r));
  await b.c.start({ policyVersion: '2026-12' });
  const why = await ended;
  assert.ok(['REPLACED', 'CLOSED'].includes(why.reason));
  await sleep(600);
  assert.equal(a.c.state, 'ended');
  assert.ok(!a.states.includes('reconnecting'));
  await b.c.end();
});

test('refuses to start when signed out', async () => {
  const c = new RealtimeClient({ apiUrl: API, getToken: async () => null, clientVersion: '0.1.0', platform: 'MACOS' });
  await assert.rejects(c.start({ policyVersion: '2026-12' }), /Sign in/);
});

test('asks for an answer and receives it streamed, then a shorter version', async () => {
  const { c, events } = client(await token());
  await c.start({ policyVersion: '2026-12' });
  c.send('answer.request', { text: 'How would you design a rate limiter?' });
  const start = await waitFor(events, (e) => e.type === 'answer.start');
  const done = await waitFor(events, (e) => e.type === 'answer.done' && e.data.answerId === start.data.answerId);
  const text = events.filter((e) => e.type === 'answer.delta' && e.data.answerId === start.data.answerId).map((e) => e.data.text).join('');
  assert.ok(text.length > 20);
  assert.ok(done.data.ttftMs >= 0);
  c.send('answer.style', { answerId: start.data.answerId, style: 'shorter' });
  const again = await waitFor(events, (e) => e.type === 'answer.start' && e.data.style === 'shorter');
  assert.equal(again.data.question, 'How would you design a rate limiter?');
  await c.end();
});
