import { z } from 'zod';
export declare const PROTOCOL_VERSION = 1;
export declare const FRAME_VERSION = 1;
export declare const AUDIO_HEADER_BYTES = 14;
export declare const SAMPLE_RATE = 16000;
export declare const CHANNEL: {
    readonly SYSTEM: 1;
    readonly MIC: 2;
};
export type Channel = (typeof CHANNEL)[keyof typeof CHANNEL];
export declare const SPEAKER_BY_CHANNEL: Record<Channel, 'INTERVIEWER' | 'CANDIDATE'>;
/** Close codes from the protocol. */
export declare const CLOSE: {
    readonly INVALID_TICKET: 4001;
    readonly SUSPENDED: 4003;
    readonly REPLACED: 4009;
    readonly RATE_LIMITED: 4029;
    readonly NO_HOURS: 4402;
    readonly PROTOCOL: 4400;
};
export interface Envelope<T = unknown> {
    v: number;
    type: string;
    id: string;
    sessionId?: string;
    seq: number;
    ts: number;
    data: T;
}
export interface AudioFrame {
    channel: Channel;
    seq: number;
    captureMs: number;
    pcm: Int16Array;
}
export declare function encodeAudioFrame(f: AudioFrame): Uint8Array;
export declare function decodeAudioFrame(buf: ArrayBuffer | Uint8Array): AudioFrame;
/** Root mean square level of 16-bit audio, 0 to 1. */
export declare function rms(pcm: Int16Array): number;
export declare const ClientMessage: z.ZodDiscriminatedUnion<[z.ZodObject<{
    type: z.ZodLiteral<"session.start">;
    data: z.ZodObject<{
        clientVersion: z.ZodString;
        platform: z.ZodEnum<{
            WINDOWS: "WINDOWS";
            MACOS: "MACOS";
        }>;
        sttMode: z.ZodDefault<z.ZodLiteral<"CLOUD">>;
        lastServerSeq: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strip>;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"audio.vad">;
    data: z.ZodObject<{
        channel: z.ZodUnion<readonly [z.ZodLiteral<1>, z.ZodLiteral<2>]>;
        state: z.ZodEnum<{
            speech: "speech";
            silence: "silence";
        }>;
        atMs: z.ZodNumber;
    }, z.core.$strip>;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"answer.request">;
    data: z.ZodDefault<z.ZodObject<{
        text: z.ZodOptional<z.ZodString>;
        afterSeq: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strip>>;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"answer.cancel">;
    data: z.ZodObject<{
        answerId: z.ZodString;
    }, z.core.$strip>;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"answer.style">;
    data: z.ZodObject<{
        answerId: z.ZodString;
        style: z.ZodEnum<{
            star: "star";
            shorter: "shorter";
            longer: "longer";
        }>;
    }, z.core.$strip>;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"session.pause">;
    data: z.ZodOptional<z.ZodObject<{}, z.core.$strip>>;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"session.resume">;
    data: z.ZodOptional<z.ZodObject<{}, z.core.$strip>>;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"session.end">;
    data: z.ZodOptional<z.ZodObject<{}, z.core.$strip>>;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"privacy.status">;
    data: z.ZodObject<{
        protected: z.ZodBoolean;
        method: z.ZodEnum<{
            WDA_EXCLUDEFROMCAPTURE: "WDA_EXCLUDEFROMCAPTURE";
            NSWINDOW_SHARING_NONE: "NSWINDOW_SHARING_NONE";
            NONE: "NONE";
        }>;
        selfTest: z.ZodEnum<{
            passed: "passed";
            failed: "failed";
            not_run: "not_run";
        }>;
    }, z.core.$strip>;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"ping">;
    data: z.ZodOptional<z.ZodObject<{}, z.core.$strip>>;
}, z.core.$strip>], "type">;
export type ClientMessage = z.infer<typeof ClientMessage>;
export declare const CreateSessionRequest: z.ZodObject<{
    mode: z.ZodDefault<z.ZodEnum<{
        LIVE: "LIVE";
        MOCK: "MOCK";
    }>>;
    company: z.ZodOptional<z.ZodString>;
    role: z.ZodOptional<z.ZodString>;
    language: z.ZodDefault<z.ZodEnum<{
        "ur-en": "ur-en";
        en: "en";
    }>>;
    resumeId: z.ZodOptional<z.ZodString>;
    jobId: z.ZodOptional<z.ZodString>;
    recordingReminderAccepted: z.ZodLiteral<true>;
    policyVersion: z.ZodString;
}, z.core.$strict>;
export type CreateSessionRequest = z.infer<typeof CreateSessionRequest>;
export declare const WsTicket: z.ZodObject<{
    url: z.ZodString;
    ticket: z.ZodString;
    expiresIn: z.ZodNumber;
}, z.core.$strip>;
export type WsTicket = z.infer<typeof WsTicket>;
export declare const CreateDocumentRequest: z.ZodObject<{
    kind: z.ZodEnum<{
        RESUME: "RESUME";
        JOB_DESCRIPTION: "JOB_DESCRIPTION";
    }>;
    title: z.ZodString;
    text: z.ZodString;
}, z.core.$strict>;
export type CreateDocumentRequest = z.infer<typeof CreateDocumentRequest>;
