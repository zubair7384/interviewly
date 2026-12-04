// Shared request/response schemas. Mirrors docs/milestone-2/openapi.yaml; change both together.
import { z } from 'zod';

export const Email = z.email().max(254).transform((s) => s.trim().toLowerCase());
export const Password = z.string().min(10, 'Use at least 10 characters.').max(128);

export const RegisterRequest = z.object({
  email: Email,
  password: Password,
  name: z.string().trim().min(1).max(100).optional(),
  acceptTermsVersion: z.string().min(1).max(32),
  /** Needed while sign-ups are closed (invite-only beta). */
  inviteCode: z.string().trim().max(40).optional(),
});
export type RegisterRequest = z.infer<typeof RegisterRequest>;

export const LoginRequest = z.object({
  email: Email,
  password: z.string().min(1).max(128),
  mfaCode: z.string().regex(/^\d{6}$/).optional(),
});
export type LoginRequest = z.infer<typeof LoginRequest>;

export const RefreshRequest = z.object({ refreshToken: z.string().min(20).max(512) });
export const TokenOnlyRequest = z.object({ token: z.string().min(20).max(512) });
export const ForgotPasswordRequest = z.object({ email: Email });
export const ResetPasswordRequest = z.object({ token: z.string().min(20).max(512), password: Password });

export const DeviceInput = z.object({
  fingerprint: z.string().min(16).max(256),
  platform: z.enum(['WINDOWS', 'MACOS']),
  osVersion: z.string().max(64).optional(),
  appVersion: z.string().max(32).optional(),
  label: z.string().max(80).optional(),
});
export type DeviceInput = z.infer<typeof DeviceInput>;

export const DesktopAuthorizeRequest = z.object({
  codeChallenge: z.string().regex(/^[A-Za-z0-9_-]{43,128}$/, 'Expected a base64url SHA-256 challenge.'),
  codeChallengeMethod: z.literal('S256'),
  state: z.string().min(8).max(128),
  device: DeviceInput,
});
export type DesktopAuthorizeRequest = z.infer<typeof DesktopAuthorizeRequest>;

export const DesktopTokenRequest = z.object({
  code: z.string().min(20).max(256),
  codeVerifier: z.string().regex(/^[A-Za-z0-9._~-]{43,128}$/, 'Expected an RFC 7636 code verifier.'),
});

export const TokenPair = z.object({ accessToken: z.string(), refreshToken: z.string(), expiresIn: z.number().int() });
export type TokenPair = z.infer<typeof TokenPair>;

export const UpdateMeRequest = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  locale: z.string().max(10).optional(),
  country: z.string().length(2).toUpperCase().optional(),
}).strict();

export const SettingsSchema = z.object({
  answerStyle: z.enum(['concise', 'detailed', 'star']).optional(),
  answerLanguage: z.string().max(10).optional(),
  customInstructions: z.string().max(2000).optional(),
  hideFromScreenShare: z.boolean().optional(),
  retentionDays: z.union([z.literal(0), z.literal(7), z.literal(30), z.literal(90)]).optional(),
  overlay: z.object({
    opacity: z.number().min(0.4).max(1).optional(),
    fontSize: z.number().int().min(14).max(22).optional(),
    theme: z.enum(['dark', 'light']).optional(),
  }).strict().optional(),
}).strict();
export type Settings = z.infer<typeof SettingsSchema>;

/** Stable error codes returned in RFC 9457 problem responses. */
export const ErrorCode = {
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
  NO_HOURS: 'NO_HOURS',
  MFA_REQUIRED: 'MFA_REQUIRED',
  MFA_INVALID: 'MFA_INVALID',
} as const;
export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];
export * from './realtime';
