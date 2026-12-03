// The only IPC channels the renderer may use. Main validates the sender on every call.
export const IPC = {
  authState: 'auth:state',
  authSignIn: 'auth:signIn',
  authSignOut: 'auth:signOut',
  authChanged: 'auth:changed',
  privacyStatus: 'privacy:status',
  privacySelfTest: 'privacy:selfTest',
  privacySet: 'privacy:set',
  settingsGet: 'settings:get',
  settingsSet: 'settings:set',
  hotkeysGet: 'hotkeys:get',
  hotkeysSet: 'hotkeys:set',
  hotkey: 'hotkey',
  overlayOpen: 'overlay:open',
  overlayClose: 'overlay:close',
  updateState: 'update:state',
  appInfo: 'app:info',
} as const;

export type HotkeyAction = 'ask' | 'shorter' | 'toggle' | 'pause';
export type Hotkeys = Record<HotkeyAction, string>;

export interface AuthState { signedIn: boolean; email?: string; name?: string | null; error?: string; pending?: boolean }

export interface PrivacyStatus {
  platform: string;
  protected: boolean;
  method: 'WDA_EXCLUDEFROMCAPTURE' | 'NSWINDOW_SHARING_NONE' | 'NONE';
  reliable: boolean;
  note: string;
}

export interface LocalSettings {
  hideFromScreenShare: boolean;
  overlayOpacity: number;
  overlayFontSize: number;
}
