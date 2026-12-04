# Test plan (MVP)

This covers what is tested, how, on which machines, and when a release may ship. It is for the QA engineer and the leads; the automated part runs in CI and with `npm run qa`.

## Levels and what each covers

| Level | Tool | Where | What it proves |
| --- | --- | --- | --- |
| Unit | Jest (API), Node test runner (desktop) | `apps/api/test/unit.*`, `apps/desktop/test/*` | Ledger maths, question detection, TOTP, failover timing, provider protocols, voice detection, telemetry queue |
| API end to end | Jest against PostgreSQL and Redis, real HTTP and WebSocket | `apps/api/test/e2e.*` | Auth, sessions and real-time protocol, answers, documents, upload, billing and webhooks, admin tickets, mock interviews, telemetry |
| Soak and latency | Jest | `apps/api/test/soak.*` | 60-minute session without drift; server adds under 100 ms at p95 over 200 questions |
| Desktop against the API | Node test runner, built API | `apps/desktop/test/auth-client.test.mjs`, `realtime-client.test.mjs` | Desktop sign-in (PKCE), reconnect and replay, answers |
| Electron smoke | Electron `--smoke` | `apps/desktop` | Windows load, preload bridge, content protection on, overlay on top, microphone capture and CPU |
| Browser end to end | Playwright, production build | `apps/web/e2e/*` | Every web user flow, the admin journey, billing with the hosted checkout, mock interviews (microphone test with `E2E_MEDIA=1`) |
| Model quality | Evaluation harness | `apps/api/eval` | Answer format and latency per model, classifier on the holdout, resume extraction on 20 fictional resumes |
| Manual | Test matrix below | Test laptops | What automation cannot reach: meeting apps, screen sharing, real audio devices, signed installers |

## Device and meeting-app matrix (manual)

Each cell is one run of the manual script below. A release needs every **required** cell passed.

| Machine | OS | Zoom app | Google Meet (Chrome) | Microsoft Teams app | Required |
| --- | --- | --- | --- | --- | --- |
| Low-end Windows laptop (4 cores, 8 GB, integrated audio) | Windows 10 22H2 | Yes | Yes | Yes | Yes |
| Mid-range Windows laptop (reference for CPU) | Windows 11 23H2 or later | Yes | Yes | Yes | Yes |
| Windows laptop with Bluetooth headset | Windows 11 | Yes | Yes | No | Yes |
| MacBook Air (Apple silicon) | macOS 14 or later | Yes | Yes | Yes | Yes |
| Intel Mac (if still supported) | macOS 13 | Yes | Yes | No | No |
| Webex (any one machine) | Any | No | No | No | No (Webex app only) |

## Manual script (one cell)

1. Install the build for the platform; sign in through the browser; confirm the device appears in Settings.
2. Run the screen-share test from the home screen and record the result.
3. Join a test call from a second device; share the **whole screen** from the test machine; confirm on the second device whether the overlay is visible. Record per app: hidden, black box, or visible.
4. Have the second device ask five questions from the evaluation set (two behavioural, two technical, one small-talk line). Record time to first words with a stopwatch and whether each question was detected.
5. Switch audio output to headphones mid-call; ask one more question; confirm it is heard.
6. Pull the network for 30 seconds; restore it; confirm the session continues and missed answers appear.
7. Leave the session running for 60 minutes with the call open (fewer questions are fine); record CPU from Task Manager or Activity Monitor at 5, 30 and 60 minutes.
8. End the session; confirm the transcript and answers appear in History; confirm hours went down by the minutes used.

## Defect severity

| Severity | Meaning | Examples |
| --- | --- | --- |
| Critical | Data loss or exposure, money wrong, or the core flow impossible for many users | Transcript visible to another user; hours charged twice; app crashes on start |
| High | Core flow broken for a group of users, or a security weakness | No audio on Bluetooth headsets; overlay visible in a Windows full-screen share; refresh tokens not rotating |
| Medium | Feature broken with a workaround | Restyle shortcut does nothing; report takes minutes |
| Low | Cosmetic or wording | Misaligned button; unclear message |

## Release criteria (plan section 15, milestone 14)

- No open critical or high defects.
- Crash-free desktop sessions at 99% or better over the last 7 days of internal use. Shown on the admin overview; measured from desktop telemetry as sessions without a crash reported during them.
- `npm run qa` passes on the release commit, and CI is green.
- Every required cell of the matrix passed on the release build.

## Regression routine

- **Every pull request:** CI runs typechecks, API unit and end-to-end tests, the soak and latency tests, desktop tests, the web build and the browser tests.
- **Before each beta or release build:** `npm run qa` locally (adds the Electron smoke and, with `E2E_MEDIA=1`, the microphone test), then the manual matrix on the release build.
- **After any change to speech, models or prompts:** the evaluation harness on the same sample, compared with the previous report.
