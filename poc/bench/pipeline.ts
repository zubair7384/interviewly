// End-to-end timing through the relay with synthetic audio, streamed in real time (20 ms frames).
// With the fake providers this measures the pipeline's own overhead plus the configured fake delays;
// with real keys (STT_PROVIDER / LLM_PROVIDER in .env) it measures the real chain.
import WebSocket from 'ws';
import { CHANNEL, SAMPLE_RATE, encodeAudioFrame } from '../shared/protocol.mjs';
import { startRelay } from '../relay/server.ts';
import { FakeStt } from '../relay/stt.ts';
import { FakeLlm } from '../relay/llm.ts';
import { config } from '../relay/config.ts';

const FRAME = SAMPLE_RATE / 50; // 20 ms

function tone(ms: number, amp: number) {
  const n = Math.round((SAMPLE_RATE * ms) / 1000);
  const out = new Int16Array(n);
  for (let i = 0; i < n; i++) out[i] = Math.round(amp * 32767 * Math.sin((2 * Math.PI * 220 * i) / SAMPLE_RATE));
  return out;
}

export async function runPipeline({ questions = 6, speechMs = 1400, gapMs = 2600, useFakes = true, quiet = true } = {}) {
  const fakeFinal = config.stt.fakeFinalDelayMs, fakeTtft = config.llm.fakeTtftMs;
  const relay = startRelay(useFakes ? { port: 0, stt: new FakeStt(fakeFinal, config.stt.fakeSilenceMs), llm: new FakeLlm(fakeTtft, config.llm.fakeTokenMs), classifier: new FakeLlm(fakeTtft, 5), quiet } : { port: 0, quiet });
  const port = await relay.ready;
  const ws = new WebSocket(`ws://127.0.0.1:${port}/v1/realtime`);
  const byId = new Map<string, any>();
  ws.on('message', (raw) => {
    const m = JSON.parse(String(raw));
    if (m.type === 'answer.done' || m.type === 'answer.timing') byId.set(m.data.answerId, m.data.metrics);
  });
  await new Promise((r) => ws.once('open', r));
  ws.send(JSON.stringify({ v: 1, type: 'session.start', data: { clientVersion: 'bench' } }));

  const t0 = Date.now();
  let seq = 0;
  const plan: Int16Array[] = [];
  for (let q = 0; q < questions; q++) { plan.push(tone(speechMs, 0.3)); plan.push(new Int16Array(Math.round((SAMPLE_RATE * gapMs) / 1000))); }
  const all = new Int16Array(plan.reduce((a, p) => a + p.length, 0));
  let off = 0;
  for (const p of plan) { all.set(p, off); off += p.length; }
  for (let i = 0; i < all.length; i += FRAME) {
    const captureMs = (i / SAMPLE_RATE) * 1000;
    const wait = t0 + captureMs - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    ws.send(encodeAudioFrame({ channel: CHANNEL.SYSTEM, seq: seq++, captureMs, pcm: all.subarray(i, i + FRAME) }));
  }
  await new Promise((r) => setTimeout(r, 1500));
  ws.close();
  await relay.close();
  return { done: [...byId.values()], fakeFinal, fakeTtft };
}

function pctl(xs: number[], p: number) {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const useFakes = config.stt.provider === 'fake' && config.llm.provider === 'fake';
  const { done, fakeFinal, fakeTtft } = await runPipeline({ useFakes, quiet: true });
  const se = done.map((m) => m.speechEndToFirstTokenMs).filter((x) => x !== null);
  const fin = done.map((m) => m.finalToFirstTokenMs).filter((x) => x !== null);
  const spec = done.filter((m) => m.speculative).length;
  console.log(`answers: ${done.length} for 6 spoken lines, 5 of them questions (${spec} started speculatively)`);
  console.log(`end of speech to first answer token: median ${pctl(se, 50)} ms, p95 ${pctl(se, 95)} ms`);
  console.log(`final transcript to first token:     median ${pctl(fin, 50)} ms, p95 ${pctl(fin, 95)} ms (negative: ready before the final transcript)`);
  if (useFakes) console.log(`(fake providers: ${config.stt.fakeSilenceMs} ms end-of-speech silence, ${fakeFinal} ms speech finalisation, ${fakeTtft} ms model first token)`);
}
