# Milestone 8: AI integration

Status: built and tested (4 Dec 2026). Measured on one real model (Gemini Flash-Lite, free tier) with fictional data. The full bake-off across providers still needs paid API keys (see the end of this document).

## What was built

| Part | Where |
| --- | --- |
| Provider adapters: Anthropic (official SDK), OpenAI-compatible (OpenAI, Gemini, Groq, Cerebras), offline fake | `apps/api/src/ai/providers/` |
| Router: routes from the database, fallback, first-token deadline, logging of every attempt with cost | `apps/api/src/ai/router.ts` |
| Routing table `ai_routes`, seeded from the milestone 1 shortlist; `ai_requests.cost_usd` may now be null | `prisma/migrations/*_ai_routes`, `*_ai_cost_unknown` |
| Prompts: live answer, question classifier, resume and job extraction | `apps/api/src/ai/prompts.ts` |
| Resume and job pipeline: encrypted text, structured summary, passages with embeddings (pgvector), retrieval | `apps/api/src/documents/` |
| Answer context and streaming, second-stage classifier | `apps/api/src/ai/answer.service.ts` |
| Classifier wired into live sessions: `question.uncertain` is followed by `question.detected` with `classifiedBy: "model"` when the model says yes | `apps/api/src/realtime/live-session.ts` |
| Evaluation harness and 20 fictional resumes with known facts | `apps/api/eval/` (`npm run eval -w @interviewly/api -- --routes ...`) |

New endpoints:
- `POST /v1/documents` (pasted text), `GET /v1/documents`, `GET /v1/documents/:id` (with summary), `POST /v1/documents/:id/reprocess`, `DELETE /v1/documents/:id`.
- `POST /v1/sessions` now accepts `resumeId` and `jobId`; ownership and document type are checked.

## How routing works

- **Route lists:** each purpose (answer, classify, document parsing, embeddings) and tier (fast, strong) has an ordered list of routes in `ai_routes`. A route is skipped while its provider has no API key.
- **First-token deadline:** the router waits for the first token up to the route's `first_token_timeout_ms` (3 s for answers, 1.5 s for the classifier). An error or a missed deadline moves to the next route at once.
- **After the first token, the route is fixed:** a later failure is reported, not silently restarted elsewhere, because part of the answer is already on screen.
- **JSON tasks:** `complete()` also moves on when the reply is not valid JSON.
- **Logging:** every attempt is written to `ai_requests` with status (`OK`, `FALLBACK`, `ERROR`, `CANCELED`), tokens, cached tokens, latency, time to first token and cost. Cost stays null when the route's price has not been confirmed. Only Anthropic prices are filled in (from Anthropic's published list); the others must be confirmed from each provider's price page before launch.

## Anthropic specifics

- **Prompt caching:** the system prompt is split into a stable part and a per-request part. The stable part (rules, profile, job) carries a prompt-cache marker and stays byte-identical across a session; questions go in the user message.
- **Thinking kept off for speed:** Haiku 5.5 runs with thinking disabled at low effort. Sonnet 5.5 rejects "disabled", so it uses `between_tools` at low effort.
- **No sampling parameters:** current models reject non-default values.
- **Refusal fallback:** Sonnet 5.5 requests opt into Anthropic's server-side refusal fallback, using automatic routing and the `server-side-fallback-2026-07-01` beta. A refusal that is not rescued counts as a provider error, so the router tries the next route. Haiku 5.5 has no server-side fallback, so the router alone handles it.
- **Retries:** SDK retries are off, because retrying is the router's job.

## Results

| Check | Result | Target (plan section 15) |
| --- | --- | --- |
| API tests | 69 of 69 pass (adds router, adapters, documents and AI end to end, live-session classifier) | |
| Fallback after a provider error | Next route immediately; under 0.5 s in the test | Within 2 s |
| Fallback after a provider that never answers | 1.5 to 2.0 s with a 1.5 s first-token deadline | Within 2 s |
| Resume summaries on 20 fictional resumes, Gemini Flash-Lite | 16 of 16 answered resumes fully correct (name, both employers, both roles, all skills, school, both figures). 4 got no answer: three HTTP 503 responses and one network error | Correct on 20 sample resumes |
| Question detection on the holdout, rules plus Gemini classifier | Recall 80% to 92%; false triggers unchanged at 13%; classifier p50 2.1 s | 90% (milestone 7 target) |
| Live answers, Gemini Flash-Lite, 10 questions | Format correct 10 of 10; first token p50 2.7 s, p95 6.0 s; median 75 words; profile facts used in 6 of 10 | First words in 1.5 s median (milestone 9) |

The report is in [bakeoff-gemini-free-tier.md](bakeoff-gemini-free-tier.md). It was run from a development Mac in Pakistan over a mobile hotspot, on Google's free tier. Free-tier latency and availability are not representative of a paid account or of a server in the EU region. The 503 errors show why fallback routes are needed.

## Choices made

- **Pasted text only for now.** PDF and Word upload with text extraction comes with the web upload screen in milestone 10, so file handling and its security checks are built and tested together.
- **Summaries are encrypted** inside the JSON column, like the document text and passages (decision record 9).
- **Retrieval with a deterministic fallback.** The three resume passages most similar to the question go into the answer prompt. Without an embedding provider, answers still use the profile summary.
- **The document pipeline runs in the API process** with a concurrency of 2. Milestone 9 moves it to a BullMQ worker once Redis is in place.
- **Strong tier for coding and system design** only when `allowStrong` is set. Plan rules (Premium) arrive with payments in milestone 11.
- **Tests never call real providers.** The test setup blanks all provider keys, because a developer's shell may have them set (this one had `OPENAI_API_KEY`).

## Open acceptance checks (blocked)

| Criterion | Blocked on |
| --- | --- |
| Bake-off report choosing models across providers | Paid keys for Anthropic, OpenAI, Google (paid tier) and Groq or Cerebras; runs from the EU server and from Pakistan; the 100-question set (`--n 100`) |
| Fallback within 2 s between real providers | Two paid providers per tier |
| Prices for non-Anthropic routes | Confirming from each provider's price page, then updating `ai_routes` |
| Summaries correct on 20 resumes with zero provider errors | A paid account. The free tier returned 503 on 3 of 20 |
