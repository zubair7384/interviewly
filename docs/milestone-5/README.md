# Milestone 5: Backend foundation

**Done 3 December 2026.** Code in `apps/api`, shared schemas in `packages/contracts`, database in `prisma/`.

## What was built

| Module | Contents |
| --- | --- |
| Platform | Validated configuration (refuses weak secrets), PostgreSQL via Prisma, RFC 9457 problem responses with stable codes, audit log, development mailer, AES-256-GCM field encryption, HS256 tokens, health and readiness checks, security headers, rate limits |
| Auth | Register (argon2id), email verification, login without revealing whether an account exists, rotating refresh tokens with reuse detection, logout, forgot and reset password (signs out every session), desktop sign-in with PKCE and a two-device limit |
| Users | Profile read and update, settings (custom instructions stored encrypted), device list and sign-out, account deletion (closes the account now; the hard-delete job comes in milestone 10) |
| Database | Full schema from milestone 2 plus `email_tokens` and `desktop_auth_codes`; first migration with citext and pgvector |
| Delivery | Dockerfile for the API, `docker-compose.yml` for local PostgreSQL and Redis, GitHub Actions CI (API tests against PostgreSQL, proof-of-concept tests) |

## Acceptance (plan section 15)

| Criterion | Result |
| --- | --- |
| Sign-up to desktop sign-in works end to end | Passing: register, verify email, log in, approve a desktop request, exchange the code with the PKCE verifier, use device-bound tokens |
| Auth services have unit tests | 8 unit tests (tokens, encryption, PKCE against the RFC 7636 example, configuration) and 13 end-to-end tests against PostgreSQL: **21 of 21 pass** |
| Staging and production environments | Dockerfile and CI written; **not yet run**: the Docker image has not been built, CI has not run on GitHub, and no hosting exists (needs your hosting account) |

## Run it

```bash
npm install
docker compose up -d postgres
cp apps/api/.env.example apps/api/.env      # fill JWT_SECRET and DATA_KEY (commands in the file)
npm run db:migrate
npm run build -w @interviewly/contracts
npm run dev -w @interviewly/api             # http://127.0.0.1:3000
npm test -w @interviewly/api                # needs the interviewly_test database
```

## Choices made while building

- **Versions:** NestJS 11, Prisma 6 and TypeScript 5, pinned. The newest majors (NestJS 12, Prisma 7, TypeScript 7) changed configuration or tooling in ways that add risk now; upgrade them in one planned step later.
- **npm workspaces** instead of pnpm and Turborepo, to avoid installing global tools. Switching later is mechanical.
- **Rate limits are in memory** for one instance. Redis replaces this store when the API runs on several hosts (decision record 3).
- **Login does not require a verified email**, but desktop sign-in does, so people can finish onboarding on the web first.
- **Data export** is not exposed yet; it needs the background-job worker (milestone 10), and returning "202 accepted" without doing the work would be misleading.
