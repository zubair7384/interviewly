// Configurable global shortcuts with conflict detection (plan section 11).
import { globalShortcut } from 'electron';
import type { HotkeyAction, Hotkeys } from '../shared/ipc';

const MOD = process.platform === 'darwin' ? 'Command' : 'Control';
export const DEFAULT_HOTKEYS: Hotkeys = {
  ask: `${MOD}+Return`,
  shorter: `${MOD}+Shift+S`,
  toggle: `${MOD}+Shift+H`,
  pause: `${MOD}+Shift+P`,
};

// Shortcuts the common meeting apps already use; refused so the overlay never steals them.
const RESERVED = new Set(['Command+D', 'Control+D', 'Command+Shift+A', 'Control+Shift+A', 'Command+E', 'Control+E', 'Alt+A', 'Alt+V', 'Control+Shift+M', 'Command+Shift+M']);

export interface HotkeyResult { action: HotkeyAction; accelerator: string; ok: boolean; reason?: string }

export function validAccelerator(acc: string) {
  return /^((Command|Control|CommandOrControl|Alt|Option|Shift|Super)\+)+([A-Z0-9]|F\d{1,2}|Return|Space|Tab|Up|Down|Left|Right)$/.test(acc);
}

export function applyHotkeys(keys: Hotkeys, onAction: (a: HotkeyAction) => void): HotkeyResult[] {
  globalShortcut.unregisterAll();
  const seen = new Map<string, HotkeyAction>();
  const results: HotkeyResult[] = [];
  for (const [action, accelerator] of Object.entries(keys) as [HotkeyAction, string][]) {
    if (!validAccelerator(accelerator)) { results.push({ action, accelerator, ok: false, reason: 'Use a modifier plus a key, for example Ctrl+Shift+H.' }); continue; }
    if (RESERVED.has(accelerator)) { results.push({ action, accelerator, ok: false, reason: 'A meeting app already uses this shortcut.' }); continue; }
    if (seen.has(accelerator)) { results.push({ action, accelerator, ok: false, reason: `Already used for "${seen.get(accelerator)}".` }); continue; }
    const ok = globalShortcut.register(accelerator, () => onAction(action));
    seen.set(accelerator, action);
    results.push(ok ? { action, accelerator, ok } : { action, accelerator, ok, reason: 'Another app is using this shortcut.' });
  }
  return results;
}
