import { z } from 'zod';
export declare const Email: z.ZodPipe<z.ZodEmail, z.ZodTransform<string, string>>;
export declare const Password: z.ZodString;
export declare const RegisterRequest: z.ZodObject<{
    email: z.ZodPipe<z.ZodEmail, z.ZodTransform<string, string>>;
    password: z.ZodString;
    name: z.ZodOptional<z.ZodString>;
    acceptTermsVersion: z.ZodString;
}, z.core.$strip>;
export type RegisterRequest = z.infer<typeof RegisterRequest>;
export declare const LoginRequest: z.ZodObject<{
    email: z.ZodPipe<z.ZodEmail, z.ZodTransform<string, string>>;
    password: z.ZodString;
    mfaCode: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type LoginRequest = z.infer<typeof LoginRequest>;
export declare const RefreshRequest: z.ZodObject<{
    refreshToken: z.ZodString;
}, z.core.$strip>;
export declare const TokenOnlyRequest: z.ZodObject<{
    token: z.ZodString;
}, z.core.$strip>;
export declare const ForgotPasswordRequest: z.ZodObject<{
    email: z.ZodPipe<z.ZodEmail, z.ZodTransform<string, string>>;
}, z.core.$strip>;
export declare const ResetPasswordRequest: z.ZodObject<{
    token: z.ZodString;
    password: z.ZodString;
}, z.core.$strip>;
export declare const DeviceInput: z.ZodObject<{
    fingerprint: z.ZodString;
    platform: z.ZodEnum<{
        WINDOWS: "WINDOWS";
        MACOS: "MACOS";
    }>;
    osVersion: z.ZodOptional<z.ZodString>;
    appVersion: z.ZodOptional<z.ZodString>;
    label: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type DeviceInput = z.infer<typeof DeviceInput>;
export declare const DesktopAuthorizeRequest: z.ZodObject<{
    codeChallenge: z.ZodString;
    codeChallengeMethod: z.ZodLiteral<"S256">;
    state: z.ZodString;
    device: z.ZodObject<{
        fingerprint: z.ZodString;
        platform: z.ZodEnum<{
            WINDOWS: "WINDOWS";
            MACOS: "MACOS";
        }>;
        osVersion: z.ZodOptional<z.ZodString>;
        appVersion: z.ZodOptional<z.ZodString>;
        label: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>;
}, z.core.$strip>;
export type DesktopAuthorizeRequest = z.infer<typeof DesktopAuthorizeRequest>;
export declare const DesktopTokenRequest: z.ZodObject<{
    code: z.ZodString;
    codeVerifier: z.ZodString;
}, z.core.$strip>;
export declare const TokenPair: z.ZodObject<{
    accessToken: z.ZodString;
    refreshToken: z.ZodString;
    expiresIn: z.ZodNumber;
}, z.core.$strip>;
export type TokenPair = z.infer<typeof TokenPair>;
export declare const UpdateMeRequest: z.ZodObject<{
    name: z.ZodOptional<z.ZodString>;
    locale: z.ZodOptional<z.ZodString>;
    country: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
export declare const SettingsSchema: z.ZodObject<{
    answerStyle: z.ZodOptional<z.ZodEnum<{
        concise: "concise";
        detailed: "detailed";
        star: "star";
    }>>;
    answerLanguage: z.ZodOptional<z.ZodString>;
    customInstructions: z.ZodOptional<z.ZodString>;
    hideFromScreenShare: z.ZodOptional<z.ZodBoolean>;
    retentionDays: z.ZodOptional<z.ZodUnion<readonly [z.ZodLiteral<0>, z.ZodLiteral<7>, z.ZodLiteral<30>, z.ZodLiteral<90>]>>;
    overlay: z.ZodOptional<z.ZodObject<{
        opacity: z.ZodOptional<z.ZodNumber>;
        fontSize: z.ZodOptional<z.ZodNumber>;
        theme: z.ZodOptional<z.ZodEnum<{
            dark: "dark";
            light: "light";
        }>>;
    }, z.core.$strict>>;
}, z.core.$strict>;
export type Settings = z.infer<typeof SettingsSchema>;
/** Stable error codes returned in RFC 9457 problem responses. */
export declare const ErrorCode: {
    readonly VALIDATION: "VALIDATION_FAILED";
    readonly EMAIL_TAKEN: "EMAIL_TAKEN";
    readonly INVALID_CREDENTIALS: "INVALID_CREDENTIALS";
    readonly EMAIL_NOT_VERIFIED: "EMAIL_NOT_VERIFIED";
    readonly TOKEN_INVALID: "TOKEN_INVALID";
    readonly TOKEN_REUSED: "TOKEN_REUSED";
    readonly UNAUTHORIZED: "UNAUTHORIZED";
    readonly FORBIDDEN: "FORBIDDEN";
    readonly DEVICE_LIMIT: "DEVICE_LIMIT";
    readonly NOT_FOUND: "NOT_FOUND";
    readonly RATE_LIMITED: "RATE_LIMITED";
    readonly SUSPENDED: "ACCOUNT_SUSPENDED";
    readonly SESSION_ENDED: "SESSION_ENDED";
    readonly SESSION_LIVE: "SESSION_LIVE";
};
export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];
export * from './realtime';
