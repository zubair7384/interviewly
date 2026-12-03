import { test } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { CHANNEL, SAMPLE_RATE, encodeAudioFrame } from '../shared/protocol.mjs';
import { startRelay } from '../relay/server.ts';
import { FakeStt } from '../relay/stt.ts';
import { FakeLlm } from '../relay/llm.ts';

const profile = { name: 'Test', summary: 'Engineer', stories: [], job: { company: 'Co', role: 'Dev', summary: '' } };

async function connect(port: number) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/v1/realtime`);
  const events: any[] = [];
  ws.on('message', (raw) => events.push(JSON.parse(String(raw))));
  await new Promise((r) => ws.once('open', r));
  return { ws, events };
}

function frames(ms: number, amp: number, startSeq: number, startMs: number) {
  const out: Uint8Array[] = [];
  const per = SAMPLE_RATE / 50;
  for (let k = 0; k < ms / 20; k++) {
    const pcm = new Int16Array(per).map((_, i) => Math.round(amp * 32767 * Math.sin((2 * Math.PI * 220 * i) / SAMPLE_RATE)));
    out.push(encodeAudioFrame({ channel: CHANNEL.SYSTEM, seq: startSeq + k, captureMs: startMs + k * 20, pcm }));
  }
  return out;
}

const until = async (cond: () => boolean, ms = 3000) => {
  const t0 = Date.now();
  while (!cond()) { if (Date.now() - t0 > ms) throw new Error('timeout'); await new Promise((r) => setTimeout(r, 10)); }
};

test('speech in, question detected, answer streamed with timing', async () => {
  const relay = startRelay({ port: 0, quiet: true, profile, stt: new FakeStt(20, 200), llm: new FakeLlm(30, 1), classifier: new FakeLlm(10, 1) });
  const port = await relay.ready;
  const { ws, events } = await connect(port);
  ws.send(JSON.stringify({ v: 1, type: 'session.start', data: { clientVersion: 'test' } }));
  for (const f of [...frames(800, 0.3, 0, 0), ...frames(400, 0, 40, 800)]) ws.send(f);
  await until(() => events.some((e) => e.type === 'answer.done'));
  const types = events.map((e) => e.type);
  assert.ok(types.includes('session.ready'));
  assert.ok(types.includes('transcript.final'));
  assert.ok(types.includes('question.detected'));
  assert.ok(types.includes('answer.delta'));
  const done = events.find((e) => e.type === 'answer.done');
  assert.ok(done.data.metrics.modelTtftMs >= 25);
  assert.ok(events.every((e, i) => i === 0 || e.seq > events[i - 1].seq), 'sequence numbers increase');
  ws.close();
  await relay.close();
});

test('rejects malformed audio frames with an error event', async () => {
  const relay = startRelay({ port: 0, quiet: true, profile, stt: new FakeStt(20, 200), llm: new FakeLlm(30, 1), classifier: new FakeLlm(10, 1) });
  const port = await relay.ready;
  const { ws, events } = await connect(port);
  ws.send(new Uint8Array([1, 2, 3]));
  await until(() => events.some((e) => e.type === 'error'));
  assert.equal(events.find((e) => e.type === 'error').data.code, 'BAD_FRAME');
  ws.close();
  await relay.close();
});

test('enforces the per-hour answer limit', async () => {
  const relay = startRelay({ port: 0, quiet: true, profile, stt: new FakeStt(20, 200), llm: new FakeLlm(5, 1), classifier: new FakeLlm(5, 1) });
  const port = await relay.ready;
  const { ws, events } = await connect(port);
  // Manual requests need some interviewer speech first; send one utterance.
  for (const f of [...frames(600, 0.3, 0, 0), ...frames(300, 0, 30, 600)]) ws.send(f);
  await until(() => events.some((e) => e.type === 'answer.done'));
  for (let i = 0; i < 95; i++) ws.send(JSON.stringify({ v: 1, type: 'answer.request', data: {} }));
  await until(() => events.some((e) => e.type === 'error' && e.data.code === 'RATE_LIMITED'), 5000);
  const started = events.filter((e) => e.type === 'answer.start').length;
  assert.ok(started <= 90, `started ${started}`);
  ws.close();
  await relay.close();
});

test('refuses browser origins other than the app and localhost', async () => {
  const relay = startRelay({ port: 0, quiet: true, profile, stt: new FakeStt(20, 200), llm: new FakeLlm(5, 1), classifier: new FakeLlm(5, 1) });
  const port = await relay.ready;
  const ws = new WebSocket(`ws://127.0.0.1:${port}/v1/realtime`, { origin: 'https://evil.example' });
  const err = await new Promise((r) => { ws.once('error', r); ws.once('open', () => r(null)); });
  assert.ok(err, 'connection should be refused');
  await relay.close();
});
