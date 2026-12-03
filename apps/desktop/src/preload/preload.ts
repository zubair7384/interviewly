// Typed, allow-listed bridge. The renderer gets these functions and nothing else.
// A sandboxed preload can only require 'electron', so the channel names are repeated here; the
// type annotation makes the compiler reject any value that differs from src/shared/ipc.ts.
import { contextBridge, ipcRenderer } from 'electron';
import type { IPC as Channels } from '../shared/ipc';

const IPC: typeof Channels = {
  authState: 'auth:state', authSignIn: 'auth:signIn', authSignOut: 'auth:signOut', authChanged: 'auth:changed',
  privacyStatus: 'privacy:status', privacySelfTest: 'privacy:selfTest', privacySet: 'privacy:set',
  settingsGet: 'settings:get', settingsSet: 'settings:set', hotkeysGet: 'hotkeys:get', hotkeysSet: 'hotkeys:set',
  hotkey: 'hotkey', overlayOpen: 'overlay:open', overlayClose: 'overlay:close', updateState: 'update:state', appInfo: 'app:info',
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
  updates: { state: () => ipcRenderer.invoke(IPC.updateState), onChange: on(IPC.updateState) },
});
