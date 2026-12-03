# Milestone 11: subscriptions and payments

Status: built and tested against a simulated payment gateway (4 Dec 2026). The 100-cycle reconciliation passes. Real money needs the Safepay merchant account and sandbox keys, which are still pending (see the end of this document).

## What was built

| Part | Where |
| --- | --- |
| Plan catalogue from plan section 9: trial, 3 h and 10 h packs, extra hour, Basic, Pro, Premium, yearly versions | Migration `*_plans_seed` |
| Hour ledger arithmetic: credit buckets, soonest-expiry-first usage, overdraft (grace), expiry, reversals | `apps/api/src/billing/ledger.ts` |
| Billing service: checkout, signed webhooks, renewals, failures, refunds, chargebacks, cancel, usage, sweeper, reconciliation | `apps/api/src/billing/billing.service.ts` |
| Payment gateway interface; simulated hosted checkout; Safepay placeholder | `apps/api/src/billing/gateways/` |
| Endpoints: `GET /v1/plans`, `GET /v1/billing/summary`, `POST /v1/billing/checkout`, `/cancel`, `/refund`, `/webhooks` | `apps/api/src/billing/billing.controller.ts` |
| Hours in live sessions: balance at start, `usage.update` every minute, warnings at 10 and 2 minutes, 10 grace minutes, end with `QUOTA`; usage written per started minute | `apps/api/src/realtime/live-session.ts` |
| Hourly sweeper | `apps/api/src/billing/billing.scheduler.ts` |
| Web: Hours and billing page (balance, where hours come from, plans, packs, extra hour, payments, refund, cancel); balance on the dashboard | `apps/web/app/app/billing/` |
| Desktop overlay: minutes left, warnings, grace notice, out-of-hours ending | `apps/desktop/src/renderer/overlay.ts` |

## Billing rules as implemented

| Rule (plan section 9) | Implementation |
| --- | --- |
| Monthly allowance written to an hour ledger; packs and extra hours add credits | Each paid period, pack or extra hour writes one credit with an expiry. Yearly plans write the monthly allowance each month. |
| Unused plan hours roll over for one month | A plan grant expires one month after the end of its month. Usage takes the soonest-expiring credit first, so rolled-over hours are used before new ones. |
| Packs valid 12 months | Pack and extra-hour credits expire after 365 days. |
| Metered per second, billed per started minute | Sessions meter wall-clock time without pauses. Usage is written as whole minutes when the session ends. |
| Warnings at 10 and 2 minutes; up to 10 grace minutes | Sent in the session. Usage past the balance is written as `GRACE_USAGE` and settled from the next purchase. A session with no hours cannot start (402 `NO_HOURS`). |
| Access only from a signed webhook, confirmed server-side | The webhook signature is checked over the raw body, with a timestamp refused after 5 minutes. The gateway is asked for the payment state before anything is granted. The redirect back to the site only shows "confirming". |
| Failed payments: three retries over 7 days, then downgrade | A failure sets `PAST_DUE`. A retry that succeeds keeps the original billing date. The provider's final failure, or 7 days without payment, sets `EXPIRED`. Credits already granted stay until they expire. |
| Refund within 7 days if under 30 minutes used; no pro-rata | Checked before asking the gateway. When the refund webhook arrives, whatever is left of that payment's hours is taken back and the plan ends. |
| One-click cancel; access to the end of the period | Canceled at the provider; the plan ends at period end. |
| Automatic block after a chargeback | A dispute takes back the hours and suspends the account. |
| 20 free minutes, once | Granted once per account after the email is confirmed (idempotency key `trial:<user>`). The per-device and per-phone limits arrive with phone verification. |

**Correctness safeguards:**
- Every ledger write has an idempotency key.
- Every webhook is stored once by provider event id.
- Writes for one user are serialised with a transaction-scoped Postgres advisory lock.
- The balance is always the plain sum of the ledger once expiries are written.

## Results

| Check | Result | Target (plan section 15) |
| --- | --- | --- |
| 100 simulated billing cycles (5 customers × 20 months): 64 renewals, 24 failures (13 delivered out of order), 30 duplicate webhook deliveries, 16 packs, 6 cancellations, 6 returning customers, 300 sessions | `reconcile()` finds no problems for any customer; every paid payment granted exactly once; balance equals the ledger sum | No drift across 100 simulated cycles |
| API tests | 98 of 98 pass (ledger maths, gateway signatures, duplicates, stale webhooks, renewals, retries, rollover and expiry, yearly grants, refunds, refund refusals, chargeback, trial, usage and grace, 402 without hours) | |
| In-session hours (unit test with a fake clock) | Warnings at 600 s and 120 s, grace notice at 0, session ends with `QUOTA` after 10 grace minutes | |
| Browser tests | 11 of 11 pass, adding: buy a pack on the hosted page, hours appear after the webhook, request a refund; a declined card charges nothing; subscribe to Pro and cancel | |
| 60-minute soak and 200-question latency benchmark | Pass | |

## Choices made

- **A simulated gateway, not guesses about Safepay's API.**
  - The simulated gateway behaves like a real hosted checkout: its own page, signed webhooks, server-side confirmation, renewals, retries, refunds and disputes. It refuses to run in production.
  - The Safepay adapter is an explicit placeholder that lists what to implement from the sandbox documentation. The billing service does not change when it is filled in.
- **Payments by the simulated gateway are stored as provider `MANUAL`.** This avoids a schema change for a provider that will never exist in production.
- **Automatic answers past the limit send one notice per hour.** The soak test showed that automatic answers past the 90-per-hour limit would otherwise send an error per question. Manual requests are still told every time.
- **Billing is per started minute, not per 15-second step.** The session's `billableSeconds` now follows the plan's billing rule.
- **Coupons wait for milestone 12.** The tables exist; creating and redeeming coupons comes with the admin dashboard, where they are managed.
- **The sweeper is idempotent and runs hourly in each API instance.** Milestone 15 moves it to a BullMQ repeatable job.

## Open acceptance checks (blocked)

| Item | Blocked on |
| --- | --- |
| Real purchases, renewals and refunds | Safepay merchant approval (company documents) and sandbox keys; then the adapter, its webhook signature format and a sandbox run of the same reconciliation |
| Wallet customers (30-day pass and reminders at 3 days and 1 day) | Safepay's recurring support for wallets, confirmed in the sandbox |
| International payments | Creem, Paddle or Polar approval (plan section 9) |
