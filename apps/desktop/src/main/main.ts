// Interviewly desktop: app lifecycle, windows, deep-link sign-in, IPC, shortcuts, privacy, updates.
// Security baseline: context isolation, sandboxed renderers, no Node in renderers, navigation and new
// windows blocked, strict CSP in the HTML, IPC sender checked against our own pages. Pages are served from
// the app:// scheme (not file://) so the GrantFileProtocolExtraPrivileges fuse can be turned off.
import { app, BrowserWindow, desktopCapturer, ipcMain, net, protocol, session, shell, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron';
import { createHash, randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { AuthClient, AuthError } from './auth-client';
import { JsonStore, KeychainStore } from './secure-store';
import { privacyStatus, selfTest } from './privacy';
import { applyHotkeys, DEFAULT_HOTKEYS } from './hotkeys';
import { startUpdater, type UpdateState } from './updater';
import { loadBuildConfig } from './build-config';
import { RealtimeClient } from './realtime-client';
import { SessionController } from './session';
import { Telemetry } from './telemetry';
import { IPC, type AuthState, type Hotkeys, type LocalSettings, type SessionStartRequest } from '../shared/ipc';

const SMOKE = process.argv.includes('--smoke');
// The smoke run captures from Chromium's fake microphone so it needs no hardware or permission prompt.
if (SMOKE) { app.commandLine.appendSwitch('use-fake-device-for-media-stream'); app.commandLine.appendSwitch('use-fake-ui-for-media-stream'); }
const CONFIG = loadBuildConfig();
const API_URL = CONFIG.apiUrl;
const WEB_URL = CONFIG.webUrl;
const rendererDir = path.join(__dirname, '..', 'renderer');
const rendererPrefix = 'app://bundle/';
const pageUrl = (name: string) => `${rendererPrefix}${name}`;
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

/** Serves files from the renderer folder only; anything outside it is refused. */
function serveRenderer() {
  protocol.handle('app', (req) => {
    const u = new URL(req.url);
    const file = path.normalize(path.join(rendererDir, decodeURIComponent(u.pathname)));
    if (u.host !== 'bundle' || !file.startsWith(rendererDir + path.sep)) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(file).href);
  });
}

let mainWin: BrowserWindow | null = null;
let overlayWin: BrowserWindow | null = null;
let auth: AuthClient;
let settingsStore: JsonStore<LocalSettings>;
let hotkeyStore: JsonStore<Hotkeys>;
let authState: AuthState = { signedIn: false };
let updateState: UpdateState = { status: 'idle' };
let updater: ReturnType<typeof startUpdater> | null = null;
let liveSession: SessionController;
let telemetry: Telemetry | null = null;

// Reliability reporting (milestone 14): uncaught errors are recorded and the app keeps running where it can.
process.on('uncaughtException', (e) => { console.error(e); telemetry?.track('app.error', { kind: 'uncaughtException', message: e.message, where: 'main' }); });
process.on('unhandledRejection', (e) => { telemetry?.track('app.error', { kind: 'unhandledRejection', message: e instanceof Error ? e.message : String(e), where: 'main' }); });
app.on('render-process-gone', (_e, wc, d) => telemetry?.track('renderer.crash', { reason: d.reason, exitCode: d.exitCode, window: wc === overlayWin?.webContents ? 'overlay' : wc === mainWin?.webContents ? 'main' : 'capture' }));
app.on('child-process-gone', (_e, d) => { if (d.reason !== 'clean-exit') telemetry?.track('child.crash', { type: d.type, reason: d.reason, exitCode: d.exitCode }); });

// ---------------------------------------------------------------- single instance and deep links
if (!SMOKE && !app.requestSingleInstanceLock()) app.quit();
if (process.defaultApp && process.argv.length >= 2) app.setAsDefaultProtocolClient('interviewly', process.execPath, [path.resolve(process.argv[1])]);
else app.setAsDefaultProtocolClient('interviewly');

function handleDeepLink(url: string | undefined) {
  if (!url?.startsWith('interviewly://')) return;
  setAuth({ ...authState, pending: true, error: undefined });
  auth.handleRedirect(url)
    .then((me) => setAuth({ signedIn: true, email: me.email, name: me.name }))
    .catch((e: unknown) => setAuth({ signedIn: false, error: e instanceof AuthError ? e.message : 'Sign-in failed. Try again.' }));
  mainWin?.show();
  mainWin?.focus();
}
app.on('open-url', (e, url) => { e.preventDefault(); handleDeepLink(url); });           // macOS
app.on('second-instance', (_e, argv) => handleDeepLink(argv.find((a) => a.startsWith('interviewly://')))); // Windows, Linux

function setAuth(s: AuthState) {
  authState = s;
  for (const w of [mainWin, overlayWin]) w?.webContents.send(IPC.authChanged, s);
}

// ---------------------------------------------------------------- windows
const webPreferences = { preload: path.join(__dirname, '..', 'preload', 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, backgroundThrottling: false };

function harden(win: BrowserWindow) {
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
}

function createMainWindow() {
  mainWin = new BrowserWindow({ width: 980, height: 700, minWidth: 760, minHeight: 560, show: false, title: 'Interviewly', backgroundColor: '#F5F6FA', webPreferences });
  harden(mainWin);
  void mainWin.loadURL(pageUrl('app.html'));
  mainWin.once('ready-to-show', () => { if (!SMOKE) mainWin?.show(); });
  mainWin.on('closed', () => { mainWin = null; });
}

function createOverlay() {
  if (overlayWin) { overlayWin.showInactive(); return overlayWin; }
  const s = settingsStore.read();
  overlayWin = new BrowserWindow({
    width: 420, height: 560, minWidth: 320, minHeight: 200, show: false, frame: false, alwaysOnTop: true,
    resizable: true, skipTaskbar: false, backgroundColor: '#151C3F', title: 'Interviewly assistant', webPreferences,
  });
  // Protection must be on before the window is first composed, or the first frames can be captured.
  if (s.hideFromScreenShare) overlayWin.setContentProtection(true);
  overlayWin.setAlwaysOnTop(true, 'screen-saver');
  overlayWin.setOpacity(s.overlayOpacity);
  harden(overlayWin);
  void overlayWin.loadURL(pageUrl('overlay.html'));
  overlayWin.once('ready-to-show', () => { if (!SMOKE) overlayWin?.showInactive(); });
  overlayWin.on('closed', () => { overlayWin = null; });
  return overlayWin;
}

// ---------------------------------------------------------------- IPC
function trusted(e: IpcMainInvokeEvent | IpcMainEvent) { return (e.senderFrame?.url ?? '').startsWith(rendererPrefix); }
function handle(channel: string, fn: (e: IpcMainInvokeEvent, ...args: any[]) => unknown) {
  ipcMain.handle(channel, (e, ...args) => { if (!trusted(e)) throw new Error('Untrusted sender'); return fn(e, ...args); });
}

function registerIpc() {
  handle(IPC.appInfo, () => ({ version: app.getVersion(), platform: process.platform, apiUrl: API_URL, channel: CONFIG.channel }));
  handle(IPC.authState, () => authState);
  handle(IPC.authSignIn, async () => { setAuth({ signedIn: false, pending: true }); await auth.start(); return true; });
  handle(IPC.authSignOut, async () => { await auth.signOut(); setAuth({ signedIn: false }); return true; });
  handle(IPC.privacyStatus, () => privacyStatus(overlayWin));
  handle(IPC.privacySelfTest, async () => (overlayWin ? selfTest(overlayWin) : { ran: false, reason: 'Open the assistant first.' }));
  handle(IPC.privacySet, (_e, on: boolean) => {
    const s = { ...settingsStore.read(), hideFromScreenShare: Boolean(on) };
    settingsStore.write(s);
    overlayWin?.setContentProtection(s.hideFromScreenShare);
    return privacyStatus(overlayWin);
  });
  handle(IPC.settingsGet, () => settingsStore.read());
  handle(IPC.settingsSet, (_e, patch: Partial<LocalSettings>) => {
    const cur = settingsStore.read();
    const next: LocalSettings = {
      hideFromScreenShare: typeof patch.hideFromScreenShare === 'boolean' ? patch.hideFromScreenShare : cur.hideFromScreenShare,
      overlayOpacity: Math.min(1, Math.max(0.4, Number(patch.overlayOpacity ?? cur.overlayOpacity))),
      overlayFontSize: Math.min(22, Math.max(14, Math.round(Number(patch.overlayFontSize ?? cur.overlayFontSize)))),
    };
    settingsStore.write(next);
    overlayWin?.setOpacity(next.overlayOpacity);
    overlayWin?.setContentProtection(next.hideFromScreenShare);
    overlayWin?.webContents.send(IPC.settingsGet, next);
    return next;
  });
  handle(IPC.hotkeysGet, () => ({ keys: hotkeyStore.read(), results: [] }));
  handle(IPC.hotkeysSet, (_e, keys: Hotkeys) => {
    const results = applyHotkeys(keys, onHotkey);
    if (results.every((r) => r.ok)) hotkeyStore.write(keys);
    else applyHotkeys(hotkeyStore.read(), onHotkey); // keep the last working set
    return { keys: results.every((r) => r.ok) ? keys : hotkeyStore.read(), results };
  });
  handle(IPC.overlayOpen, () => { createOverlay(); return true; });
  handle(IPC.overlayClose, () => { overlayWin?.close(); return true; });
  handle(IPC.updateState, () => updateState);
  handle(IPC.updateInstall, () => { if (updateState.status === 'ready') updater?.quitAndInstall(); return true; });
  handle(IPC.feedbackSend, async (_e, f: unknown) => sendFeedback(f));
  handle(IPC.sessionStart, async (_e, req: SessionStartRequest) => {
    if (updateState.required) return { ...liveSession.state, state: 'ended', error: 'This version is no longer supported. Install the update to start a session.' };
    return liveSession.start(req);
  });
  handle(IPC.sessionStop, async () => liveSession.stop());
  handle(IPC.sessionPause, () => { liveSession.togglePause(); return liveSession.state; });
  handle(IPC.sessionAsk, (_e, text?: string) => { liveSession.ask(typeof text === 'string' ? text.slice(0, 2000) : undefined); return true; });
  handle(IPC.sessionRestyle, (_e, style: string) => { if (style === 'shorter' || style === 'longer' || style === 'star') liveSession.restyle(style); return true; });
  handle(IPC.sessionCancelAnswer, () => { liveSession.cancelAnswer(); return true; });
  handle(IPC.sessionState, () => liveSession.state);
}

const FEEDBACK_CATEGORIES = ['ANSWERS', 'AUDIO', 'OVERLAY', 'BILLING', 'SIGN_IN', 'CRASH', 'OTHER'];
/** Beta feedback (milestone 17): checked here, then sent to the API with the signed-in user's token. */
async function sendFeedback(raw: unknown): Promise<{ ok: boolean; error?: string }> {
  const f = (raw ?? {}) as Record<string, unknown>;
  const rating = Number.isInteger(f.rating) && (f.rating as number) >= 1 && (f.rating as number) <= 5 ? (f.rating as number) : undefined;
  const category = FEEDBACK_CATEGORIES.includes(String(f.category)) ? String(f.category) : 'OTHER';
  const message = typeof f.message === 'string' ? f.message.trim().slice(0, 2000) : '';
  const sessionId = typeof f.sessionId === 'string' && /^[0-9a-f-]{36}$/.test(f.sessionId) ? f.sessionId : (liveSession?.state.sessionId ?? undefined);
  if (!rating && !message) return { ok: false, error: 'Choose a rating or write a message.' };
  const token = await auth.accessToken().catch(() => null);
  if (!token) return { ok: false, error: 'Sign in to send feedback.' };
  try {
    const r = await fetch(`${API_URL}/v1/feedback`, {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ category, source: 'DESKTOP', appVersion: app.getVersion(), platform: process.platform === 'darwin' ? 'MACOS' : 'WINDOWS', ...(rating ? { rating } : {}), ...(message ? { message } : {}), ...(sessionId ? { sessionId } : {}) }),
    });
    return r.ok ? { ok: true } : { ok: false, error: r.status === 429 ? 'You have sent a lot of feedback this hour. Try again later.' : 'Could not send feedback. Try again.' };
  } catch { return { ok: false, error: 'You are offline. Try again when connected.' }; }
}

