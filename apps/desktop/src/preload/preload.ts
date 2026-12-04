// Typed, allow-listed bridge. The renderer gets these functions and nothing else.
// A sandboxed preload can only require 'electron', so the channel names are repeated here; the
// type annotation makes the compiler reject any value that differs from src/shared/ipc.ts.
import { contextBridge, ipcRenderer } from 'electron';
import type { IPC as Channels } from '../shared/ipc';

const IPC: typeof Channels = {
  authState: 'auth:state', authSignIn: 'auth:signIn', authSignOut: 'auth:signOut', authChanged: 'auth:changed',
  privacyStatus: 'privacy:status', privacySelfTest: 'privacy:selfTest', privacySet: 'privacy:set',
  settingsGet: 'settings:get', settingsSet: 'settings:set', hotkeysGet: 'hotkeys:get', hotkeysSet: 'hotkeys:set',
  hotkey: 'hotkey', overlayOpen: 'overlay:open', overlayClose: 'overlay:close', updateState: 'update:state', updateInstall: 'update:install', feedbackSend: 'feedback:send', appInfo: 'app:info',
  sessionStart: 'session:start', sessionStop: 'session:stop', sessionPause: 'session:pause', sessionAsk: 'session:ask', sessionRestyle: 'session:restyle', sessionCancelAnswer: 'session:cancelAnswer', sessionEvent: 'session:event', sessionState: 'session:state',
  audioLevels: 'audio:levels', audioStatus: 'audio:status', captureCommand: 'capture:command', captureFrame: 'capture:frame',
  captureVad: 'capture:vad', captureLevel: 'capture:level', captureStatus: 'capture:status',
};

const on = (channel: string) => (cb: (v: any) => void) => {
  const h = (_e: unknown, v: unknown) => cb(v);
  ipcRenderer.on(channel, h);
  return () => ipcRenderer.removeListener(channel, h);
};

contextBridge.exposeInMainWorld('interviewly', {
  appInfo: () => ipcRenderer.invoke(IPC.appInfo),
  auth: {
    state: () => ipcRenderer.invoke(IPC.authState),
    signIn: () => ipcRenderer.invoke(IPC.authSignIn),
    signOut: () => ipcRenderer.invoke(IPC.authSignOut),
    onChange: on(IPC.authChanged),
  },
  privacy: {
    status: () => ipcRenderer.invoke(IPC.privacyStatus),
    selfTest: () => ipcRenderer.invoke(IPC.privacySelfTest),
    set: (onOff: boolean) => ipcRenderer.invoke(IPC.privacySet, onOff),
  },
  settings: {
    get: () => ipcRenderer.invoke(IPC.settingsGet),
    set: (patch: unknown) => ipcRenderer.invoke(IPC.settingsSet, patch),
    onChange: on(IPC.settingsGet),
  },
  hotkeys: {
    get: () => ipcRenderer.invoke(IPC.hotkeysGet),
    set: (keys: unknown) => ipcRenderer.invoke(IPC.hotkeysSet, keys),
    onPress: on(IPC.hotkey),
  },
  overlay: { open: () => ipcRenderer.invoke(IPC.overlayOpen), close: () => ipcRenderer.invoke(IPC.overlayClose) },
  updates: { state: () => ipcRenderer.invoke(IPC.updateState), onChange: on(IPC.updateState), install: () => ipcRenderer.invoke(IPC.updateInstall) },
  feedback: { send: (f: unknown) => ipcRenderer.invoke(IPC.feedbackSend, f) },
  session: {
    start: (req: unknown) => ipcRenderer.invoke(IPC.sessionStart, req),
    stop: () => ipcRenderer.invoke(IPC.sessionStop),
    togglePause: () => ipcRenderer.invoke(IPC.sessionPause),
    ask: (text?: string) => ipcRenderer.invoke(IPC.sessionAsk, text),
    restyle: (style: string) => ipcRenderer.invoke(IPC.sessionRestyle, style),
    cancelAnswer: () => ipcRenderer.invoke(IPC.sessionCancelAnswer),
    state: () => ipcRenderer.invoke(IPC.sessionState),
    onEvent: on(IPC.sessionEvent),
    onState: on(IPC.sessionState),
    onLevels: on(IPC.audioLevels),
    onAudioStatus: on(IPC.audioStatus),
  },
});

// Used only by the hidden capture window.
contextBridge.exposeInMainWorld('interviewlyCapture', {
  onCommand: (cb: (c: unknown) => void) => { ipcRenderer.on(IPC.captureCommand, (_e, c) => cb(c)); },
  frame: (channel: number, pcm: ArrayBuffer, captureMs: number) => ipcRenderer.send(IPC.captureFrame, channel, pcm, captureMs),
  vad: (channel: number, state: string, atMs: number) => ipcRenderer.send(IPC.captureVad, channel, state, atMs),
  level: (levels: unknown) => ipcRenderer.send(IPC.captureLevel, levels),
  status: (s: unknown) => ipcRenderer.send(IPC.captureStatus, s),
});
