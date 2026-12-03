# Threat model (MVP)

**Assets:** resumes, transcripts, answers, payment status, provider API keys, admin access, signing keys, the hour ledger.
**Trust boundaries:** desktop app ↔ backend; browser ↔ backend; backend ↔ AI and speech providers; payment provider webhooks ↔ backend; admins ↔ admin area.

| # | Threat | Where | Mitigation | Milestone |
| --- | --- | --- | --- | --- |
| 1 | Stolen provider keys | Desktop, repository | Keys only on the server, in a secret store; secret scanning in CI | 5 |
| 2 | Modified desktop app runs up AI or speech cost | Desktop → backend | Server-side question detection, answer limits per session, metering on the server, one active session | 7, 9 |
| 3 | Fake payment confirmation | Webhooks | Signature check, unique event IDs, server-side confirmation call, access granted only from webhooks | 11 |
| 4 | Account takeover | Auth | Argon2id, rate limits, refresh-token reuse detection, email verification, admin MFA | 5 |
| 5 | Account sharing | Sessions | Two devices, one active session, anomaly alerts | 9, 12 |
| 6 | Prompt injection from resumes, job descriptions, transcripts or screenshots | AI router | Untrusted content delimited; no tools with side effects; length caps; injection test set in CI | 8 |
| 7 | Data leak from a database copy | Database, backups | Envelope encryption of content fields; encrypted backups; least-privilege database users | 5 |
| 8 | Admin misuse of transcripts | Admin area | Metadata by default; reason required and audited for transcript access | 12 |
| 9 | Electron renderer compromise | Desktop | Context isolation, sandbox, no Node in renderers, strict CSP, typed IPC allow-list, sender checks, no remote code; test the unvalidated `postMessage` class reported in a competitor | 6, 16 |
| 10 | Malicious update | Desktop updater | Signed builds, checksum in release manifest, HTTPS only, staged rollout | 6, 17 |
| 11 | Malicious upload | Documents | Type and size checks, isolated parsing, malware scan, no execution | 8 |
| 12 | Provider retains or trains on data | Providers | Contracts that forbid training, zero retention where offered, sub-processor list | 1, 16 |
| 13 | Denial of service on WebSocket gateway | Gateway | Ticket-only connections, per-IP and per-account limits, Cloudflare in front | 9, 15 |
| 14 | Screen-share status lies to the user | Desktop | Status shown only from real checks; Windows self-test; "May be visible" on macOS | 6, 14 |
| 15 | Deletion incomplete | All stores | Deletion job covers database, vectors, object storage; backups expire within 30 days | 10, 16 |

Review this model again at milestone 16 (security testing) and give it to the external penetration tester.