function onHotkey(action: string) {
  if (action === 'toggle') { if (!overlayWin) return; if (overlayWin.isVisible()) overlayWin.hide(); else overlayWin.showInactive(); return; }
  if (action === 'pause') { liveSession?.togglePause(); return; }
  if (action === 'ask' && liveSession?.state.state === 'live') { liveSession.ask(); return; }
  if (action === 'shorter' && liveSession?.state.state === 'live') { liveSession.restyle('shorter'); return; }
  overlayWin?.webContents.send(IPC.hotkey, action);
}

function deviceFingerprint() {
  // Stable per user account on this machine; hashed again by the server.
  return createHash('sha256').update(`${os.hostname()}|${os.userInfo().username}|${os.platform()}|${os.arch()}`).digest('hex');
}

// ---------------------------------------------------------------- start
app.whenReady().then(async () => {
  settingsStore = new JsonStore<LocalSettings>('settings', { hideFromScreenShare: true, overlayOpacity: 0.96, overlayFontSize: 16 });
  hotkeyStore = new JsonStore<Hotkeys>('hotkeys', DEFAULT_HOTKEYS);
  auth = new AuthClient({
    apiUrl: API_URL, webUrl: WEB_URL, store: new KeychainStore(),
    openExternal: (url) => shell.openExternal(url),
    device: { fingerprint: deviceFingerprint(), platform: process.platform === 'darwin' ? 'MACOS' : 'WINDOWS', osVersion: os.release(), appVersion: app.getVersion(), label: os.hostname().slice(0, 60) },
  });

  liveSession = new SessionController({
    client: new RealtimeClient({ apiUrl: API_URL, getToken: () => auth.accessToken(), clientVersion: app.getVersion(), platform: process.platform === 'darwin' ? 'MACOS' : 'WINDOWS' }),
    pageUrl, webPreferences, isTrusted: trusted, overlay: () => overlayWin,
    privacy: () => privacyStatus(overlayWin), log: (m) => console.log(m),
    telemetry: () => telemetry,
  });

  telemetry = new Telemetry({ apiUrl: API_URL, getToken: () => auth.accessToken(), base: { appVersion: app.getVersion(), platform: process.platform, arch: process.arch } });
  telemetry.start();
  telemetry.track('app.start', { packaged: app.isPackaged });

  serveRenderer();
  const ses = session.defaultSession;
  ses.setPermissionRequestHandler((wc, permission, cb, details) => cb((details?.requestingUrl ?? wc.getURL()).startsWith(rendererPrefix) && ['media', 'display-capture'].includes(permission)));
  ses.setDisplayMediaRequestHandler((_req, cb) => { desktopCapturer.getSources({ types: ['screen'] }).then((s) => cb({ video: s[0], audio: 'loopback' })).catch(() => cb({})); });

  registerIpc();
  applyHotkeys(hotkeyStore.read(), onHotkey);
  createMainWindow();
  // A random id per install puts it in a stable staged-rollout bucket; it identifies nothing else.
  const installStore = new JsonStore<{ id: string }>('install', { id: '' });
  if (!installStore.read().id) installStore.write({ id: randomUUID() });
  if (!SMOKE) updater = startUpdater({ apiUrl: API_URL, channel: CONFIG.channel, installId: installStore.read().id, onState: (s) => { updateState = s; mainWin?.webContents.send(IPC.updateState, s); } });

  // Restore a session from the keychain without blocking start-up.
  auth.me().then((me) => setAuth({ signedIn: true, email: me.email, name: me.name })).catch(() => setAuth({ signedIn: false }));
  handleDeepLink(process.argv.find((a) => a.startsWith('interviewly://')));

  if (SMOKE) await smoke();
});

