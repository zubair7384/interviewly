// Live session wiring in the main process: hidden capture window, real-time client, overlay updates.
import { BrowserWindow, ipcMain, type IpcMainEvent } from 'electron';
import path from 'node:path';
import type { Channel } from '@interviewly/contracts';
import { IPC, type PrivacyStatus, type SessionStartRequest, type SessionStateInfo } from '../shared/ipc';
import { RealtimeClient } from './realtime-client';

export const POLICY_VERSION = '2026-12';

export class SessionController {
  private capture: BrowserWindow | null = null;
  private paused = false;
  private lastAnswerId: string | null = null;
  private info: SessionStateInfo = { state: 'idle', paused: false, sessionId: null };

  constructor(private readonly o: {
    client: RealtimeClient;
    /** URL of one of our renderer pages, e.g. pageUrl('capture.html'). */
    pageUrl: (name: string) => string;
    webPreferences: Electron.WebPreferences;
    isTrusted: (e: IpcMainEvent) => boolean;
    overlay: () => BrowserWindow | null;
    privacy: () => PrivacyStatus;
    log: (m: string) => void;
    telemetry?: () => import('./telemetry').Telemetry | null;
  }) {
    const c = o.client;
    c.on('event', (e) => this.toOverlay(IPC.sessionEvent, e));
    c.on('state', (state) => this.setInfo({ state }));
    c.on('event', (e) => {
      if (e.type === 'answer.start') this.lastAnswerId = e.data.answerId;
      const t = o.telemetry?.();
      if (t && e.type === 'session.ready') { t.currentSessionId = c.sessionId; t.track(e.data.resumed ? 'session.reconnect' : 'session.start'); }
      if (e.type === 'session.ready') {
        const p = o.privacy();
        c.send('privacy.status', { protected: p.protected, method: p.method, selfTest: 'not_run' });
      }
    });
    c.on('ended', (why: { reason?: string }) => {
      const t = o.telemetry?.();
      if (t) { t.track('session.end', { reason: why?.reason ?? 'unknown', droppedFrames: c.droppedFrames }); t.currentSessionId = null; }
      this.command({ type: 'stop' }); this.paused = false; this.setInfo({ state: 'ended', paused: false });
    });

    const on = (channel: string, fn: (...args: any[]) => void) => ipcMain.on(channel, (e, ...args) => { if (o.isTrusted(e)) fn(...args); });
    on(IPC.captureFrame, (channel: Channel, buf: ArrayBuffer, captureMs: number) => {
      if (channel !== 1 && channel !== 2) return;
      c.sendAudio(channel, new Int16Array(buf), Number(captureMs) || 0);
    });
    on(IPC.captureVad, (channel: Channel, state: 'speech' | 'silence', atMs: number) => c.send('audio.vad', { channel, state, atMs: Math.max(0, Math.round(atMs)) }));
    on(IPC.captureLevel, (levels: unknown) => this.toOverlay(IPC.audioLevels, levels));
    on(IPC.captureStatus, (s: { state?: string; message?: string; channel?: number }) => {
      if (s?.state === 'error') o.telemetry?.()?.track('audio.error', { channel: s.channel ?? null, message: s.message ?? '' });
      this.toOverlay(IPC.audioStatus, s);
    });
  }

  get state() { return this.info; }

  async start(req: SessionStartRequest) {
    if (!req?.recordingReminderAccepted) throw new Error('Confirm the recording reminder first.');
    this.setInfo({ error: undefined });
    try {
      await this.o.client.start({ company: req.company?.slice(0, 120) || undefined, role: req.role?.slice(0, 120) || undefined, policyVersion: POLICY_VERSION });
      this.setInfo({ sessionId: this.o.client.sessionId });
      await this.ensureCapture();
      this.command({ type: 'start', system: true });
    } catch (e) {
      this.setInfo({ state: 'idle', error: (e as Error).message });
      throw e;
    }
    return this.info;
  }

  async stop() {
    this.command({ type: 'stop' });
    await this.o.client.end();
    return this.info;
  }

  togglePause() {
    if (this.info.state !== 'live') return;
    this.paused = !this.paused;
    this.command({ type: 'pause', paused: this.paused });
    if (this.paused) this.o.client.pause(); else this.o.client.resume();
    this.setInfo({ paused: this.paused });
  }

  /** "Answer now" shortcut: answers the latest interviewer line (or `text`). */
  ask(text?: string) { if (this.info.state === 'live') this.o.client.send('answer.request', text ? { text } : {}); }
  /** Regenerates the latest answer in another style. */
  restyle(style: 'shorter' | 'longer' | 'star') { if (this.info.state === 'live' && this.lastAnswerId) this.o.client.send('answer.style', { answerId: this.lastAnswerId, style }); }
  cancelAnswer() { if (this.lastAnswerId) this.o.client.send('answer.cancel', { answerId: this.lastAnswerId }); }

  /** Starts capture without a server session; used by the smoke test to measure capture on its own. */
  async startCaptureOnly(system: boolean) { await this.ensureCapture(); this.command({ type: 'start', system }); }
  captureWindow() { return this.capture; }

  private async ensureCapture() {
    if (this.capture && !this.capture.isDestroyed()) return;
    this.capture = new BrowserWindow({ show: false, width: 200, height: 100, webPreferences: { ...this.o.webPreferences, backgroundThrottling: false } });
    this.capture.webContents.on('will-navigate', (e) => e.preventDefault());
    this.capture.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    this.capture.on('closed', () => { this.capture = null; });
    await this.capture.loadURL(this.o.pageUrl('capture.html'));
  }

  private command(c: unknown) { if (this.capture && !this.capture.isDestroyed()) this.capture.webContents.send(IPC.captureCommand, c); }
  private toOverlay(channel: string, v: unknown) { const w = this.o.overlay(); if (w && !w.isDestroyed()) w.webContents.send(channel, v); }
  private setInfo(p: Partial<SessionStateInfo>) { this.info = { ...this.info, ...p }; this.toOverlay(IPC.sessionState, this.info); }
}
