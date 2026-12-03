// Synthetic audio for tests: tone bursts stand in for speech, zeros for silence. 16 kHz mono.
export const RATE = 16_000;

export function tone(ms: number, amp = 0.3, hz = 220): Int16Array {
  const n = Math.round((ms / 1000) * RATE);
  const out = new Int16Array(n);
  for (let i = 0; i < n; i++) out[i] = Math.round(Math.sin((2 * Math.PI * hz * i) / RATE) * amp * 32767);
  return out;
}
export const silence = (ms: number) => new Int16Array(Math.round((ms / 1000) * RATE));

/** Splits audio into frames of `frameMs`. */
export function frames(pcm: Int16Array, frameMs = 40): Int16Array[] {
  const size = Math.round((frameMs / 1000) * RATE);
  const out: Int16Array[] = [];
  for (let i = 0; i < pcm.length; i += size) out.push(pcm.slice(i, i + size));
  return out;
}

/** One "utterance": speech for `speechMs`, then a pause long enough for endpointing. */
export const utterance = (speechMs = 1500, pauseMs = 800) => [...frames(tone(speechMs)), ...frames(silence(pauseMs))];

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
