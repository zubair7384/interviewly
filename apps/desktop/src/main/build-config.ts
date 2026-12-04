// Where this build talks to, and which update channel it follows. Packaged builds read the values that
// electron-builder writes into package.json ("interviewly" field, from INTERVIEWLY_BUILD_* variables at
// build time) and ignore the environment, so nothing outside the signed app can redirect it.
// Development runs use environment variables with local defaults.
import { app } from 'electron';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Channel } from './update-check';

export interface BuildConfig { apiUrl: string; webUrl: string; channel: Channel }

export function loadBuildConfig(): BuildConfig {
  const dev: BuildConfig = {
    apiUrl: process.env.INTERVIEWLY_API_URL ?? 'http://127.0.0.1:3000',
    webUrl: process.env.INTERVIEWLY_WEB_URL ?? 'http://localhost:3001',
    channel: process.env.INTERVIEWLY_CHANNEL === 'STABLE' ? 'STABLE' : 'BETA',
  };
  if (!app.isPackaged) return dev;
  let baked: Partial<BuildConfig> = {};
  try { baked = JSON.parse(readFileSync(path.join(app.getAppPath(), 'package.json'), 'utf8')).interviewly ?? {}; } catch { /* fall through */ }
  return {
    apiUrl: baked.apiUrl ?? dev.apiUrl,
    webUrl: baked.webUrl ?? dev.webUrl,
    channel: baked.channel === 'STABLE' ? 'STABLE' : 'BETA',
  };
}
