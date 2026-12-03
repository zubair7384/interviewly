# Milestone 2: Architecture and database design

**Started:** 3 December 2026. **Planned:** weeks 1–3, 80 hours, PKR 259,000.

| Deliverable | File | Status |
| --- | --- | --- |
| Database schema (Prisma, PostgreSQL + pgvector) | [schema.prisma](schema.prisma) | Draft complete. Relations checked by hand; automated `prisma validate` and a migration test are pending because the package registry was unreachable from this machine's sandbox |
| REST contract (OpenAPI 3.1, 50 paths) | [openapi.yaml](openapi.yaml) | Draft complete; parses, and every internal reference resolves |
| Real-time protocol | [websocket-protocol.md](websocket-protocol.md) | Draft complete |
| Architecture decisions and repository layout | [decision-records.md](decision-records.md) | 16 decisions accepted |
| Threat model | [threat-model.md](threat-model.md) | Draft complete |

## Changes from the plan made while designing

- `UserSettings.hideFromScreenShare` (default on) and a `privacy.status` event support the screen-share decision.
- `POST /sessions/{id}/ticket` added, so the desktop app can reconnect without creating a new session.
- `question.retracted` added, so speculative answers can be cancelled cleanly.
- `GET /admin/sessions/{id}/transcript` requires a reason, matching the audit rule in plan section 12.

## Acceptance criteria (plan section 15)

- [ ] Schema migrates cleanly: run `prisma validate` and `prisma migrate dev` against PostgreSQL 16 with pgvector when milestone 5 sets up the repository.
- [ ] Contracts signed off by the backend, desktop and front-end leads. Until the team is hired, your review stands in for this.
