// Real-time protocol v1 (docs/milestone-2/websocket-protocol.md): envelope, client messages, audio frames.
// Used by the API gateway and the desktop main process. No Node-only APIs, so it also runs in browsers.
import { z } from 'zod';

export const PROTOCOL_VERSION = 1;
export const FRAME_VERSION = 0x01;
export const AUDIO_HEADER_BYTES = 14;
export const SAMPLE_RATE = 16_000;
export const CHANNEL = { SYSTEM: 0x01, MIC: 0x02 } as const;
export type Channel = (typeof CHANNEL)[keyof typeof CHANNEL];
export const SPEAKER_BY_CHANNEL: Record<Channel, 'INTERVIEWER' | 'CANDIDATE'> = { 1: 'INTERVIEWER', 2: 'CANDIDATE' };

/** Close codes from the protocol. */
export const CLOSE = { INVALID_TICKET: 4001, SUSPENDED: 4003, REPLACED: 4009, RATE_LIMITED: 4029, NO_HOURS: 4402, PROTOCOL: 4400 } as const;

export interface Envelope<T = unknown> { v: number; type: string; id: string; sessionId?: string; seq: number; ts: number; data: T }

// ---------------------------------------------------------------- audio frames
export interface AudioFrame { channel: Channel; seq: number; captureMs: number; pcm: Int16Array }

const LITTLE_ENDIAN = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1;

export function encodeAudioFrame(f: AudioFrame): Uint8Array {
  const out = new Uint8Array(AUDIO_HEADER_BYTES + f.pcm.byteLength);
  const view = new DataView(out.buffer);
  view.setUint8(0, FRAME_VERSION);
  view.setUint8(1, f.channel);
  view.setUint32(2, f.seq >>> 0, false);
  view.setBigUint64(6, BigInt(Math.max(0, Math.round(f.captureMs))), false);
  if (LITTLE_ENDIAN) out.set(new Uint8Array(f.pcm.buffer, f.pcm.byteOffset, f.pcm.byteLength), AUDIO_HEADER_BYTES);
  else for (let i = 0; i < f.pcm.length; i++) view.setInt16(AUDIO_HEADER_BYTES + i * 2, f.pcm[i], true);
  return out;
}

export function decodeAudioFrame(buf: ArrayBuffer | Uint8Array): AudioFrame {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (bytes.byteLength < AUDIO_HEADER_BYTES + 2 || (bytes.byteLength - AUDIO_HEADER_BYTES) % 2 !== 0) throw new Error('Malformed audio frame.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint8(0) !== FRAME_VERSION) throw new Error('Unsupported audio frame version.');
  const channel = view.getUint8(1);
  if (channel !== CHANNEL.SYSTEM && channel !== CHANNEL.MIC) throw new Error('Unknown audio channel.');
  const samples = (bytes.byteLength - AUDIO_HEADER_BYTES) / 2;
  if (samples > SAMPLE_RATE / 10 * 1.05) throw new Error('Audio frame longer than 100 ms.');
  let pcm: Int16Array;
  if (LITTLE_ENDIAN) {
    // Fast path: copy the samples in one go (the wire format is little-endian, like nearly every CPU).
    const copy = new Uint8Array(samples * 2);
    copy.set(bytes.subarray(AUDIO_HEADER_BYTES, AUDIO_HEADER_BYTES + samples * 2));
    pcm = new Int16Array(copy.buffer);
  } else {
    pcm = new Int16Array(samples);
    for (let i = 0; i < samples; i++) pcm[i] = view.getInt16(AUDIO_HEADER_BYTES + i * 2, true);
  }
  return { channel: channel as Channel, seq: view.getUint32(2, false), captureMs: Number(view.getBigUint64(6, false)), pcm };
}

/** Root mean square level of 16-bit audio, 0 to 1. */
export function rms(pcm: Int16Array): number {
  if (!pcm.length) return 0;
  let sum = 0;
  for (let i = 0; i < pcm.length; i++) { const s = pcm[i] / 32768; sum += s * s; }
  return Math.sqrt(sum / pcm.length);
}

// ---------------------------------------------------------------- client messages
const ChannelSchema = z.union([z.literal(1), z.literal(2)]);

export const ClientMessage = z.discriminatedUnion('type', [
  z.object({ type: z.literal('session.start'), data: z.object({ clientVersion: z.string().max(32), platform: z.enum(['WINDOWS', 'MACOS']), sttMode: z.literal('CLOUD').default('CLOUD'), lastServerSeq: z.number().int().nonnegative().optional() }) }),
  z.object({ type: z.literal('audio.vad'), data: z.object({ channel: ChannelSchema, state: z.enum(['speech', 'silence']), atMs: z.number().int().nonnegative() }) }),
  z.object({ type: z.literal('answer.request'), data: z.object({ text: z.string().max(2000).optional(), afterSeq: z.number().int().optional() }).default({}) }),
  z.object({ type: z.literal('answer.cancel'), data: z.object({ answerId: z.string().max(64) }) }),
  z.object({ type: z.literal('answer.style'), data: z.object({ answerId: z.string().max(64), style: z.enum(['shorter', 'longer', 'star']) }) }),
  z.object({ type: z.literal('session.pause'), data: z.object({}).optional() }),
  z.object({ type: z.literal('session.resume'), data: z.object({}).optional() }),
  z.object({ type: z.literal('session.end'), data: z.object({}).optional() }),
  z.object({ type: z.literal('privacy.status'), data: z.object({ protected: z.boolean(), method: z.enum(['WDA_EXCLUDEFROMCAPTURE', 'NSWINDOW_SHARING_NONE', 'NONE']), selfTest: z.enum(['passed', 'failed', 'not_run']) }) }),
  z.object({ type: z.literal('ping'), data: z.object({}).optional() }),
  /** Mock interviews: the browser moved to question `index`; the server writes it into the transcript. */
  z.object({ type: z.literal('mock.question'), data: z.object({ index: z.number().int().min(0).max(20) }) }),
]);
export type ClientMessage = z.infer<typeof ClientMessage>;

// ---------------------------------------------------------------- REST
export const CreateSessionRequest = z.object({
  mode: z.enum(['LIVE', 'MOCK']).default('LIVE'),
  company: z.string().trim().max(120).optional(),
  role: z.string().trim().max(120).optional(),
  language: z.enum(['en', 'ur-en']).default('en'),
  resumeId: z.string().uuid().optional(),
  jobId: z.string().uuid().optional(),
  /** The user confirmed the reminder to follow local recording laws and employer rules. */
  recordingReminderAccepted: z.literal(true),
  policyVersion: z.string().min(1).max(32),
}).strict();
export type CreateSessionRequest = z.infer<typeof CreateSessionRequest>;

export const WsTicket = z.object({ url: z.string(), ticket: z.string(), expiresIn: z.number().int() });
export type WsTicket = z.infer<typeof WsTicket>;

export const CreateDocumentRequest = z.object({
  kind: z.enum(['RESUME', 'JOB_DESCRIPTION']),
  title: z.string().trim().min(1).max(120),
  text: z.string().trim().min(40, 'Paste at least a few lines.').max(40_000, 'Keep it under 40,000 characters.'),
}).strict();
export type CreateDocumentRequest = z.infer<typeof CreateDocumentRequest>;
