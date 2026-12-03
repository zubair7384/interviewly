# Screen-share hiding: feasibility and test plan

**Feature:** an option, on by default, that keeps the assistant window out of screen sharing and recordings, so other meeting participants do not see it.

## How it works and where it fails

| System | Mechanism | Expected result |
| --- | --- | --- |
| Windows 10 version 2004 and later, Windows 11 | Electron `setContentProtection(true)` calls `SetWindowDisplayAffinity` with `WDA_EXCLUDEFROMCAPTURE`. [Electron](https://www.electronjs.org/docs/latest/api/browser-window) says "the window will be removed from capture entirely" | Hidden from screen sharing that captures the screen, including Zoom, Teams and Meet according to third-party reports. Needs our own tests |
| Older Windows 10 | The same call | Shows a black rectangle instead of the window. Block the option or warn |
| macOS 14.2 and later | Sets the window's sharing type to none | **Not reliable.** Electron's documentation says apps using ScreenCaptureKit "will capture your window despite `win.setContentProtection(true)`", and reports show the same on macOS 15. Many current meeting apps and browsers may use ScreenCaptureKit |
| Remote desktop | Applies by default on Windows | The remote user of Remote Desktop still sees the window |

Limits on every system:

- Microsoft says the mechanism is not a security feature and gives "no guarantee", for example against a photo of the screen.
- The window shows if the user shares that window by itself.
- The change takes effect at the next screen refresh, so turn protection on before the window first appears.
- Assessment tools can detect hidden overlays; [Codility](https://www.codility.com/1p/cheating-apps-detection/), for example, says its desktop app targets them.

## Test matrix (run in milestone 4, repeat before beta)

Share types: entire screen, single monitor of two, a specific other window, and the assistant window itself.

| System | Capture tools |
| --- | --- |
| Windows 10 22H2 | Zoom desktop, Zoom in Chrome, Teams desktop, Teams in Edge, Meet in Chrome and Edge, Webex, OBS, Snipping Tool, Print Screen |
| Windows 11 24H2 or later | Same list |
| macOS 14.x | Zoom desktop, Zoom in Chrome, Teams desktop, Meet in Chrome and Safari, OBS, screenshot shortcut, QuickTime |
| macOS 15.x | Same list |
| macOS 26.x | Same list |

For each cell, record: hidden, visible, or black box; the app and version; and a screenshot from the receiving side.

## Pass criteria

- Windows 10 version 2004+ and Windows 11: hidden in every full-screen and other-window share across Zoom, Teams and Meet.
- macOS: results recorded for each app. Where the window is visible, the app must say so.
- In-app status always tells the truth: "Hidden from screen share" only where tests show it works, and "May be visible" otherwise.

## Product rules from this test

1. Turn protection on when the window is created, before it is shown.
2. Show a shield icon with the current status in the overlay, and a "Test my setup" button. On Windows the app can capture its own screen to check that the overlay is absent.
3. On macOS, show "May be visible in screen sharing on this Mac" unless tests prove otherwise for the chosen meeting app.
4. Never market the product as "undetectable". Describe it as keeping private notes out of screen sharing on supported systems.
