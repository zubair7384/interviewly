"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CreateDocumentRequest = exports.WsTicket = exports.CreateSessionRequest = exports.ClientMessage = exports.CLOSE = exports.SPEAKER_BY_CHANNEL = exports.CHANNEL = exports.SAMPLE_RATE = exports.AUDIO_HEADER_BYTES = exports.FRAME_VERSION = exports.PROTOCOL_VERSION = void 0;
exports.encodeAudioFrame = encodeAudioFrame;
exports.decodeAudioFrame = decodeAudioFrame;
exports.rms = rms;
// Real-time protocol v1 (docs/milestone-2/websocket-protocol.md): envelope, client messages, audio frames.
// Used by the API gateway and the desktop main process. No Node-only APIs, so it also runs in browsers.
const zod_1 = require("zod");
exports.PROTOCOL_VERSION = 1;
exports.FRAME_VERSION = 0x01;
exports.AUDIO_HEADER_BYTES = 14;
exports.SAMPLE_RATE = 16_000;
exports.CHANNEL = { SYSTEM: 0x01, MIC: 0x02 };
exports.SPEAKER_BY_CHANNEL = { 1: 'INTERVIEWER', 2: 'CANDIDATE' };
/** Close codes from the protocol. */
exports.CLOSE = { INVALID_TICKET: 4001, SUSPENDED: 4003, REPLACED: 4009, RATE_LIMITED: 4029, NO_HOURS: 4402, PROTOCOL: 4400 };
function encodeAudioFrame(f) {
    const out = new Uint8Array(exports.AUDIO_HEADER_BYTES + f.pcm.byteLength);
    const view = new DataView(out.buffer);
    view.setUint8(0, exports.FRAME_VERSION);
    view.setUint8(1, f.channel);
    view.setUint32(2, f.seq >>> 0, false);
    view.setBigUint64(6, BigInt(Math.max(0, Math.round(f.captureMs))), false);
    for (let i = 0; i < f.pcm.length; i++)
        view.setInt16(exports.AUDIO_HEADER_BYTES + i * 2, f.pcm[i], true);
    return out;
}
function decodeAudioFrame(buf) {
    const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    if (bytes.byteLength < exports.AUDIO_HEADER_BYTES + 2 || (bytes.byteLength - exports.AUDIO_HEADER_BYTES) % 2 !== 0)
        throw new Error('Malformed audio frame.');
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (view.getUint8(0) !== exports.FRAME_VERSION)
        throw new Error('Unsupported audio frame version.');
    const channel = view.getUint8(1);
    if (channel !== exports.CHANNEL.SYSTEM && channel !== exports.CHANNEL.MIC)
        throw new Error('Unknown audio channel.');
    const samples = (bytes.byteLength - exports.AUDIO_HEADER_BYTES) / 2;
    if (samples > exports.SAMPLE_RATE / 10 * 1.05)
        throw new Error('Audio frame longer than 100 ms.');
    const pcm = new Int16Array(samples);
    for (let i = 0; i < samples; i++)
        pcm[i] = view.getInt16(exports.AUDIO_HEADER_BYTES + i * 2, true);
    return { channel: channel, seq: view.getUint32(2, false), captureMs: Number(view.getBigUint64(6, false)), pcm };
}
/** Root mean square level of 16-bit audio, 0 to 1. */
function rms(pcm) {
    if (!pcm.length)
        return 0;
    let sum = 0;
    for (let i = 0; i < pcm.length; i++) {
        const s = pcm[i] / 32768;
        sum += s * s;
    }
    return Math.sqrt(sum / pcm.length);
}
// ---------------------------------------------------------------- client messages
const ChannelSchema = zod_1.z.union([zod_1.z.literal(1), zod_1.z.literal(2)]);
exports.ClientMessage = zod_1.z.discriminatedUnion('type', [
    zod_1.z.object({ type: zod_1.z.literal('session.start'), data: zod_1.z.object({ clientVersion: zod_1.z.string().max(32), platform: zod_1.z.enum(['WINDOWS', 'MACOS']), sttMode: zod_1.z.literal('CLOUD').default('CLOUD'), lastServerSeq: zod_1.z.number().int().nonnegative().optional() }) }),
    zod_1.z.object({ type: zod_1.z.literal('audio.vad'), data: zod_1.z.object({ channel: ChannelSchema, state: zod_1.z.enum(['speech', 'silence']), atMs: zod_1.z.number().int().nonnegative() }) }),
    zod_1.z.object({ type: zod_1.z.literal('answer.request'), data: zod_1.z.object({ text: zod_1.z.string().max(2000).optional(), afterSeq: zod_1.z.number().int().optional() }).default({}) }),
    zod_1.z.object({ type: zod_1.z.literal('answer.cancel'), data: zod_1.z.object({ answerId: zod_1.z.string().max(64) }) }),
    zod_1.z.object({ type: zod_1.z.literal('answer.style'), data: zod_1.z.object({ answerId: zod_1.z.string().max(64), style: zod_1.z.enum(['shorter', 'longer', 'star']) }) }),
    zod_1.z.object({ type: zod_1.z.literal('session.pause'), data: zod_1.z.object({}).optional() }),
    zod_1.z.object({ type: zod_1.z.literal('session.resume'), data: zod_1.z.object({}).optional() }),
    zod_1.z.object({ type: zod_1.z.literal('session.end'), data: zod_1.z.object({}).optional() }),
    zod_1.z.object({ type: zod_1.z.literal('privacy.status'), data: zod_1.z.object({ protected: zod_1.z.boolean(), method: zod_1.z.enum(['WDA_EXCLUDEFROMCAPTURE', 'NSWINDOW_SHARING_NONE', 'NONE']), selfTest: zod_1.z.enum(['passed', 'failed', 'not_run']) }) }),
    zod_1.z.object({ type: zod_1.z.literal('ping'), data: zod_1.z.object({}).optional() }),
]);
// ---------------------------------------------------------------- REST
exports.CreateSessionRequest = zod_1.z.object({
    mode: zod_1.z.enum(['LIVE', 'MOCK']).default('LIVE'),
    company: zod_1.z.string().trim().max(120).optional(),
    role: zod_1.z.string().trim().max(120).optional(),
    language: zod_1.z.enum(['en', 'ur-en']).default('en'),
    resumeId: zod_1.z.string().uuid().optional(),
    jobId: zod_1.z.string().uuid().optional(),
    /** The user confirmed the reminder to follow local recording laws and employer rules. */
    recordingReminderAccepted: zod_1.z.literal(true),
    policyVersion: zod_1.z.string().min(1).max(32),
}).strict();
exports.WsTicket = zod_1.z.object({ url: zod_1.z.string(), ticket: zod_1.z.string(), expiresIn: zod_1.z.number().int() });
exports.CreateDocumentRequest = zod_1.z.object({
    kind: zod_1.z.enum(['RESUME', 'JOB_DESCRIPTION']),
    title: zod_1.z.string().trim().min(1).max(120),
    text: zod_1.z.string().trim().min(40, 'Paste at least a few lines.').max(40_000, 'Keep it under 40,000 characters.'),
}).strict();
//# sourceMappingURL=realtime.js.map