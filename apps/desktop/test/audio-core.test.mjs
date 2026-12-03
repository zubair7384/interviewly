// Voice activity detection and framing used by the capture window (compiled renderer module).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FrameBatcher, Vad, floatToPcm16, FRAME_SAMPLES } from '../out/renderer-tsc/renderer/audio-core.js';

const RATE = 16000;
const tone = (ms, amp = 0.3) => { const n = (ms / 1000) * RATE, o = new Int16Array(n); for (let i = 0; i < n; i++) o[i] = Math.round(Math.sin(2 * Math.PI * 220 * i / RATE) * amp * 32767); return o; };
const noise = (ms, amp) => { const n = (ms / 1000) * RATE, o = new Int16Array(n); for (let i = 0; i < n; i++) o[i] = Math.round((Math.random() * 2 - 1) * amp * 32767); return o; };
const frames = (pcm) => { const out = []; for (let i = 0; i < pcm.length; i += FRAME_SAMPLES) out.push(pcm.slice(i, i + FRAME_SAMPLES)); return out; };

test('float samples convert to 16-bit with clipping', () => {
  assert.deepEqual([...floatToPcm16(new Float32Array([0, 1, -1, 2, -2, 0.5]))], [0, 32767, -32768, 32767, -32768, 16384]);
});

test('batcher turns 128-sample worklet blocks into 40 ms frames without losing samples', () => {
  const out = [];
  const b = new FrameBatcher((f) => out.push(f.slice()));
  const src = new Int16Array(128 * 50).map((_, i) => i % 30000);
  for (let i = 0; i < src.length; i += 128) b.push(src.subarray(i, i + 128));
  assert.equal(out.length, Math.floor(src.length / FRAME_SAMPLES));
  assert.deepEqual(out[1].slice(0, 3), src.slice(640, 643));
});

test('sends speech with a lead-in and a tail, skips long silence, keeps the capture clock running', () => {
  const vad = new Vad({ prerollFrames: 5, hangoverMs: 400 });
  const sent = [], changes = [];
  const feed = (pcm) => { for (const f of frames(pcm)) { const r = vad.push(f); sent.push(...r.send.map((x) => x.captureMs)); if (r.change) changes.push([r.change, r.send[0]?.captureMs ?? null]); } };
  feed(noise(2000, 0.002)); // quiet room
  feed(tone(1000));        // speech from 2000 ms
  feed(noise(2000, 0.002)); // silence
  feed(tone(400));         // speech from 5000 ms
  assert.deepEqual(changes.map((c) => c[0]), ['speech', 'silence', 'speech']);
  assert.equal(changes[0][1], 2000 - 5 * 40, 'lead-in starts five frames before the speech');
  // Tail: frames up to 400 ms after the last speech frame, then nothing until the next speech.
  const firstBurst = sent.filter((t) => t < 4500);
  assert.equal(Math.max(...firstBurst), 2960 + 400);
  assert.ok(!sent.some((t) => t > 3400 && t < 5000 - 5 * 40));
  assert.ok(sent.includes(5000 - 5 * 40) && sent.includes(5360));
  // Roughly half of the 5.4 s was sent.
  assert.ok(sent.length * 40 < 3200, `sent ${sent.length * 40} ms`);
});

test('adapts to a noisy room: steady noise is not speech, speech above it is', () => {
  const vad = new Vad();
  // A fan starts: it may count as speech until the 5-second window has seen it, then it is ignored.
  for (const f of frames(noise(5000, 0.03))) vad.push(f);
  const later = frames(noise(3000, 0.03)).map((f) => vad.push(f).change).filter(Boolean);
  assert.ok(!later.includes('speech'));
  assert.equal(vad.speaking, false);
  assert.ok(vad.noiseFloor > 0.01, `floor ${vad.noiseFloor}`);
  // Someone speaks over the fan.
  assert.equal(frames(tone(400, 0.4)).map((f) => vad.push(f).change).filter(Boolean)[0], 'speech');
});
