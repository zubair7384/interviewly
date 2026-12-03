import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHANNEL, HEADER_BYTES, decodeAudioFrame, encodeAudioFrame, floatToPcm16, rms } from '../shared/protocol.mjs';

test('audio frame round-trips header and samples', () => {
  const pcm = Int16Array.from([0, 1, -1, 32767, -32768, 1234]);
  const buf = encodeAudioFrame({ channel: CHANNEL.MIC, seq: 4_000_000_001, captureMs: 123_456_789, pcm });
  assert.equal(buf.byteLength, HEADER_BYTES + pcm.byteLength);
  const f = decodeAudioFrame(buf);
  assert.equal(f.channel, CHANNEL.MIC);
  assert.equal(f.seq, 4_000_000_001);
  assert.equal(f.captureMs, 123_456_789);
  assert.deepEqual([...f.pcm], [...pcm]);
});

test('decoding rejects short frames, wrong version and unknown channel', () => {
  assert.throws(() => decodeAudioFrame(new Uint8Array(5)), /too short/);
  const bad = encodeAudioFrame({ channel: CHANNEL.SYSTEM, seq: 1, captureMs: 0, pcm: new Int16Array(2) });
  bad[0] = 9;
  assert.throws(() => decodeAudioFrame(bad), /version/);
  bad[0] = 1; bad[1] = 7;
  assert.throws(() => decodeAudioFrame(bad), /channel/);
});

test('decoding works on a view with a non-zero byte offset', () => {
  const frame = encodeAudioFrame({ channel: CHANNEL.SYSTEM, seq: 2, captureMs: 40, pcm: Int16Array.from([5, -5]) });
  const padded = new Uint8Array(frame.byteLength + 3);
  padded.set(frame, 3);
  assert.deepEqual([...decodeAudioFrame(padded.subarray(3)).pcm], [5, -5]);
});

test('float conversion clamps and rms measures level', () => {
  assert.deepEqual([...floatToPcm16(Float32Array.from([-2, -1, 0, 1, 2]))], [-32768, -32768, 0, 32767, 32767]);
  assert.equal(rms(new Int16Array(10)), 0);
  assert.ok(Math.abs(rms(Int16Array.from([16384, -16384])) - 0.5) < 1e-6);
});
