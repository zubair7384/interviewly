// Automatic updates (plan section 11): signed builds from object storage, staged rollout, forced minimum version.
// Packaging and signing come in milestone 17; until the app is packaged, updates are reported as unavailable.
import { app } from 'electron';

export type UpdateState = { status: 'disabled' | 'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'error'; version?: string; message?: string };

export function compareVersions(a: string, b: string) {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) { const d = (pa[i] ?? 0) - (pb[i] ?? 0); if (d) return Math.sign(d); }
  return 0;
}

export function startUpdater(onState: (s: UpdateState) => void, feedUrl?: string) {
  if (!app.isPackaged || !feedUrl) { onState({ status: 'disabled', message: 'Updates start working in packaged, signed builds.' }); return; }
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { autoUpdater } = require('electron-updater') as typeof import('electron-updater');
  autoUpdater.setFeedURL({ provider: 'generic', url: feedUrl });
  autoUpdater.autoDownload = true;
  autoUpdater.on('checking-for-update', () => onState({ status: 'checking' }));
  autoUpdater.on('update-available', (i) => onState({ status: 'available', version: i.version }));
  autoUpdater.on('update-not-available', () => onState({ status: 'idle' }));
  autoUpdater.on('download-progress', () => onState({ status: 'downloading' }));
  autoUpdater.on('update-downloaded', (i) => onState({ status: 'ready', version: i.version, message: 'Restart to finish updating.' }));
  autoUpdater.on('error', (e) => onState({ status: 'error', message: e.message }));
  void autoUpdater.checkForUpdates();
  setInterval(() => void autoUpdater.checkForUpdates(), 4 * 3600_000).unref();
}
