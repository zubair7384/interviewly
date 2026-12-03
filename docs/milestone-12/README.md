# Milestone 12: administrative dashboard

Status: built and tested (4 Dec 2026). Support resolves the ten most likely tickets through the admin area, with no database access, and every admin action is logged with its actor and reason.

## What was built

| Part | Where |
| --- | --- |
| Admin API under `/v1/admin` | `apps/api/src/admin/` |
| Two-factor sign-in (TOTP, RFC 6238), mandatory for staff: setup and enable in Settings, code at sign-in, kept across token refresh | `apps/api/src/platform/totp.ts`, `auth.service.ts`, `users.controller.ts`, migration `*_refresh_mfa` |
| Feature flags: answer kill switch, automatic answers, sign-ups open, notice banner | `apps/api/src/flags/flags.service.ts` |
| Coupons at checkout: percent off, amount off, bonus minutes; limits per coupon and per user; plan restrictions; refunds also take back bonus minutes | `apps/api/src/billing/billing.service.ts` |
| Desktop update manifest with staged rollout by install bucket and a forced minimum version (`GET /v1/releases/latest`); public notice (`GET /v1/status`) | `apps/api/src/releases/` |
| Admin web area: overview, users, user detail with support actions, payments and webhook replay, coupons, AI routing, feature flags, releases, audit log | `apps/web/app/admin/` |
| Web sign-in asks for the two-factor code when needed; Settings has two-factor setup | `apps/web/app/(auth)/signin/form.tsx`, `apps/web/app/app/settings/forms.tsx` |

## Who can do what

| | Support | Admin |
| --- | --- | --- |
| Overview, costs, user search and detail, audit log | Yes | Yes |
| Resend the confirmation or password-reset email | Yes | Yes |
| Give or take time | Up to 2 hours | Up to 100 hours |
| Sign out a device, suspend or unsuspend, cancel a plan | Yes | Yes |
| Read a transcript (reason required, audited) | Yes | Yes |
| Refunds outside the self-service window, webhook replay, payments list | No | Yes |
| Delete an account | No | Yes |
| Coupons, AI routing, feature flags, releases | No | Yes |

All staff routes need a token from a two-factor sign-in. A password-only sign-in, or a desktop token, is refused with `MFA_REQUIRED`. Staff cannot switch two-factor off. User detail shows session metadata only; opening a transcript needs a reason and writes `admin.transcript_viewed` (plan section 12).

## The ten most likely tickets, as tested

| # | Ticket | How support resolves it |
| --- | --- | --- |
| 1 | "I never got the confirmation email" | Find the user, resend the confirmation email |
| 2 | "I forgot my password and the email did not arrive" | Send a password reset email |
| 3 | "I paid but my hours are not there" | The admin sees the webhook that did not apply (with its error) and replays it; the hours appear. Replay is idempotent |
| 4 | "I want a refund" (after the 7-day self-service window) | An admin refunds with a reason; the hours are taken back when the provider confirms |
| 5 | "My session failed and used my minutes" | Give the time back (support up to 2 hours) |
| 6 | "The app says I have too many devices" | Sign out the old device |
| 7 | Abuse or a chargeback dispute | Suspend (signs out everywhere and ends a live session), or lift the suspension |
| 8 | "Cancel my plan" by email | Cancel at the end of the period |
| 9 | "The answers were wrong in my interview" | Open the transcript with a reason (audited) |
| 10 | "Delete my account" by email | An admin deletes it; the email address is freed, content removed, the session ended |

## Results

| Check | Result | Target (plan section 15) |
| --- | --- | --- |
| API tests | 115 of 115 pass, including 17 admin tests: TOTP against the RFC test vector, two-factor gates and refresh, the ten tickets, role limits, coupons, flags, routing, releases, metrics | |
| Audit coverage | A test checks that all eleven ticket actions are in the audit log with the acting staff member and a reason of at least 5 characters | Every admin action logged |
| Browser tests | 13 of 13 pass, adding the staff journey: blocked until two-factor is on, set up two-factor from Settings, sign in with a code, add time, open a transcript, flip the kill switch, see it all in the audit log; a customer gets 404 on `/admin` | Support resolves the top ten tickets without database access |

## Changes made along the way

- **The free trial is now granted when the email is confirmed.** Before, it was granted the first time the account was used, so balances depended on which page was opened first. The idempotency key is unchanged, so it can never be granted twice.
- **Percent coupons are capped at 99%, and no coupon can take a price below Rs 100.** Free hours are given as bonus minutes or a credit grant, which stay visible in the ledger.

## Open items

| Item | Notes |
| --- | --- |
| QR code for two-factor setup | Users type the setup key into their app for now. A QR image needs a small library (milestone 16 hardening) |
| Data export for a user | Planned with the privacy review (milestone 16) |
| Live sessions across several API instances in the overview | The count is per instance until session state moves to Redis (milestone 15) |
| A first admin account | Promote an existing, verified account: `UPDATE users SET role='ADMIN' WHERE email='...'`. That person then turns on two-factor in Settings and signs in again |
