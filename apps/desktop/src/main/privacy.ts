// Screen-share protection (plan section 11, decision record 12): status and self-test.
import { desktopCapturer, screen, type BrowserWindow } from 'electron';
import os from 'node:os';
import type { PrivacyStatus } from '../shared/ipc';

export function windowsBuild(release = os.release()) {
  const parts = release.split('.');
  return Number(parts[2] || 0);
}

export function privacyStatus(win: BrowserWindow | null, platform = process.platform, release = os.release()): PrivacyStatus {
  const isProtected = Boolean(win && !win.isDestroyed() && win.isContentProtected());
  if (platform === 'win32') {
    const supported = windowsBuild(release) >= 19041; // Windows 10 version 2004
    return { platform, protected: isProtected, method: 'WDA_EXCLUDEFROMCAPTURE', reliable: isProtected && supported,
      note: supported ? 'Windows leaves this window out of screen capture.' : 'This Windows version shows a black box instead of hiding the window. Update to Windows 10 version 2004 or later.' };
  }
  if (platform === 'darwin') {
    return { platform, protected: isProtected, method: 'NSWINDOW_SHARING_NONE', reliable: false,
      note: 'On a Mac, apps that use ScreenCaptureKit can still capture this window. Run the screen-share test.' };
  }
  return { platform, protected: false, method: 'NONE', reliable: false, note: 'Not supported on this system.' };
}

/**
 * Captures the screen the way a full-screen share does and checks whether the overlay's panel colour
 * fills the overlay's area. On Windows this uses the same exclusion as meeting apps; on macOS it
 * reflects one capture path of several, so a pass there is not a guarantee.
 */
export async function selfTest(win: BrowserWindow) {
  const display = screen.getDisplayMatching(win.getBounds());
  const { width, height } = display.size;
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width, height } });
  const src = sources.find((s) => s.display_id === String(display.id)) ?? sources[0];
  if (!src || src.thumbnail.isEmpty()) return { ran: false as const, reason: 'Screen capture permission is missing, or the capture was empty.' };
  const b = win.getBounds();
  const rect = { x: Math.max(0, b.x - display.bounds.x + 20), y: Math.max(0, b.y - display.bounds.y + 60), width: Math.max(1, b.width - 40), height: Math.max(1, b.height - 120) };
  const bmp = src.thumbnail.crop(rect).toBitmap(); // BGRA
  let match = 0, total = 0;
  for (let i = 0; i < bmp.length; i += 4 * 7) {
    total++;
    if (Math.abs(bmp[i + 2] - 21) < 24 && Math.abs(bmp[i + 1] - 28) < 24 && Math.abs(bmp[i] - 63) < 30) match++;
  }
  const share = total ? match / total : 0;
  return { ran: true as const, visibleInCapture: share > 0.35, overlayColourShare: Number(share.toFixed(2)) };
}
