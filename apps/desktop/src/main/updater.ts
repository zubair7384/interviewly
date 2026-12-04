// Automatic updates (plan section 11): signed builds from object storage, staged rollout, forced minimum version.
// 1. Ask the API which release this install is offered (rollout bucket from a random install id) and whether
//    this version is still supported.
// 2. Point electron-updater at that release's folder; it downloads the installer, checks its sha512 against
//    latest.yml and, on Windows, checks the publisher's signature before installing.
// Unpackaged development builds only report the manifest decision; they never download.
import { app } from 'electron';
import { checkRelease, type Channel } from './update-check';

export { compareVersions } from './update-check';

export type UpdateState = {
  status: 'disabled' | 'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'error';
  version?: string;
  message?: string;
  /** This version is no longer supported; live sessions are refused until the update is installed. */
  required?: boolean;
};

export interface UpdaterOptions {
  apiUrl: string;
  channel: Channel;
  installId: string;
  onState: (s: UpdateState) => void;
}

const CHECK_EVERY_MS = 4 * 3600_000;

export function startUpdater(o: UpdaterOptions) {
  const platform = process.platform === 'darwin' ? 'MACOS' : 'WINDOWS';
  let required = false;
  let au: typeof import('electron-updater').autoUpdater | null = null;
  const emit = (s: UpdateState) => o.onState({ ...s, required });

  if (app.isPackaged) {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    au = (require('electron-updater') as typeof import('electron-updater')).autoUpdater;
    au.autoDownload = true;
    au.autoInstallOnAppQuit = true;
    au.allowDowngrade = false;
    au.on('checking-for-update', () => emit({ status: 'checking' }));
    au.on('update-available', (i) => emit({ status: 'available', version: i.version }));
    au.on('update-not-available', () => emit({ status: 'idle' }));
    au.on('download-progress', () => emit({ status: 'downloading' }));
    au.on('update-downloaded', (i) => emit({ status: 'ready', version: i.version, message: required ? 'This version is no longer supported. Restart to update.' : 'Restart to finish updating.' }));
    au.on('error', (e) => emit({ status: 'error', message: e.message }));
  }

  const run = async () => {
    try {
      const d = await checkRelease(o.apiUrl, { platform, arch: process.arch, channel: o.channel, version: app.getVersion(), installId: o.installId });
      required = d.required;
      if (!d.feedUrl) { emit(required ? { status: 'error', message: 'This version is no longer supported. Download the latest version from the website.' } : { status: app.isPackaged ? 'idle' : 'disabled' }); return; }
      if (!au) { emit({ status: 'disabled', version: d.version ?? undefined, message: `Version ${d.version} is available. Development builds do not update themselves.` }); return; }
      au.setFeedURL({ provider: 'generic', url: d.feedUrl, channel: 'latest' });
      await au.checkForUpdates();
    } catch (e) {
      emit({ status: 'error', message: (e as Error).message });
    }
  };
  void run();
  setInterval(() => void run(), CHECK_EVERY_MS).unref();
  return { checkNow: run, quitAndInstall: () => au?.quitAndInstall() };
}
