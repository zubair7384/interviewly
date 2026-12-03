// Browser tests for every web flow, against the real API (test database, fake speech and model) and the
// production build of the web app. Uses the installed Google Chrome, so no browser download is needed.
// Build first: npm run build -w @interviewly/api && npm run build -w @interviewly/web
import { defineConfig } from '@playwright/test';
import { join } from 'node:path';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';

const API_PORT = 3100, WEB_PORT = 3101;
const mailDir = process.env.E2E_MAIL_DIR ?? mkdtempSync(join(tmpdir(), 'interviewly-mail-'));
process.env.E2E_MAIL_DIR = mailDir;
process.env.E2E_API = `http://127.0.0.1:${API_PORT}`;

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: `http://127.0.0.1:${WEB_PORT}`, channel: process.env.PW_CHANNEL ?? 'chrome', headless: true, trace: 'retain-on-failure' },
  webServer: [
    {
      command: 'node ../api/dist/main.js',
      url: `http://127.0.0.1:${API_PORT}/health`,
      reuseExistingServer: false,
      env: {
        NODE_ENV: 'development', PORT: String(API_PORT), HOST: '127.0.0.1',
        DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgresql://interviewly:interviewly@127.0.0.1:5432/interviewly_test',
        JWT_SECRET: 'web-e2e-secret-that-is-long-enough-1234567890', DATA_KEY: Buffer.alloc(32, 5).toString('base64'),
        WEB_URL: `http://127.0.0.1:${WEB_PORT}`, CORS_ORIGINS: `http://127.0.0.1:${WEB_PORT}`,
        SPEECH_PROVIDERS: 'fake', AI_FAKE: '1', ANTHROPIC_API_KEY: '', OPENAI_API_KEY: '', GEMINI_API_KEY: '', REDIS_URL: '',
        DEV_MAIL_DIR: mailDir, THROTTLE_DISABLED: '1', PAYMENT_PROVIDER: 'simulated', PUBLIC_API_URL: `http://127.0.0.1:${API_PORT}`,
      },
    },
    {
      command: `npx next start -p ${WEB_PORT} -H 127.0.0.1`,
      url: `http://127.0.0.1:${WEB_PORT}/`,
      reuseExistingServer: false,
      env: { API_URL: `http://127.0.0.1:${API_PORT}`, NEXT_TELEMETRY_DISABLED: '1' },
    },
  ],
});
