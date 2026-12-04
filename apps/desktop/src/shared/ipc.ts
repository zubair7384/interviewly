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
  updateInstall: 'update:install',
  feedbackSend: 'feedback:send',
  appInfo: 'app:info',
  sessionStart: 'session:start',
  sessionStop: 'session:stop',
  sessionPause: 'session:pause',
  sessionAsk: 'session:ask',
  sessionRestyle: 'session:restyle',
  sessionCancelAnswer: 'session:cancelAnswer',
  sessionEvent: 'session:event',
  sessionState: 'session:state',
  audioLevels: 'audio:levels',
  audioStatus: 'audio:status',
  captureCommand: 'capture:command',
  captureFrame: 'capture:frame',
  captureVad: 'capture:vad',
  captureLevel: 'capture:level',
  captureStatus: 'capture:status',
} as const;

export interface SessionStartRequest { company?: string; role?: string; recordingReminderAccepted: boolean }
export interface SessionStateInfo { state: 'idle' | 'connecting' | 'live' | 'reconnecting' | 'ended'; paused: boolean; sessionId: string | null; error?: string }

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

export interface FeedbackInput { rating?: number; category: 'ANSWERS' | 'AUDIO' | 'OVERLAY' | 'BILLING' | 'SIGN_IN' | 'CRASH' | 'OTHER'; message?: string; sessionId?: string }

export interface LocalSettings {
  hideFromScreenShare: boolean;
  overlayOpacity: number;
  overlayFontSize: number;
}
