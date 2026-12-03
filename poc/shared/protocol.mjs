// Real-time protocol v1 shared by the relay (Node) and the desktop renderer (browser).
// Spec: docs/milestone-2/websocket-protocol.md. Plain JavaScript so both sides can import it.

export const PROTOCOL_VERSION = 1;
export const FRAME_VERSION = 0x01;
export const CHANNEL = Object.freeze({ SYSTEM: 0x01, MIC: 0x02 });
export const SAMPLE_RATE = 16000;
export const HEADER_BYTES = 14;

/**
 * Encode one audio frame: version (1), channel (1), seq (uint32 BE), captureMs (uint64 BE), PCM s16le.
 * @param {{channel:number, seq:number, captureMs:number, pcm:Int16Array}} f
 * @returns {Uint8Array}
 */
export function encodeAudioFrame({ channel, seq, captureMs, pcm }) {
  const out = new Uint8Array(HEADER_BYTES + pcm.byteLength);
  const view = new DataView(out.buffer);
  view.setUint8(0, FRAME_VERSION);
  view.setUint8(1, channel);
  view.setUint32(2, seq >>> 0, false);
  view.setBigUint64(6, BigInt(Math.max(0, Math.round(captureMs))), false);
  const body = new DataView(out.buffer, HEADER_BYTES);
  for (let i = 0; i < pcm.length; i++) body.setInt16(i * 2, pcm[i], true);
  return out;
}

/**
 * Decode an audio frame produced by encodeAudioFrame.
 * @param {ArrayBuffer|Uint8Array} buf
 * @returns {{version:number, channel:number, seq:number, captureMs:number, pcm:Int16Array}}
 */
export function decodeAudioFrame(buf) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (bytes.byteLength < HEADER_BYTES) throw new Error('audio frame too short');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = view.getUint8(0);
  if (version !== FRAME_VERSION) throw new Error(`unsupported frame version ${version}`);
  const channel = view.getUint8(1);
  if (channel !== CHANNEL.SYSTEM && channel !== CHANNEL.MIC) throw new Error(`unknown channel ${channel}`);
  const seq = view.getUint32(2, false);
  const captureMs = Number(view.getBigUint64(6, false));
  const n = (bytes.byteLength - HEADER_BYTES) >> 1;
  const pcm = new Int16Array(n);
  for (let i = 0; i < n; i++) pcm[i] = view.getInt16(HEADER_BYTES + i * 2, true);
  return { version, channel, seq, captureMs, pcm };
}

/** Convert Float32 samples in [-1, 1] to Int16 PCM. */
export function floatToPcm16(float32) {
  const out = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

/** Root-mean-square level of Int16 PCM, 0..1. */
export function rms(pcm) {
  if (!pcm.length) return 0;
  let sum = 0;
  for (let i = 0; i < pcm.length; i++) { const v = pcm[i] / 32768; sum += v * v; }
  return Math.sqrt(sum / pcm.length);
}

let counter = 0;
/** Build a JSON event envelope. */
export function envelope(type, data, { sessionId = null, seq = 0 } = {}) {
  counter = (counter + 1) % 1e9;
  return { v: PROTOCOL_VERSION, type, id: `evt_${Date.now().toString(36)}_${counter}`, sessionId, seq, ts: Date.now(), data: data ?? {} };
}
