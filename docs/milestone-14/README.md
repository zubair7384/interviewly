# Milestone 14: testing and quality assurance

Status: automation complete and passing (4 Dec 2026). The manual device matrix and the crash-free measurement over real internal use need test laptops and people using the app (see the end of this document).

## What was built

| Part | Where |
| --- | --- |
| Test plan: levels, device and meeting-app matrix, manual script, severity scale, release criteria, regression routine | [test-plan.md](test-plan.md) |
| One command for every automated check, with a pass or fail summary | `npm run qa` (`scripts/qa-all.sh`) |
| Desktop reliability telemetry: app start and quit, session start, end and reconnect, renderer and child-process crashes, uncaught errors, audio errors. Batched, sent every 30 seconds and on quit | `apps/desktop/src/main/telemetry.ts`, `main.ts`, `session.ts` |
| Telemetry intake with a closed list of event names and short, flat properties, so no transcript text can be sent | `POST /v1/telemetry`, `apps/api/src/telemetry/` |
| Crash-free sessions over 7 days on the admin overview (sessions with a crash reported during them count against it) | `apps/api/src/admin/admin.service.ts`, `apps/web/app/admin/page.tsx` |

## Automated suites and counts

| Suite | Count | Run by |
| --- | --- | --- |
| API unit and end to end (Jest, PostgreSQL, Redis) | 120 tests | CI, `npm run qa` |
| API soak (60-minute session) and latency (200 questions) | 2 tests | CI, `npm run qa` |
| Desktop (sign-in and real-time against the built API, voice detection, telemetry) | 18 tests | CI, `npm run qa` |
| Electron smoke (windows, bridge, content protection, on top, microphone capture, CPU) | 1 run | `npm run qa` on macOS |
| Web browser flows (Playwright, production build) | 13 tests, plus the microphone test with `E2E_MEDIA=1` | CI, `npm run qa` |

`npm run qa` on the milestone commit: 11 of 11 checks passed in about two minutes:
- contracts build
- API typecheck, tests, soak and latency, build
- desktop typecheck, tests, Electron smoke
- web typecheck, build, browser tests

## Defects found and fixed during milestones 5 to 13 (for the record)

| Severity | Defect | Fixed in |
| --- | --- | --- |
| High | Every web request reached the API from one address, so one busy web server could rate-limit all users; the API trusted every proxy | 10 |
| High | Retried renewals restarted the billing period from the retry date | 11 |
| High | Automatic answers past the hourly limit sent an error per question | 11 |
| High | Stale compiled schema files could be loaded instead of the TypeScript sources | 13 |
| Medium | Audio arriving before the speech provider connected was dropped; failover could repeat finished lines | 7 |
| Medium | Free trial granted lazily, so balances depended on which page was opened first | 12 |
| Medium | Microphone recording in the browser could stay silent (AudioContext outside the click) | 13 |
| Medium | A steady background noise counted as speech forever (voice detection) | 7 |
| Low | Navigation highlighted two items in the admin area; plurals in the transcript header | 12, 10 |

No critical or high defects are open in the automated scope.

## Open acceptance checks (blocked)

| Criterion | Blocked on |
| --- | --- |
| Every required cell of the device and meeting-app matrix | Test laptops (low and mid-range Windows, a Mac, a Bluetooth headset) and meeting accounts |
| Crash-free sessions at 99% or better over 7 days of internal use | Internal users running signed builds (milestone 17); the measure is in place |
| Hardware coverage | The same test laptops |
