# Security hardening checklist (MVP)

Status of each control on 4 Dec 2026. "Tested" means an automated test checks it; the test file is named. This is the starting point for the external penetration test, not a substitute for it.

## Accounts and sessions

| Control | Status | Evidence |
| --- | --- | --- |
| Passwords hashed with argon2id (19 MiB, 2 passes); rehash on login when parameters change | Done | `auth.service.ts` |
| Same response time and message for unknown email and wrong password | Done | Dummy hash in `login()`; `e2e.auth.test.ts` |
| Email verification before the desktop app or purchases | Done, tested | `e2e.auth.test.ts`, `e2e.billing.test.ts` |
| Access tokens 15 minutes, HS256 only; `alg: none`, other algorithms, other keys, tampering and expiry refused | Done, tested | `unit.crypto.test.ts`, `e2e.security.test.ts` |
| Refresh tokens rotate; reuse revokes the whole family | Done, tested | `e2e.auth.test.ts`, desktop `auth-client.test.mjs` |
| Desktop sign-in through the browser with PKCE (S256), state check, one-time code | Done, tested | desktop `auth-client.test.mjs`, web `flows.spec.ts` |
| Two devices per account; devices can be signed out by the user or support | Done, tested | `e2e.auth.test.ts`, `e2e.admin.test.ts` |
| Two-factor sign-in (TOTP) mandatory for staff; staff routes need a two-factor token | Done, tested | `e2e.admin.test.ts`, `admin.spec.ts` |
| Rate limits per address on sign-in, sign-up, reset and globally; real client address behind trusted proxies only | Done, tested | `e2e.security.test.ts` (sign-in limit), `TRUST_PROXY` |

## Data protection

| Control | Status | Evidence |
| --- | --- | --- |
| Resumes, job descriptions, summaries, passages, transcripts, answers, reports and custom instructions encrypted per field (AES-256-GCM) | Done, tested | `e2e.realtime`, `e2e.documents-ai`, `e2e.mock` (ciphertext checked) |
| Audio never stored | Done | Audio is relayed to the speech provider only |
| Every resource scoped to its owner (sessions, transcripts, documents, mock interviews, payments, devices) | Done, tested | `e2e.security.test.ts` (one test over every resource type) |
| Data export of everything held about a user | Done, tested | `GET /v1/me/export`; `e2e.security.test.ts`, web "Download my data" |
| Account deletion removes content at once; accounting records kept anonymised; email reusable | Done, tested | `e2e.security.test.ts` |
| Retention: transcripts removed after 0, 7, 30 (default) or 90 days | Done, tested | `privacy.service.ts` hourly sweep; `e2e.security.test.ts` |
| Staff read transcripts only with a reason, audited | Done, tested | `e2e.admin.test.ts` |
| Telemetry cannot carry free text (closed event list, short flat properties) | Done, tested | `e2e.telemetry.test.ts` |
| Secrets only in environment variables; none in the repository or its history | Done, checked | History scanned for API key patterns and `.env` files: none found (4 Dec 2026) |

## Web and API surface

| Control | Status | Evidence |
| --- | --- | --- |
| Tokens in httpOnly, SameSite=Lax cookies; never visible to page scripts | Done, tested | `flows.spec.ts` |
| Server actions protected against cross-site posts (Origin check); `next` redirect limited to same-site paths | Done | Next.js server actions; `safeNext()` |
| Security headers: CSP with `frame-ancestors 'none'`, nosniff, X-Frame-Options, Referrer-Policy, Permissions-Policy; no framework banner | Done, tested | `flows.spec.ts`, `e2e.security.test.ts` |
| CSP without `'unsafe-inline'` for scripts (nonces) | **Open (low)** | Needs per-request nonces in Next.js, which makes every page dynamic. Accepted until the penetration test: no user-supplied HTML is ever rendered, and React escapes all text |
| Request validation with strict schemas on every body; unknown fields refused | Done, tested | zod `.strict()` schemas; validation tests in each suite |
| File uploads: 5 MB, type from content, parsing in a separate process with memory and time limits, originals not stored | Done, tested | `e2e.upload.test.ts` |
| Payment webhooks: signature over the raw body, 5-minute freshness, stored once, confirmed with the gateway | Done, tested | `e2e.billing.test.ts` |
| Real-time socket: single-use 60-second tickets; one live session per account; audio rate limit; 64 KB message cap | Done, tested | `e2e.realtime.test.ts` |
| Model prompts treat resume, job and transcript text as data, not instructions | Done | `prompts.ts` |
| Spend protection: per-session answer limit, admin kill switch for answers | Done, tested | `unit.live-session.test.ts`, `e2e.admin.test.ts` |

## Desktop app

| Control | Status | Evidence |
| --- | --- | --- |
| Context isolation, sandboxed renderers, no Node in renderers, typed preload bridge, IPC sender check | Done | `main.ts`, `preload.ts` |
| Navigation and new windows blocked; strict CSP per page | Done | `main.ts`, renderer HTML |
| Refresh token in the OS keychain (safeStorage); access token in memory only | Done | `secure-store.ts` |
| Electron fuses (disable `RunAsNode`, enable cookie encryption, ASAR integrity), code signing and notarisation | **Open** | Milestone 17 packaging; blocked on certificates |

## Dependencies

| Control | Status | Evidence |
| --- | --- | --- |
| Production dependency audit | Web 0, desktop 0. API: 2 moderate (GHSA-x3ff-w252-2g7j, Ed25519 signature malleability in `@stablelib/ed25519`, pulled in by the Anthropic SDK's webhook helper) | We never verify Ed25519 signatures with it, so the code path is unused. Forcing the fixed major version left the dependency tree broken, so it is **accepted** until the SDK updates. Fixed earlier: `ws` GHSA-37g9-w4hg-h9qr (milestone 7) |
| Versions pinned exactly; new versions only when at least two weeks old | Done | `package.json` files |

## Blocked items

| Item | Blocked on |
| --- | --- |
| External penetration test (plan section 15, milestone 16) | Choosing and paying a vendor; this checklist and the threat model are the brief |
| Privacy review, terms of use, privacy policy, data processing agreements with providers | Lawyer review (brief in `docs/milestone-1/lawyer-brief.md`); provider accounts |
