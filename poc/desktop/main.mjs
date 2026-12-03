// PoC desktop app (milestone 4): overlay window, system-audio and microphone capture, screen-share
// protection with a self-test, global shortcuts. Security baseline: context isolation, sandbox,
// no Node in the renderer, navigation blocked, IPC sender checked.
import { app, BrowserWindow, desktopCapturer, globalShortcut, ipcMain, screen, session } from 'electron';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import os from 'node:os';

const here = path.dirname(fileURLToPath(import.meta.url));
const rendererDir = path.join(here, 'renderer');
const rendererUrlPrefix = pathToFileURL(rendererDir).href;
const smoke = process.argv.includes('--smoke');
const RELAY_URL = process.env.RELAY_URL || 'ws://127.0.0.1:8787/v1/realtime';
const HIDE_FROM_SHARE = process.env.HIDE_FROM_SHARE !== '0';

/** @type {BrowserWindow | null} */
let win = null;

function windowsBuild() {
  if (process.platform !== 'win32') return null;
  const parts = os.release().split('.');
  return Number(parts[2] || 0);
}

function privacyStatus() {
  const isProtected = Boolean(win && win.isContentProtected());
  if (process.platform === 'win32') {
    const build = windowsBuild();
    const supported = build !== null && build >= 19041; // Windows 10 version 2004
    return { platform: 'win32', protected: isProtected, method: 'WDA_EXCLUDEFROMCAPTURE', reliable: isProtected && supported,
      note: supported ? 'Windows removes this window from screen capture.' : 'This Windows version shows a black box instead of hiding the window.' };
  }
  if (process.platform === 'darwin') {
    return { platform: 'darwin', protected: isProtected, method: 'NSWINDOW_SHARING_NONE', reliable: false,
      note: 'Apps that capture with ScreenCaptureKit can still see this window. Run the self-test.' };
  }
  return { platform: process.platform, protected: false, method: 'NONE', reliable: false, note: 'Not supported on this system.' };
}

// Captures the screen the way a screen-share would, and checks whether the overlay's panel colour
// fills the overlay's area. On Windows this follows the same capture exclusion as meeting apps;
// on macOS it reflects Electron's own capture path, which is one of several.
async function selfTest() {
  if (!win) return { ran: false, reason: 'no window' };
  const display = screen.getDisplayMatching(win.getBounds());
  const { width, height } = display.size;
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width, height } });
  const src = sources.find((s) => s.display_id === String(display.id)) ?? sources[0];
  if (!src || src.thumbnail.isEmpty()) return { ran: false, reason: 'Screen capture permission is missing or the capture was empty.' };
  const b = win.getBounds();
  const rect = { x: Math.max(0, b.x - display.bounds.x + 20), y: Math.max(0, b.y - display.bounds.y + 60), width: Math.max(1, b.width - 40), height: Math.max(1, b.height - 120) };
  const img = src.thumbnail.crop(rect);
  const bmp = img.toBitmap(); // BGRA
  let match = 0, total = 0;
  for (let i = 0; i < bmp.length; i += 4 * 7) {
    const bl = bmp[i], g = bmp[i + 1], r = bmp[i + 2];
    total++;
    if (Math.abs(r - 21) < 24 && Math.abs(g - 28) < 24 && Math.abs(bl - 63) < 30) match++;
  }
  const share = total ? match / total : 0;
  return { ran: true, visibleInCapture: share > 0.35, overlayColourShare: Number(share.toFixed(2)), platform: process.platform };
}

function trusted(event) {
  const url = event.senderFrame?.url ?? '';
  return url.startsWith(rendererUrlPrefix);
}

function createWindow() {
  win = new BrowserWindow({
    width: 420, height: 600, minWidth: 340, minHeight: 360,
    show: false, frame: false, alwaysOnTop: true, backgroundColor: '#151C3F', title: 'Interviewly',
    webPreferences: { preload: path.join(here, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, backgroundThrottling: false },
  });
  // Protection must be on before the window is first composed, or the first frames can be captured.
  if (HIDE_FROM_SHARE) win.setContentProtection(true);
  win.setAlwaysOnTop(true, 'screen-saver');
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.loadFile(path.join(rendererDir, 'index.html'));
  win.once('ready-to-show', () => { if (!smoke) win?.showInactive(); });
  win.on('closed', () => { win = null; });
}

app.whenReady().then(() => {
  const ses = session.defaultSession;
  ses.setPermissionRequestHandler((wc, permission, cb, details) => {
    const fromApp = (details?.requestingUrl ?? wc.getURL()).startsWith(rendererUrlPrefix);
    cb(fromApp && ['media', 'display-capture'].includes(permission));
  });
  // System audio: share the screen's loopback audio with the renderer. Video is discarded there.
  ses.setDisplayMediaRequestHandler((request, callback) => {
    desktopCapturer.getSources({ types: ['screen'] }).then((sources) => callback({ video: sources[0], audio: 'loopback' })).catch(() => callback({}));
  });

  ipcMain.handle('app:config', (e) => (trusted(e) ? { relayUrl: RELAY_URL, version: app.getVersion(), platform: process.platform, hideFromShare: HIDE_FROM_SHARE } : null));
  ipcMain.handle('privacy:status', (e) => (trusted(e) ? privacyStatus() : null));
  ipcMain.handle('privacy:selfTest', (e) => (trusted(e) ? selfTest() : null));

  createWindow();

  const mod = process.platform === 'darwin' ? 'Command' : 'Control';
  globalShortcut.register(`${mod}+Return`, () => win?.webContents.send('hotkey', 'ask'));
  globalShortcut.register(`${mod}+Shift+H`, () => { if (!win) return; if (win.isVisible()) win.hide(); else win.showInactive(); });

  if (smoke) {
    const timer = setTimeout(() => { console.log(JSON.stringify({ smoke: 'fail', reason: 'renderer did not report ready in 15 s' })); app.exit(1); }, 15000);
    ipcMain.once('renderer:ready', (e, info) => {
      clearTimeout(timer);
      const status = privacyStatus();
      const ok = trusted(e) && info?.protocolLoaded === true && status.protected === HIDE_FROM_SHARE;
      console.log(JSON.stringify({ smoke: ok ? 'pass' : 'fail', electron: process.versions.electron, renderer: info, privacy: status }));
      app.exit(ok ? 0 : 1);
    });
  }
});

app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => app.quit());