async function smoke() {
  const fail = (reason: string) => { console.log(JSON.stringify({ smoke: 'fail', reason })); app.exit(1); };
  const timer = setTimeout(() => fail('timeout'), 20_000);
  try {
    await new Promise<void>((r) => mainWin!.webContents.once('did-finish-load', () => r()));
    const ov = createOverlay();
    await new Promise<void>((r) => ov.webContents.once('did-finish-load', () => r()));
    const mainOk = await mainWin!.webContents.executeJavaScript('Boolean(window.interviewly && document.querySelector("[data-view]"))');
    const ovOk = await ov.webContents.executeJavaScript('Boolean(window.interviewly && document.getElementById("answer"))');
    const status = privacyStatus(ov);
    const capture = await smokeCapture();
    const shots = process.env.INTERVIEWLY_SHOT_DIR;
    if (shots) {
      // Design review only: renders each view (ignoring sign-in state) and saves PNGs.
      const { writeFileSync } = await import('node:fs');
      for (const view of ['signin', 'home', 'settings']) {
        await mainWin!.webContents.executeJavaScript(`document.querySelectorAll('[data-view]').forEach(s => s.hidden = s.dataset.view !== '${view}'); document.querySelector('.rail nav').hidden = '${view}' === 'signin';`);
        await new Promise((r) => setTimeout(r, 150));
        writeFileSync(path.join(shots, `main-${view}.png`), (await mainWin!.webContents.capturePage()).toPNG());
      }
      writeFileSync(path.join(shots, 'overlay-setup.png'), (await ov.webContents.capturePage()).toPNG());
      // Sample events, to review the live view without a server.
      const ev = (type: string, data: unknown, seq: number) => ov.webContents.send(IPC.sessionEvent, { v: 1, type, id: String(seq), seq, ts: Date.now(), data });
      ov.webContents.send(IPC.sessionState, { state: 'live', paused: false, sessionId: 'sample' });
      ov.webContents.send(IPC.audioLevels, { 1: 0.55, 2: 0.1 });
      ev('question.detected', { utteranceSeq: 3, text: 'Why did you choose Postgres, and how did you migrate without downtime?', type: 'technical', speculative: false }, 1);
      ev('answer.start', { answerId: 'a1', utteranceSeq: 3, tier: 'FAST', model: 'sample', question: 'Why did you choose Postgres, and how did you migrate without downtime?' }, 2);
      const sample = 'We moved to Postgres for reporting and transactions, and cut over with no downtime.\n- Ran dual writes behind a feature flag for two weeks.\n- Backfilled history and compared row checksums every night.\n- Switched reads gradually, 10% at a time, watching error rates.';
      sample.split(/(?<= )/).forEach((t, i) => ev('answer.delta', { answerId: 'a1', text: t }, 3 + i));
      ev('answer.done', { answerId: 'a1', ttftMs: 640, fromQuestionEndMs: 820 }, 200);
      await new Promise((r) => setTimeout(r, 2500));
      writeFileSync(path.join(shots, 'overlay-live.png'), (await ov.webContents.capturePage()).toPNG());
    }
    clearTimeout(timer);
    const ok = mainOk && ovOk && status.protected === settingsStore.read().hideFromScreenShare && capture.micFrames > 0;
    console.log(JSON.stringify({ smoke: ok ? 'pass' : 'fail', electron: process.versions.electron, mainWindow: mainOk, overlay: ovOk, privacy: status, alwaysOnTop: ov.isAlwaysOnTop(), capture }));
    app.exit(ok ? 0 : 1);
  } catch (e) { fail(String(e)); }
}

