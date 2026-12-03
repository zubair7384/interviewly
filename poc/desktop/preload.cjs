// Typed, allow-listed bridge between the sandboxed renderer and the main process.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('interviewly', {
  config: () => ipcRenderer.invoke('app:config'),
  privacyStatus: () => ipcRenderer.invoke('privacy:status'),
  selfTest: () => ipcRenderer.invoke('privacy:selfTest'),
  ready: (info) => ipcRenderer.send('renderer:ready', info),
  onHotkey: (cb) => {
    const handler = (_e, name) => { if (name === 'ask') cb(name); };
    ipcRenderer.on('hotkey', handler);
    return () => ipcRenderer.removeListener('hotkey', handler);
  },
});
