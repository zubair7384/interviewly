import { z } from 'zod';

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(3000),
  HOST: z.string().default('127.0.0.1'),
  DATABASE_URL: z.string().url(),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters.'),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
  DATA_KEY: z.string().refine((s) => Buffer.from(s, 'base64').length === 32, 'DATA_KEY must be 32 bytes, base64-encoded.'),
  WEB_URL: z.string().url().default('http://localhost:3001'),
  CORS_ORIGINS: z.string().default('http://localhost:3001'),
  DEVICE_LIMIT: z.coerce.number().int().positive().default(2),
  DESKTOP_REDIRECT: z.string().default('interviewly://auth'),
  /** Proxies whose X-Forwarded-For is believed (the web server and load balancer). Comma-separated IPs or CIDRs, or "loopback". */
  TRUST_PROXY: z.string().default('loopback,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16'),
  /** "1" turns rate limits off. Development only (browser tests send everything from one address); refused in production. */
  THROTTLE_DISABLED: z.enum(['0', '1']).default('0'),
  /** Payments (milestone 11). "simulated" is a test gateway inside the API; Safepay once the merchant account is approved. */
  PAYMENT_PROVIDER: z.enum(['simulated', 'safepay']).default('simulated'),
  SIMULATED_GATEWAY_SECRET: z.string().default('development-only-simulated-gateway-secret'),
  /** Public base URL of this API, for links the browser opens (the simulated checkout page). */
  PUBLIC_API_URL: z.string().url().optional(),
  /** Redis for shared state across API instances (tickets now; rate limits and jobs later). Empty = in memory, one instance only. */
  REDIS_URL: z.string().default(''),
  /** Public WebSocket base for desktop clients, for example wss://api.example.com. Defaults to this server. */
  PUBLIC_WS_URL: z.string().optional(),
  /** Speech providers in failover order. "fake" is offline and only for development and tests. */
  SPEECH_PROVIDERS: z.string().default('soniox,deepgram'),
  SONIOX_API_KEY: z.string().default(''),
  SONIOX_MODEL: z.string().default('stt-rt-v6'),
  DEEPGRAM_API_KEY: z.string().default(''),
  DEEPGRAM_MODEL: z.string().default('nova-3'),
  /** Lines the fake provider "hears", separated by |. */
  FAKE_SPEECH_SCRIPT: z.string().optional(),
  /** Switch provider when audio with speech gets no transcript for this long. */
  SPEECH_STALL_MS: z.coerce.number().int().positive().default(1500),
  /** How far audio may run ahead of wall-clock time on one connection before it is refused. */
  REALTIME_AUDIO_AHEAD_MS: z.coerce.number().int().positive().default(5000),
  /** Language model providers (milestone 8). A route in ai_routes is skipped while its provider has no key. */
  ANTHROPIC_API_KEY: z.string().default(''),
  OPENAI_API_KEY: z.string().default(''),
  OPENAI_BASE_URL: z.string().url().default('https://api.openai.com/v1'),
  GEMINI_API_KEY: z.string().default(''),
  GEMINI_BASE_URL: z.string().url().default('https://generativelanguage.googleapis.com/v1beta/openai'),
  /** "1" adds the offline fake model as a last-resort route. Development and tests only. */
  AI_FAKE: z.enum(['0', '1']).default('0'),
});

export type AppConfig = z.infer<typeof EnvSchema> & { corsOrigins: string[]; dataKey: Buffer; speechProviders: string[] };

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = EnvSchema.safeParse(env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid configuration: ${issues}`);
  }
  const c = parsed.data;
  return { ...c, corsOrigins: c.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean), dataKey: Buffer.from(c.DATA_KEY, 'base64'), speechProviders: c.SPEECH_PROVIDERS.split(',').map((s) => s.trim()).filter(Boolean) };
}

export const APP_CONFIG = Symbol('APP_CONFIG');