/** Captures Chromium's fake microphone (a beeping tone) for a few seconds and measures frames and CPU. */
async function smokeCapture() {
  let micFrames = 0, vadChanges = 0, sentMs = 0;
  const statuses: unknown[] = [];
  const onFrame = (e: IpcMainEvent, ch: number, buf: ArrayBuffer) => { if (trusted(e) && ch === 2) { micFrames++; sentMs += buf.byteLength / 32; } };
  const onVad = () => { vadChanges++; };
  const onStatus = (_e: unknown, s: unknown) => statuses.push(s);
  ipcMain.on(IPC.captureFrame, onFrame);
  ipcMain.on(IPC.captureVad, onVad);
  ipcMain.on(IPC.captureStatus, onStatus);
  await liveSession.startCaptureOnly(false);
  const pid = liveSession.captureWindow()!.webContents.getOSProcessId();
  await new Promise((r) => setTimeout(r, 1500)); // warm-up
  const cpu: number[] = [];
  for (let i = 0; i < 6; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    const m = app.getAppMetrics();
    const total = m.reduce((a, x) => a + x.cpu.percentCPUUsage, 0);
    const cap = m.find((x) => x.pid === pid)?.cpu.percentCPUUsage ?? 0;
    cpu.push(Number(total.toFixed(1)), Number(cap.toFixed(1)));
  }
  ipcMain.off(IPC.captureFrame, onFrame); ipcMain.off(IPC.captureVad, onVad); ipcMain.off(IPC.captureStatus, onStatus);
  const totals = cpu.filter((_, i) => i % 2 === 0), caps = cpu.filter((_, i) => i % 2 === 1);
  const avg = (a: number[]) => Number((a.slice(1).reduce((x, y) => x + y, 0) / (a.length - 1)).toFixed(1));
  return { micFrames, micAudioSentSeconds: Number((sentMs / 1000).toFixed(1)), vadChanges, statuses, cpuPercentAllProcesses: avg(totals), cpuPercentCaptureRenderer: avg(caps), cores: os.cpus().length };
}

let flushedOnQuit = false;
app.on('before-quit', (e) => {
  if (flushedOnQuit || !telemetry) return;
  e.preventDefault();
  flushedOnQuit = true;
  telemetry.track('app.quit');
  void Promise.race([telemetry.flush(), new Promise((r) => setTimeout(r, 2000))]).finally(() => app.quit());
});

app.on('will-quit', () => { try { require('electron').globalShortcut.unregisterAll(); } catch { /* app is quitting */ } });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (!mainWin) createMainWindow(); });
