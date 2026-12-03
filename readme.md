# Interviewly

Desktop and web interview assistant for job seekers in Pakistan: preparation, mock interviews and a live assistant that hears the interviewer and suggests answers. Working name until the trademark check.

**Status (3 Dec 2026):** milestones 1–3 (research, architecture, design) done; milestone 4 (proof of concept) built and tested with fake providers, waiting for real API keys to measure the go/no-go targets.

## What's in this repository

| Path | What |
| --- | --- |
| `AI Interview Assistant — Research & Development Plan.md` | The approved plan: market, stack, costs, pricing, roadmap, risks, decisions |
| `docs/milestone-1/` | Evaluation set (240 utterances), provider shortlist, accent recording plan, payment and legal briefs, screen-share test plan |
| `docs/milestone-2/` | Database schema (Prisma), REST contract (OpenAPI), WebSocket protocol, architecture decisions, threat model |
| `docs/milestone-3/` | Design tokens and 18 mockup pages (open `docs/milestone-3/prototype/index.html`) |
| `docs/milestone-4/` | Proof-of-concept report and the go/no-go gate |
| `poc/` | Proof-of-concept code: relay, speech and model providers, question detection, Electron overlay, benchmarks, tests |
| `docs/archive/`, `docs/interviewly-plan.md` | Earlier plan versions, kept for reference |

## Handoff for the backend developer

### 1. Run the proof of concept

Requires Node 23.6 or later.

```bash
cd poc
npm install
npm test                 # 18 tests should pass
npm run relay            # terminal 1
npm run desktop          # terminal 2: the overlay app
```

Everything runs offline with fake providers until you add keys.

### 2. Add API keys

Create the accounts under the company, set monthly spend limits, and keep keys in a password manager. **Never commit keys or paste them into chat or tickets.** `.env` files are ignored by git.

```bash
cd poc
cp .env.example .env     # then fill in .env
```

| Variable | Provider | Notes |
| --- | --- | --- |
| `STT_PROVIDER` | `soniox`, `deepgram` or `fake` | Speech-to-text used by the relay |
| `SONIOX_API_KEY` | [Soniox](https://soniox.com) | Lead candidate. Default limit is 10 concurrent streams; request a higher limit (about 50 for testing) |
| `DEEPGRAM_API_KEY` | [Deepgram](https://deepgram.com) | Fallback; USD 200 free credit |
| `LLM_PROVIDER` | `openai-compatible` or `fake` | Answer model |
| `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL` | OpenAI, Groq, Cerebras, DeepSeek, or Google's OpenAI-compatible endpoint | Use the lowest reasoning setting for live answers |
| `LLM_CLASSIFIER_MODEL` | Same provider | Small, fast model for unclear utterances |
| `LLM_BENCH` | Several | Candidates for the model bake-off; format in `.env.example` |

The Soniox and Deepgram adapters (`poc/relay/stt.ts`) follow the vendors' published WebSocket protocols but have **not yet run against the live services**. Expect small fixes on first contact.

### 3. Finish milestone 4 measurements

Run from Pakistan, against a relay in an EU region, and record results in `docs/milestone-4/README.md`:

| Command | Target |
| --- | --- |
| `npm run bench:llm` | Fast model first token under 700 ms median; compare answer quality |
| `npm run bench:pipeline` (real providers) | First words within 1.8 s median of the question ending |
| `npm run bench:detect` (with the classifier model) | At least 90% of questions detected, at most 10% false triggers, on `poc/fixtures/detector-holdout.csv` |
| `npm run bench:wer -- <dir>` | Speech error rate at or below 12% on the accent recordings |

Stop and report if a target is missed; the product owner decides go or no-go.

### 4. Then milestone 5 (backend foundation)

Build from `docs/milestone-2/`: NestJS modular monolith, PostgreSQL 16 with pgvector, Redis, the OpenAPI contract and WebSocket protocol, single-use WebSocket tickets, and the speech relay with server-side question detection and answer limits. Provider keys stay on the server only; the desktop app never holds them.

## Not in this repository

API keys, accent recordings (personal data), company documents, signing certificates.
