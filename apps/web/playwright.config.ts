// Browser tests for every web flow, against the real API (test database, fake speech and model) and the
// production build of the web app. Uses the installed Google Chrome, so no browser download is needed.
// Build first: npm run build -w @interviewly/api && npm run build -w @interviewly/web
import { defineConfig } from '@playwright/test';
import { join } from 'node:path';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

const API_PORT = 3100, WEB_PORT = 3101;
const serverLogs = process.env.PW_SERVER_LOGS === '1' ? 'pipe' as const : 'ignore' as const;

// Fake microphone input for mock interviews: 1.5 s tone bursts with 1 s pauses, 48 kHz mono WAV.
const wavPath = join(__dirname, 'e2e', 'fixtures', 'speech.wav');
{
  const rate = 48_000, seconds = 30, n = rate * seconds, data = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) { const t = i / rate; const on = t % 2.5 < 1.5; data.writeInt16LE(on ? Math.round(Math.sin(2 * Math.PI * 220 * t) * 0.4 * 32767) : 0, i * 2); }
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40);
  mkdirSync(join(__dirname, 'e2e', 'fixtures'), { recursive: true });
  writeFileSync(wavPath, Buffer.concat([h, data]));
}
const mailDir = process.env.E2E_MAIL_DIR ?? mkdtempSync(join(tmpdir(), 'interviewly-mail-'));
process.env.E2E_MAIL_DIR = mailDir;
process.env.E2E_API = `http://127.0.0.1:${API_PORT}`;

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  globalTimeout: 15 * 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${WEB_PORT}`, headless: true, trace: 'retain-on-failure',
    // Installed Chrome by default; PW_EXECUTABLE_PATH points at another Chromium build instead.
    ...(process.env.PW_EXECUTABLE_PATH ? { launchOptions: { executablePath: process.env.PW_EXECUTABLE_PATH } } : { channel: process.env.PW_CHANNEL ?? 'chrome' }),
  },
  projects: [
    { name: 'flows', testIgnore: /media\.spec\.ts/ },
    // Microphone test with Chrome's fake capture device playing speech.wav. Opt in with E2E_MEDIA=1: on the
    // development Mac, headless Chrome with fake media devices sometimes hangs at launch.
    ...(process.env.E2E_MEDIA === '1' ? [{
      name: 'media', testMatch: /media\.spec\.ts/,
      use: { permissions: ['microphone'], launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${wavPath}`] } },
    }] : []),
  ],
  webServer: [
    {
      command: 'node ../api/dist/main.js',
      // Server output is not piped by default: on the development Mac a full pipe froze the servers
      // mid-run (tests that take a second each stalled for minutes). PW_SERVER_LOGS=1 shows it.
      stdout: serverLogs, stderr: serverLogs,
      url: `http://127.0.0.1:${API_PORT}/health`,
      reuseExistingServer: process.env.PW_REUSE === "1",
      env: {
        NODE_ENV: 'development', PORT: String(API_PORT), HOST: '127.0.0.1',
        DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgresql://interviewly:interviewly@127.0.0.1:5432/interviewly_test',
        JWT_SECRET: 'web-e2e-secret-that-is-long-enough-1234567890', DATA_KEY: Buffer.alloc(32, 5).toString('base64'),
        WEB_URL: `http://127.0.0.1:${WEB_PORT}`, CORS_ORIGINS: `http://127.0.0.1:${WEB_PORT}`,
        SPEECH_PROVIDERS: 'fake', AI_FAKE: '1', ANTHROPIC_API_KEY: '', OPENAI_API_KEY: '', GEMINI_API_KEY: '', REDIS_URL: '',
        DEV_MAIL_DIR: mailDir, THROTTLE_DISABLED: '1', BILLING_SCHEDULER: '0', PAYMENT_PROVIDER: 'simulated', PUBLIC_API_URL: `http://127.0.0.1:${API_PORT}`,
      },
    },
    {
      command: `npx next start -p ${WEB_PORT} -H 127.0.0.1`,
      stdout: serverLogs, stderr: serverLogs,
      url: `http://127.0.0.1:${WEB_PORT}/`,
      reuseExistingServer: process.env.PW_REUSE === "1",
      env: { API_URL: `http://127.0.0.1:${API_PORT}`, NEXT_TELEMETRY_DISABLED: '1' },
    },
  ],
});
