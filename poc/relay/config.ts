// Reads poc/.env (if present) and the environment. Provider keys never leave the relay.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function loadDotEnv(path: string) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m || line.trim().startsWith('#')) continue;
    const value = m[2].replace(/^['"]|['"]$/g, '');
    if (process.env[m[1]] === undefined) process.env[m[1]] = value;
  }
}
loadDotEnv(join(root, '.env'));

const env = (k: string, d = '') => process.env[k] ?? d;
const num = (k: string, d: number) => (process.env[k] ? Number(process.env[k]) : d);

export const config = {
  host: env('RELAY_HOST', '127.0.0.1'),
  port: num('RELAY_PORT', 8787),
  stt: {
    provider: env('STT_PROVIDER', 'fake') as 'fake' | 'soniox' | 'deepgram' | 'gemini',
    geminiBaseUrl: env('LLM_BASE_URL', 'https://generativelanguage.googleapis.com/v1beta/openai'),
    geminiKey: env('LLM_API_KEY'),
    geminiModel: env('STT_GEMINI_MODEL', 'gemini-3.5-flash-lite'),
    sonioxKey: env('SONIOX_API_KEY'),
    sonioxModel: env('SONIOX_MODEL', 'stt-rt-v6'),
    deepgramKey: env('DEEPGRAM_API_KEY'),
    deepgramModel: env('DEEPGRAM_MODEL', 'nova-3'),
    fakeFinalDelayMs: num('FAKE_STT_FINAL_DELAY_MS', 200),
    fakeSilenceMs: num('FAKE_STT_SILENCE_MS', 500),
  },
  llm: {
    provider: env('LLM_PROVIDER', 'fake') as 'fake' | 'openai-compatible',
    baseUrl: env('LLM_BASE_URL', 'https://api.openai.com/v1'),
    apiKey: env('LLM_API_KEY'),
    model: env('LLM_MODEL', 'gpt-6-luna'),
    classifierModel: env('LLM_CLASSIFIER_MODEL', env('LLM_MODEL', 'gpt-6-luna')),
    fakeTtftMs: num('FAKE_LLM_TTFT_MS', 450),
    fakeTokenMs: num('FAKE_LLM_TOKEN_MS', 15),
  },
  limits: {
    answersPerHour: num('MAX_ANSWERS_PER_HOUR', 90),
    speculativeStableMs: num('SPECULATIVE_STABLE_MS', 250),
  },
  profilePath: env('PROFILE_PATH', join(root, 'fixtures', 'profile.json')),
};
