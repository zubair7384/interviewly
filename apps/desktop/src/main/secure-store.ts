// Secrets encrypted with the OS keychain (safeStorage) and kept in the app's user-data folder.
// Plain settings live in a separate JSON file; secrets are never written unencrypted.
import { app, safeStorage } from 'electron';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SecretStore } from './auth-client';

function writeAtomic(path: string, data: string | Buffer) {
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, data, { mode: 0o600 });
  renameSync(tmp, path);
}

export class KeychainStore implements SecretStore {
  private file = join(app.getPath('userData'), 'secrets.bin');
  private read(): Record<string, string> {
    if (!existsSync(this.file)) return {};
    try { return JSON.parse(safeStorage.decryptString(readFileSync(this.file))); } catch { return {}; }
  }
  private write(data: Record<string, string>) {
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Secure storage is not available on this system.');
    mkdirSync(app.getPath('userData'), { recursive: true });
    writeAtomic(this.file, safeStorage.encryptString(JSON.stringify(data)));
  }
  async get(key: string) { return this.read()[key] ?? null; }
  async set(key: string, value: string) { const d = this.read(); d[key] = value; this.write(d); }
  async delete(key: string) { const d = this.read(); delete d[key]; this.write(d); }
}

export class JsonStore<T extends object> {
  private file: string;
  constructor(name: string, private readonly defaults: T) { this.file = join(app.getPath('userData'), `${name}.json`); }
  read(): T {
    try { return { ...this.defaults, ...JSON.parse(readFileSync(this.file, 'utf8')) }; } catch { return { ...this.defaults }; }
  }
  write(value: T) { mkdirSync(app.getPath('userData'), { recursive: true }); writeAtomic(this.file, JSON.stringify(value, null, 2)); }
}
