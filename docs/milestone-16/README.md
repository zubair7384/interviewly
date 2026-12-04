# Milestone 16: security testing

Status: internal security work done and tested (4 Dec 2026). Data export and deletion are verified. The external penetration test, the lawyer's privacy review and the processor agreements are blocked (see the end of this document).

## What was built or fixed

| Area | Change |
| --- | --- |
| **Account deletion (fixed)** | Deletion only closed the account: content stayed and the code comment promised a background job that did not exist. It now removes resumes, job descriptions, transcripts, answers, reports, custom instructions, the two-factor secret, devices and tokens at once. The account row is anonymised so the email can be used again. Payments, subscriptions, the hour ledger and the audit log are kept for accounting, attached to the anonymised account. A live session ends and an active plan is canceled. Staff deletion uses the same code. |
| **Data export** | `GET /v1/me/export` returns everything held about the user, decrypted, as a JSON file (3 per hour). Settings has "Download my data first" next to account deletion. |
| **Retention** | An hourly sweep stamps each finished session with its retention date (from the user's setting: 0, 7, 30 or 90 days, 30 by default) and removes transcripts, answers and reports after it. It runs on one instance at a time with the Redis lock. |
| **Security tests** | A new suite checks: access control over every resource type, token tampering (role change, `alg: none`, expired, wrong key), the sign-in rate limit, export contents, deletion, retention and headers. |
| **Dependency audit** | Web and desktop: 0 findings. API: 2 moderate findings in an unused code path (details in the checklist); accepted until the Anthropic SDK updates. |
| **Secret scan** | The full git history was searched for API key patterns and `.env` files: none found. |

## Documents

- [Hardening checklist](hardening-checklist.md): every control, its status and the test that proves it. This is the brief for the penetration test.
- [Threat model](../milestone-2/threat-model.md) from milestone 2 still applies. Controls added since then are listed in the checklist.

## Results

| Check | Result | Target (plan section 15) |
| --- | --- | --- |
| API tests | 131 of 131 pass, including the new security and privacy suite; `npm run qa`: 11 of 11 checks pass | |
| Data export and deletion | Verified by API tests and a browser test (download the file, then delete the account) | Data export and deletion verified |
| Open findings from internal review | No high findings. One low (CSP nonces) and one accepted moderate dependency advisory, both documented with reasons | No open high-severity findings |

## Open items

| Item | Status |
| --- | --- |
| CSP nonces for scripts | Low. Needs every page rendered per request; reconsider after the penetration test |
| Electron fuses, signing, notarisation | Milestone 17 (needs certificates) |

## Blocked

| Criterion | Blocked on |
| --- | --- |
| External penetration test with no open high findings | Vendor selection and budget |
| Privacy review, published terms and privacy policy | Lawyer |
| Data processing agreements with speech, model, payment and hosting providers | Provider accounts and the lawyer |
