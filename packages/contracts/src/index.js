"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ErrorCode = exports.SettingsSchema = exports.UpdateMeRequest = exports.TokenPair = exports.DesktopTokenRequest = exports.DesktopAuthorizeRequest = exports.DeviceInput = exports.ResetPasswordRequest = exports.ForgotPasswordRequest = exports.TokenOnlyRequest = exports.RefreshRequest = exports.LoginRequest = exports.RegisterRequest = exports.Password = exports.Email = void 0;
// Shared request/response schemas. Mirrors docs/milestone-2/openapi.yaml; change both together.
const zod_1 = require("zod");
exports.Email = zod_1.z.email().max(254).transform((s) => s.trim().toLowerCase());
exports.Password = zod_1.z.string().min(10, 'Use at least 10 characters.').max(128);
exports.RegisterRequest = zod_1.z.object({
    email: exports.Email,
    password: exports.Password,
    name: zod_1.z.string().trim().min(1).max(100).optional(),
    acceptTermsVersion: zod_1.z.string().min(1).max(32),
});
exports.LoginRequest = zod_1.z.object({
    email: exports.Email,
    password: zod_1.z.string().min(1).max(128),
    mfaCode: zod_1.z.string().regex(/^\d{6}$/).optional(),
});
exports.RefreshRequest = zod_1.z.object({ refreshToken: zod_1.z.string().min(20).max(512) });
exports.TokenOnlyRequest = zod_1.z.object({ token: zod_1.z.string().min(20).max(512) });
exports.ForgotPasswordRequest = zod_1.z.object({ email: exports.Email });
exports.ResetPasswordRequest = zod_1.z.object({ token: zod_1.z.string().min(20).max(512), password: exports.Password });
exports.DeviceInput = zod_1.z.object({
    fingerprint: zod_1.z.string().min(16).max(256),
    platform: zod_1.z.enum(['WINDOWS', 'MACOS']),
    osVersion: zod_1.z.string().max(64).optional(),
    appVersion: zod_1.z.string().max(32).optional(),
    label: zod_1.z.string().max(80).optional(),
});
exports.DesktopAuthorizeRequest = zod_1.z.object({
    codeChallenge: zod_1.z.string().regex(/^[A-Za-z0-9_-]{43,128}$/, 'Expected a base64url SHA-256 challenge.'),
    codeChallengeMethod: zod_1.z.literal('S256'),
    state: zod_1.z.string().min(8).max(128),
    device: exports.DeviceInput,
});
exports.DesktopTokenRequest = zod_1.z.object({
    code: zod_1.z.string().min(20).max(256),
    codeVerifier: zod_1.z.string().regex(/^[A-Za-z0-9._~-]{43,128}$/, 'Expected an RFC 7636 code verifier.'),
});
exports.TokenPair = zod_1.z.object({ accessToken: zod_1.z.string(), refreshToken: zod_1.z.string(), expiresIn: zod_1.z.number().int() });
exports.UpdateMeRequest = zod_1.z.object({
    name: zod_1.z.string().trim().min(1).max(100).optional(),
    locale: zod_1.z.string().max(10).optional(),
    country: zod_1.z.string().length(2).toUpperCase().optional(),
}).strict();
exports.SettingsSchema = zod_1.z.object({
    answerStyle: zod_1.z.enum(['concise', 'detailed', 'star']).optional(),
    answerLanguage: zod_1.z.string().max(10).optional(),
    customInstructions: zod_1.z.string().max(2000).optional(),
    hideFromScreenShare: zod_1.z.boolean().optional(),
    retentionDays: zod_1.z.union([zod_1.z.literal(0), zod_1.z.literal(7), zod_1.z.literal(30), zod_1.z.literal(90)]).optional(),
    overlay: zod_1.z.object({
        opacity: zod_1.z.number().min(0.4).max(1).optional(),
        fontSize: zod_1.z.number().int().min(14).max(22).optional(),
        theme: zod_1.z.enum(['dark', 'light']).optional(),
    }).strict().optional(),
}).strict();
/** Stable error codes returned in RFC 9457 problem responses. */
exports.ErrorCode = {
    VALIDATION: 'VALIDATION_FAILED',
    EMAIL_TAKEN: 'EMAIL_TAKEN',
    INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
    EMAIL_NOT_VERIFIED: 'EMAIL_NOT_VERIFIED',
    TOKEN_INVALID: 'TOKEN_INVALID',
    TOKEN_REUSED: 'TOKEN_REUSED',
    UNAUTHORIZED: 'UNAUTHORIZED',
    FORBIDDEN: 'FORBIDDEN',
    DEVICE_LIMIT: 'DEVICE_LIMIT',
    NOT_FOUND: 'NOT_FOUND',
    RATE_LIMITED: 'RATE_LIMITED',
    SUSPENDED: 'ACCOUNT_SUSPENDED',
    SESSION_ENDED: 'SESSION_ENDED',
    SESSION_LIVE: 'SESSION_LIVE',
};
__exportStar(require("./realtime"), exports);
//# sourceMappingURL=index.js.map