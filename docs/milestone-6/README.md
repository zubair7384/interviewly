# Milestone 6: desktop application foundation

Status: built and tested on macOS (4 Dec 2026). The acceptance checks that need signing certificates, a Windows 11 laptop and live meeting apps are still open (see the end of this document).

The production desktop app is in [apps/desktop](../../apps/desktop). It replaces the proof-of-concept shell in `poc/desktop`, which stays as a reference until milestone 9.

## What it does

| Area | What was built | Where |
| --- | --- | --- |
| App shell | Single instance, `interviewly://` registered as the app's link scheme, main window and overlay window | `src/main/main.ts` |
| Sign-in | Browser sign-in with PKCE (S256). The app opens `WEB_URL/desktop/authorize`; the signed-in web app approves and redirects to `interviewly://auth?code&state`; the app checks the state and exchanges the code and verifier | `src/main/auth-client.ts` |
| Token storage | Refresh token encrypted with the OS keychain through Electron `safeStorage`, written atomically with mode 600. Access token kept in memory only. Concurrent requests share one refresh | `src/main/secure-store.ts`, `auth-client.ts` |
| Overlay | Frameless, always on top at the `screen-saver` level, shown without taking focus, adjustable opacity and text size, streaming answer area reused from the proof of concept | `src/renderer/overlay.*` |
| Screen-share privacy | Content protection switched on before the window is first shown. Honest status: "Hidden" only on Windows 10 2004 or later; "May be visible" on macOS. Built-in screen-share test captures the screen and checks for the overlay | `src/main/privacy.ts` |
| Shortcuts | Answer now, shorter answer, show or hide, pause. Editable in Settings; refused when invalid, already used by our app, used by a meeting app, or taken by another app. A failed change keeps the last working set | `src/main/hotkeys.ts` |
| Updates | `electron-updater` 6.8.12 wired to a generic feed (`INTERVIEWLY_UPDATE_URL`). Disabled until the app is packaged and signed (milestone 17) | `src/main/updater.ts` |
| Main window | Sign in, home (open assistant, privacy status and test), settings (window and shortcuts). Built with the milestone 3 design tokens | `src/renderer/app.*` |

## Security baseline

- Context isolation, sandboxed renderers, no Node.js in renderers.
- A typed, allow-listed preload bridge. Every IPC call checks that the sender is one of our own files.
- Navigation and new windows are blocked. A strict Content Security Policy is set in each page, with `default-src 'none'`.
- Camera, microphone and screen permissions are granted only to our own pages.
- The PKCE verifier never leaves the app. A redirect whose state does not match a sign-in started by this app is refused before any network call.

A sandboxed preload can only `require('electron')`, so the channel names are repeated in `src/preload/preload.ts`. A type annotation makes the compiler reject any difference from `src/shared/ipc.ts`.

## Results

| Check | Result |
| --- | --- |
| Sign-in tests against the real API and PostgreSQL (`npm test -w @interviewly/desktop`) | 6 of 6 pass |
| TypeScript, main and renderer | Clean |
| Electron smoke run (`npm run smoke -w @interviewly/desktop`) | Pass on macOS: main window and overlay load, bridge present, content protection on, overlay on top |
| Screenshots for design review | `INTERVIEWLY_SHOT_DIR=<folder> npm run smoke -w @interviewly/desktop` |

The sign-in tests cover:

- The RFC 7636 test vector.
- The full flow: browser approval, link back to the app, token exchange, keychain storage, restoring the session after a restart, rotation, sign-out, and the server refusing the revoked token.
- A redirect with the wrong state, and a redirect from another scheme or host.
- A stolen code used without the verifier, which gets 401.
- Concurrent refreshes, which share a single request.
- Replay of an old refresh token, which revokes the whole family and signs the app out.

CI now runs the desktop typecheck and sign-in tests in the `api` job. CI skips the Electron binary download.

## How to run it

```sh
npm run db:up                         # PostgreSQL
npm run api:dev                       # API on 127.0.0.1:3000
npm run start -w @interviewly/desktop # or start:mac on macOS for correct audio permissions
```

Sign-in needs the web approval page at `/desktop/authorize`, which is built in milestone 10. Until then the flow is exercised by the tests, which play the web app's part.

## Choices made

- **Sign-in logic has no Electron imports.** It is tested against the real API instead of mocks.
- **TypeScript without a bundler.** The main process compiles to CommonJS. Renderer pages compile to ES modules in a separate folder, so the two outputs do not overwrite each other. A bundler can be added in milestone 17 if start-up time requires it.
- **Fonts are system fallbacks for now.** The brand fonts (Atkinson Hyperlegible Next and Bricolage Grotesque) will be bundled as files at packaging time, because the Content Security Policy does not allow remote fonts.
- **The device fingerprint is a SHA-256 of host name, user name, platform and architecture.** The server hashes it again. It is stable per user account on a machine and never sent in readable form.

## Open acceptance checks (blocked)

| Criterion | Blocked on |
| --- | --- |
| Signed development builds self-update | Code-signing certificates (Windows EV or OV, Apple Developer ID) and an update bucket |
| Overlay stays on top of Zoom, Meet and Teams without taking focus | Manual run on the test matrix with meeting accounts |
| Overlay hidden from full-screen shares on Windows 11 | A Windows 11 test laptop |
