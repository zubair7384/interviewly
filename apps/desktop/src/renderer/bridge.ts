// Types for the preload bridge (window.interviewly).
import type { AuthState, FeedbackInput, HotkeyAction, Hotkeys, LocalSettings, PrivacyStatus, SessionStartRequest, SessionStateInfo } from '../shared/ipc';

export type HotkeyResult = { action: HotkeyAction; accelerator: string; ok: boolean; reason?: string };
export type SelfTest = { ran: false; reason: string } | { ran: true; visibleInCapture: boolean; overlayColourShare: number };
export type UpdateState = { status: string; version?: string; message?: string; required?: boolean };
type Off = () => void;

export interface Bridge {
  appInfo(): Promise<{ version: string; platform: string; apiUrl: string; channel: 'STABLE' | 'BETA' }>;
  auth: { state(): Promise<AuthState>; signIn(): Promise<boolean>; signOut(): Promise<boolean>; onChange(cb: (s: AuthState) => void): Off };
  privacy: { status(): Promise<PrivacyStatus>; selfTest(): Promise<SelfTest>; set(on: boolean): Promise<PrivacyStatus> };
  settings: { get(): Promise<LocalSettings>; set(p: Partial<LocalSettings>): Promise<LocalSettings>; onChange(cb: (s: LocalSettings) => void): Off };
  hotkeys: { get(): Promise<{ keys: Hotkeys; results: HotkeyResult[] }>; set(k: Hotkeys): Promise<{ keys: Hotkeys; results: HotkeyResult[] }>; onPress(cb: (a: HotkeyAction) => void): Off };
  overlay: { open(): Promise<boolean>; close(): Promise<boolean> };
  updates: { state(): Promise<UpdateState>; onChange(cb: (s: UpdateState) => void): Off; install(): Promise<boolean> };
  feedback: { send(f: FeedbackInput): Promise<{ ok: boolean; error?: string }> };
  session: {
    start(req: SessionStartRequest): Promise<SessionStateInfo>;
    stop(): Promise<SessionStateInfo>;
    togglePause(): Promise<SessionStateInfo>;
    ask(text?: string): Promise<boolean>;
    restyle(style: 'shorter' | 'longer' | 'star'): Promise<boolean>;
    cancelAnswer(): Promise<boolean>;
    state(): Promise<SessionStateInfo>;
    onEvent(cb: (e: { type: string; seq: number; data: any }) => void): Off;
    onState(cb: (s: SessionStateInfo) => void): Off;
    onLevels(cb: (l: Record<1 | 2, number>) => void): Off;
    onAudioStatus(cb: (s: { channel: 1 | 2; state: string; message?: string }) => void): Off;
  };
}

export const bridge = (window as unknown as { interviewly: Bridge }).interviewly;

export const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;

/** Shows "Command" as ⌘ on a Mac and "Control" as Ctrl elsewhere, for display only. */
export function prettyKey(acc: string, platform: string) {
  const mac = platform === 'darwin';
  return acc.split('+').map((p) => ({ Command: mac ? '⌘' : 'Win', Control: mac ? '⌃' : 'Ctrl', Shift: mac ? '⇧' : 'Shift', Alt: mac ? '⌥' : 'Alt', Option: '⌥', Return: mac ? '↩' : 'Enter' } as Record<string, string>)[p] ?? p).join(mac ? '' : '+');
}
