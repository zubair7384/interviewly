# Architecture decision records

Each record states the decision, why, and what would change it. Status: accepted on 3 December 2026 unless noted.

| # | Decision | Why | Revisit when |
| --- | --- | --- | --- |
| 1 | **Modular monolith** in NestJS (Fastify adapter): one API process and one worker process from the same code | Small team, one transaction boundary, model calls are network-bound | The speech relay or gateway needs separate scaling |
| 2 | **PostgreSQL 16+ with pgvector and citext**, Prisma 6.x pinned | One database for relational data and embeddings; mature tooling | Vector search exceeds about 5 million chunks |
| 3 | **Redis** for session state, rate limits, usage counters and BullMQ jobs | Shared fast state across two API hosts | Never removed; may become managed Redis at scale |
| 4 | **Electron** desktop app with a utility process for audio | Built-in loopback audio and content protection; TypeScript only | Memory above 450 MB or capture failures above 3% |
| 5 | **Cloud speech through a backend relay** (Soniox first, Deepgram fallback) in the MVP | Keys and metering stay on the server; no metering bypass; failover in one place | Relay bandwidth or latency is a problem; on-device speech in Phase 2 |
| 6 | **Question detection on the server** | Prevents a modified client from triggering unlimited model calls; one place to tune | Phase 2 on-device speech, where the client sends text |
| 7 | **AI provider interface with a database-held routing table** | Change models without a release; fallbacks per tier | Never; providers change often |
| 8 | **Hour balance as an append-only ledger** | Auditable, idempotent, supports rollover and expiry | None expected |
| 9 | **Application-level envelope encryption** for resumes, transcripts, answers, instructions and reports | Protects content even if a database copy leaks | Move keys to a dedicated KMS at scale |
| 10 | **Hosted checkout only**, Safepay first, behind a payment adapter | No card data on our servers; can add providers later | International launch |
| 11 | **JWT access tokens (15 min) and rotating refresh tokens**, desktop sign-in through the browser with PKCE | Standard, no per-user auth fees, keeps passwords out of the desktop app | Enterprise single sign-on is needed |
| 12 | **Screen-share protection** set on the overlay before it first appears; status shown to the user | Your decision of 3 December 2026; only Windows is reliable | Apple or Microsoft change capture behaviour |
| 13 | **EU hosting region** first, two Docker hosts, managed PostgreSQL | Close to Pakistan's main routes and Europe | Latency from Pakistan misses targets in milestone 4 |
| 14 | **pnpm workspace with Turborepo**; apps `api`, `web`, `desktop`; packages `contracts`, `ui`, `config` | Shared types for REST and WebSocket contracts | None expected |
| 15 | **Contracts first:** `openapi.yaml` and the WebSocket protocol are the source; Zod schemas and the typed client are generated from them or kept in sync by tests | Front end, desktop and backend work in parallel | None expected |
| 16 | **RFC 9457 problem responses** with stable error codes | Consistent errors across clients | None expected |

## Repository layout (created in milestone 5)

```
interviewly/
  apps/
    api/          NestJS: HTTP and WebSocket
    worker/       same modules, job processors only (or a second entry point in api)
    web/          Next.js: site, dashboard, admin
    desktop/      Electron: main, preload, renderer, utility
  packages/
    contracts/    OpenAPI, WebSocket schemas, generated types
    ui/           shadcn-based components and design tokens
    config/       ESLint, TypeScript, environment schema
  prisma/         schema.prisma and migrations
  docs/           plan, milestone files, decision records
```

Scaffolding the repository and installing packages are deferred to milestone 5, when development starts. Nothing in milestone 2 needs them.
