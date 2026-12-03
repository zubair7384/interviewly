# AI Interview Assistant — Research & Development Plan

Nov 24, 2026 · @John

## 2. Market and competitor analysis

Live interview copilots sell for USD 20–150 a month, or USD 2–38 per interview hour on credits, and the most common complaints are lag, misheard questions and billing. That leaves room for a product that is faster, honest about limits and priced for Pakistan. All PKR figures use PKR 280 per USD (open-market selling rate, 18 Nov 2026).

### Pricing and platforms

| Product | Monthly (USD) | Monthly (PKR) | Annual, per month | Pay-as-you-go | Free tier | Platforms |
| --- | --- | --- | --- | --- | --- | --- |
| [Cluely](https://ophyai.com/blog/career-advice/ai-interview-copilot-pricing-comparison) | 19.99 Pro; 149.99 with screen-share hiding | 5,600; 42,000 | 11.99; 44.99 | None | Limited daily responses | macOS, Windows 11, iPhone |
| [Parakeet AI](https://ophyai.com/blog/career-advice/ai-interview-copilot-pricing-comparison) | 149.90 unlimited; 78 weekly | 41,970 | 49.99 | 1 credit (about 1 hour) USD 38; 15 for USD 177 | 10 sessions of 10 min | Windows, macOS, Chrome |
| [Final Round AI](https://www.finalroundai.com/blog/final-round-ai-pricing) | 90 on its own page (Jul 2026); 150 seen by a third party (Sep 2026) | 25,200–42,000 | 25 (USD 300 upfront) | None | One 10-min trial | macOS, Windows |
| LockedIn AI | 54.99 promo (109.98 list); 119.99 Professional | 15,400–33,600 | Not published | Credit plan 69.99 | 5-min sessions, 60 min a day | Windows, macOS, web, iOS, Android, Chrome |
| Verve AI | 44.99 Standard; 84.99 Pro | 12,600; 23,800 | 16.99; 34.99 | None | Three 15-min sessions | macOS, Windows, browser |
| Sensei AI | 89 | 24,920 | 24 | None | 10–15 min sessions | Web (Chrome) |
| CoPilot Interview | 14.99–49.99 | 4,200–14,000 | 199.99 a year, 30 sessions a month | 1 hr USD 5.99; 5 hrs 19.99; 15 hrs 34.99 | 10-min sessions, 2 a day | Windows 10+, macOS 12+ |
| AceRound AI | 39.90 for a 30-day pass | 11,170 | No subscription | 60 min USD 9.90; 600 min 59.90 | 30 min | Windows, macOS, browser |
| LinkJob AI | 99.99 | 28,000 | 29.99 | Lifetime 999.99 | 30-min trial | macOS, Windows, Linux |
| [Interview Coder](https://www.interviewcoder.co/blog/parakeet-ai-review) | 299 | 83,720 | Lifetime 799 | None | Free tier | Windows, macOS |

Rows without their own link come from the [OphyAI comparison of 11 tools](https://ophyai.com/blog/career-advice/ai-interview-copilot-pricing-comparison), checked on 29 Sep 2026. OphyAI and Interview Coder are competitors, so confirm at each vendor's checkout before quoting these prices.

"Interview Buddy" in your brief is ambiguous. The products I found under that name are a practice-and-feedback tool and a human mock-interview service, not a live copilot. Send the URL if you meant a different one.

### What the products do

| Capability | Cluely | Parakeet AI | Final Round AI |
| --- | --- | --- | --- |
| Live answers from call audio | Yes | Yes | Yes |
| Resume or document context | File upload, custom instructions | Document upload | Resume, job description, sample answers |
| Coding interview help | General screen assistant | Yes | Yes, from screen captures |
| Mock interviews | No | One 10-min mock on free tier | Yes, with feedback |
| Post-interview report | Meeting notes | Not verified | Transcripts, scores, speech clarity |
| Languages | Not verified | Not verified | 91 claimed |
| Screen-share hiding | USD 149.99 tier only | Claimed; needs manual Zoom setting | Higher tiers only |

### Complaints and gaps

- **Lag.** A Business Insider hands-on test [reported by eesel](https://www.eesel.ai/blog/cluely-reviews) found 5–10 seconds between a question and Cluely's suggestion. Cluely advertises 300 ms.
- **Misheard questions.** Trustpilot reviewers quoted in the [Interview Coder review](https://www.interviewcoder.co/blog/parakeet-ai-review) say Parakeet often fails to understand the question.
- **Mid-call failure.** One Parakeet user reported the tool freezing when credit ran out during a live interview.
- **Billing.** Hard cancellation, refused refunds and prices hidden until sign-up recur across Cluely, Parakeet and Final Round AI reviews.
- **Overstated stealth.** Parakeet's own FAQ admits its process shows in Task Manager. Detection vendors now target these tools by name.
- **Linux.** Only one of eleven tools ships a Linux app.
- **No local pricing.** None bill in PKR or accept JazzCash, Easypaisa or local cards.

### Technology evidence

No competitor publishes its architecture. What is verifiable: several name the models they call (GPT-5 family and Claude Sonnet on Parakeet and Cluely listings), all ship desktop apps for Windows and macOS, and most also run in a browser. Treat any claim about their stack beyond this as an assumption.

### Where we can win

1. Answer in under 2 seconds to first word, measured and shown in the app.
2. Never cut off mid-session: warn at 10 and 2 minutes, then finish the session on grace minutes.
3. Clear billing: PKR prices, local wallets, one-click cancel, hour bundles that roll over.
4. Practice-first product (mock interviews, reports) so value does not depend on live use alone.
5. Local speech-to-text option so audio never leaves the device.

## 3. Product requirements and MVP scope

The MVP is a Windows and macOS desktop assistant that hears the interview, detects each question and streams a personalised answer, plus a web dashboard, billing and a basic mock-interview mode. Everything below is technically feasible with current tools; the hard part is system-audio capture, not the AI.

### Users and goals

- **Job seeker (primary).** Uploads a resume and job description, practises with mock interviews, uses the assistant where permitted, reviews a report afterwards.
- **Admin (internal).** Manages users, plans, coupons, usage, refunds and AI spend.

### Success measures for the MVP

- First answer words on screen within 1.2 s (median) and 2.5 s (95th percentile) of the question ending.
- Question detected correctly in 90% of cases on a 200-question test set.
- Crash-free sessions above 99%.
- AI and speech cost below PKR 100 per interview hour in the worst case.

### Feature scope

Complexity: S = under 40 hours, M = 40–120 hours, L = over 120 hours.

| Feature | Phase | Complexity | How it is built |
| --- | --- | --- | --- |
| System audio and microphone capture | MVP | L | Electron loopback capture on Windows and macOS, two separate channels |
| Real-time transcription | MVP | L | On-device speech model in a sidecar process; cloud fallback |
| Speaker separation | MVP | S | By channel: system audio is the interviewer, microphone is the user |
| Automatic question detection | MVP | M | Rules plus a small local classifier on finished utterances |
| Real-time answer suggestions | MVP | M | Streamed from the backend AI router over WebSocket |
| Context-aware follow-ups | MVP | M | Rolling summary plus the last few turns in every prompt |
| Resume and CV upload | MVP | S | PDF or DOCX parsed to text, summarised once, stored encrypted |
| Job description analysis | MVP | S | Pasted text or URL, summarised into role, skills and keywords |
| Personalised answers | MVP | M | Resume and job summary sit in the cached prompt prefix |
| Behavioural answers (STAR) | MVP | S | Answer mode in the prompt, using stories extracted from the resume |
| Technical interview assistance | MVP | S | Answer mode with concise definitions, trade-offs and examples |
| Floating assistant window | MVP | M | Always-on-top, resizable, adjustable opacity and font size |
| Keyboard shortcuts | MVP | S | Global hotkeys: start, pause, ask now, clear, hide |
| Custom AI instructions | MVP | S | Per-user text appended to the system prompt, length-capped |
| Interview session history | MVP | S | Transcript and answers saved per session, user can delete |
| Post-interview feedback | MVP | M | One summary call after the session: strengths, gaps, better answers |
| Mock interviews (basic) | MVP | M | AI asks questions from the job description; user answers by voice; scored feedback |
| Subscription and usage management | MVP | L | Plans, hour bundles, metering per minute, entitlements |
| Coupons | MVP | S | Provider-side discount codes plus an internal promo table |
| Admin dashboard (basic) | MVP | M | Users, subscriptions, usage, AI spend, refunds, feature flags |
| Automatic updates | MVP | M | Signed builds, staged rollout, forced minimum version |
| Screen and coding-question analysis | Phase 2 | M | Hotkey screenshot sent to a vision-capable model, only where the user is permitted to |
| Coding interview preparation | Phase 2 | M | Practice problems with hints and complexity review |
| Multilingual support | Phase 2 | M | Cloud speech models for Urdu, Hindi, Arabic and others; answers in the chosen language |
| Multi-interviewer diarization | Phase 2 | M | Cloud diarization or a local speaker-embedding model |
| Interview preparation knowledge base | Phase 2 | M | User notes and company research in pgvector, retrieved per question |
| Referral system | Phase 2 | M | Referral codes, credit ledger, fraud checks |
| Performance reports with trends | Phase 2 | M | Scores across sessions, filler words, pace, topic coverage |
| Linux desktop app | Phase 2 | M | PipeWire or PulseAudio monitor capture; AppImage and deb |
| On-device LLM option | Future | L | Small local model for offline practice only |
| Mobile companion app | Future | L | Practice and history on phone |
| Coach and team accounts | Future | L | Career coaches and bootcamps managing several candidates |
| Self-hosted inference | Future | L | Only above roughly 30,000 interview hours a month (section 8) |

### Out of scope for the MVP

- Hiding the window from screen sharing or proctoring tools. Competitors sell this as their top tier. It is a deliberate decision for you in section 18, and I recommend against it.
- Recording and storing raw audio. The MVP keeps text only.
- Linux, mobile, team accounts.

## 4. Recommended technology stack

Keep your proposed stack with four changes: Redis is required from day one, the speech model runs in a native sidecar beside Electron, PostgreSQL carries vectors through pgvector, and the web app and admin are one Next.js project. Linux waits for Phase 2.

### Desktop: Electron, Tauri or native

| Criterion | Electron | Tauri 2 | Native (Swift + WinUI) |
| --- | --- | --- | --- |
| System audio capture | Built in on Windows and macOS through Chromium loopback | Custom Rust code per OS | Full OS APIs, most control |
| Team skills needed | TypeScript only | TypeScript plus Rust | Swift and C#, two codebases |
| Idle memory | 128–168 MB in 2026 tests | 42–142 MB in the same tests | Lowest |
| Installer size | About 85–140 MB | About 3–56 MB | Small |
| Rendering consistency | Same Chromium everywhere | Differs by OS WebView | Native |
| Updater, signing, crash tooling | Mature | Good, younger | Per platform |
| Build cost for MVP | Baseline | About 1.3× | About 2–2.5× |

Electron wins for the MVP because system audio is the riskiest feature and Electron already solves it on both target systems. The [Electron documentation](https://www.electronjs.org/docs/latest/api/desktop-capturer) covers loopback audio through `setDisplayMediaRequestHandler`, and since Electron 39 it uses Apple's CoreAudio Tap API on macOS 14.2 and later. Tauri's memory advantage is real but inconsistent across tests ([Tech Insider](https://tech-insider.org/tauri-vs-electron-desktop-app-framework-2026/), [Better Stack](https://betterstack.com/community/guides/scaling-nodejs/tauri-vs-electron-vs-deno-vs-electrobun/)), and the speech model will dominate memory either way. Revisit Tauri after launch if users complain about footprint.

### Final stack

| Layer | Choice | Why |
| --- | --- | --- |
| Desktop shell | Electron (current stable), React, TypeScript, Tailwind, shadcn/ui | As proposed |
| On-device speech | Sidecar process: sherpa-onnx or whisper.cpp with a Parakeet or Whisper model | Keeps heavy work off the UI thread; no API cost |
| Voice activity detection | Silero VAD (ONNX) | Small, accurate, MIT licence |
| Backend | NestJS on the Fastify adapter, modular monolith | As proposed; Fastify for WebSocket throughput |
| Database | PostgreSQL 16+ with pgvector, Prisma ORM | One database for relational data and embeddings; raw SQL for vector queries |
| Cache and queues | Redis with BullMQ | Session state, rate limits, usage counters, background jobs |
| Real-time | Native WebSocket gateway (`ws`), not Socket.IO | Lower overhead; simple binary frames for audio relay |
| Web and admin | One Next.js app with route groups, shared UI package | One deploy instead of two |
| Repository | pnpm workspaces with Turborepo: `desktop`, `web`, `api`, `packages/ui`, `packages/shared` | Shared types for API and WebSocket events |
| Auth | Own implementation: argon2 passwords, Google sign-in, JWT access plus rotating refresh tokens, PKCE deep link for desktop | Avoids per-user fees from hosted auth |
| File storage | Cloudflare R2 or any S3-compatible bucket | No egress fees for installers and updates |
| Hosting | Two Docker hosts in an EU region (Hetzner or DigitalOcean), managed PostgreSQL | Close to Pakistan and Europe; add a US region later |
| Email | Resend or Amazon SES | Transactional only |
| Monitoring | Sentry for errors and crashes, OpenTelemetry to Grafana Cloud | Free tiers cover the MVP |
| CI/CD | GitHub Actions with a macOS runner for notarisation | Signed builds on every release tag |

### Where I disagree with the brief

- **"Redis, if required."** It is required. WebSocket sessions, per-minute metering and rate limits need shared fast state.
- **Three operating systems.** Electron's loopback audio does not work on Linux, so Linux needs separate capture code. Ship Windows and macOS first.
- **Self-hosted LLM.** Not cost-effective at any scale you list (section 8).
- **Microservices.** Not for the MVP. A modular monolith with clear module boundaries can be split later.

## 5. System architecture and real-time pipeline

Audio never has to leave the device: capture, voice detection, transcription and question detection run locally, and only the detected question plus context goes to the backend. That keeps cost near PKR 28 per interview hour and removes the largest privacy risk.

&#91;embedded content: system architecture · desktop, backend, providers, data\]

The desktop app holds no provider keys. Every model call goes through the backend AI router, which owns prompts, context, caching, metering and the choice of model.

### Pipeline stages and latency targets

Targets are medians, measured from the moment the interviewer stops speaking.

| # | Stage | Runs on | Method | Target |
| --- | --- | --- | --- | --- |
| 1 | Audio capture | Device | 16 kHz mono, 20 ms frames, one stream per channel | 20 ms |
| 2 | Preprocessing | Device | Resample and normalise gain; noise suppression on the microphone only | under 5 ms |
| 3 | Voice activity detection | Device | Silero VAD; end of speech after 500 ms of silence, 300 ms if the text already reads as a question | 300–500 ms |
| 4 | Transcription | Device, cloud fallback | Streaming partial text while speaking; final text at end of speech | 100–250 ms |
| 5 | Speaker separation | Device | By channel | 0 ms |
| 6 | Question detection | Device | Question words, intonation punctuation, imperative patterns ("tell me about"), then a small classifier | under 30 ms |
| 7 | Context extraction | Backend | Last six turns plus rolling summary from Redis | under 10 ms |
| 8 | Resume and job retrieval | Backend | Summaries live in the cached prompt; optional top-3 chunks from pgvector | under 20 ms |
| 9 | Model first token | Provider | Fast model, reasoning off, cached prefix | 350–600 ms |
| 10 | Stream to desktop | Network | WebSocket through an EU region | 100–150 ms |
|  | **End of question to first words** |  |  | **about 1.2 s; 2.5 s at the 95th percentile** |

The model target rests on published measurements: Gemini 2.5 Flash-Lite at 0.35 s and Claude Haiku 4.5 near 0.6 s to first token in [one 2026 benchmark](https://dev.to/kunal_d6a8fea2309e1571ee7/llm-latency-benchmarks-2026-6-levers-to-hit-sub-500ms-ttft-386o), and a 0.43 s median on Groq in [BenchLM's September run](https://benchlm.ai/hosts/groq). Reasoning modes must be off for live answers; Artificial Analysis lists 1.53 s to first answer token for GPT-5.6 Luna at low reasoning.

Two interface choices make the wait feel shorter. The detected question appears on the overlay at once, and the answer opens with a one-line headline before the supporting points.

### Keeping latency and cost down

| Technique | What we do |
| --- | --- |
| Voice activity detection | Only speech is transcribed; silence costs nothing |
| Intelligent question detection | The model is called only for interviewer questions, never for small talk or the user's own speech |
| Local audio processing | Speech-to-text on the device removes the largest variable cost |
| Token optimisation | Answers capped at about 150 words; structured bullets; no restating the question |
| Conversation summarisation | Every 10 turns the transcript is folded into a 200-token summary |
| Context window management | Prompt holds summary, last six turns, resume and job summaries: about 5,000 tokens in total |
| Prompt caching | System prompt, resume and job summary form a stable prefix billed at about one tenth of the input price |
| Semantic caching | Common questions ("tell me about yourself") are pre-generated at session start and served instantly |
| Retrieval (RAG) | Only for long resumes and the Phase 2 knowledge base; short resumes fit in the prompt |
| Model routing | Fast model by default; stronger model for coding, system design and long answers |
| Connection pooling | Keep-alive HTTP/2 connections to providers; one WebSocket per session |
| Request deduplication | A repeated or rephrased question within 20 seconds reuses the running answer |
| Streaming | Tokens are forwarded as they arrive; the user can stop generation with a hotkey |

## 6. AI models: third-party API or private LLM

Use third-party APIs. A fast small model costs about PKR 5 per interview hour and a mix of fast and stronger models about PKR 12, while two rented GPUs cost PKR 352,000 a month before a single user connects. A private LLM does not pay back below roughly 30,000 interview hours a month.

### Hosted models

Prices are USD per million tokens, read from provider pages in November 2026. "Per interview hour" assumes 30 answers an hour, each with 3,000 cached and 2,000 fresh input tokens and 400 output tokens, plus classifier, summary and report calls on a cheap model.

| Model and host | Input | Cached input | Output | Speed | PKR per interview hour | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| [Claude Haiku 5.5](https://www.neoteo.com/en/anthropic-launches-claude-haiku-55-with-tiered-api-pricing) (Anthropic) | 0.10 | 0.01 | 0.50 | about 237 tokens/s | 5.4 | Price applies to prompts up to 100,000 tokens; 1M context |
| [GPT-6 Luna](https://developers.openai.com/api/docs/pricing.md) (OpenAI) | 0.10 | 0.01 | 0.50 | about 135 tokens/s | 5.4 | Run with reasoning off |
| [Gemini 2.5 Flash-Lite](https://ai.google.dev/gemini-api/docs/pricing) (Google) | 0.10 | 0.01 | 0.40 | 213 tokens/s, 0.35 s first token | 5.0 | 1M context; never use the free tier, which may use data for product improvement |
| Gemini 3.1 Flash-Lite (Google) | 0.25 | 0.025 | 1.50 | Not measured here | about 12 | Newer, pricier |
| gpt-oss-120b on Groq | 0.15 | 0.075 | 0.60 | about 500 tokens/s | 8.2 | Open weights; 131K context; 250,000 tokens-per-minute limit on demand |
| gpt-oss-120b on Cerebras | 0.35 | none | 0.75 | about 3,000 tokens/s | 19.0 | Fastest output available |
| gpt-oss-120b on DeepInfra | 0.037 | not listed | 0.17 | 46 tokens/s, 0.76 s first token | about 3 | Cheapest, too slow for live use |
| gpt-oss-120b on Together or Fireworks | 0.15 | varies | 0.60 | Not published | about 8 | Good second source |
| [DeepSeek Flash](https://api-docs.deepseek.com/quick_start/pricing) (V4.1) | 0.15–0.30 | 0.003–0.006 | 0.60–1.20 | Not measured here | 11.0 at peak | Peak-hour pricing doubles; data processed in China |
| GPT-6.1 Terra (OpenAI) | 1.00 | 0.05 | 5.00 | Mid | 36.6 | Stronger tier for coding and design |
| Claude Sonnet 5.5 or GPT-6.2 Sol | 2.00 | 0.10–0.20 | 10.00 | Mid | 74.0 | Premium tier |

Speed figures come from [a November 2026 provider round-up](https://andrew.ooo/answers/low-latency-llm-inference-providers-2026/), the [Groq](https://www.morphllm.com/groq-pricing) and [Cerebras](https://markaicode.com/pricing/cerebras-pricing/) price trackers and [DeepInfra's own comparison](https://deepinfra.com/blog/best-open-source-llm-api-providers). Mistral's current API prices were not verified in this pass. OpenRouter is a useful fallback route across providers, but it adds a network hop, so it should not sit in the live path.

All of these stream tokens. Rate limits rise with spend on OpenAI, Anthropic and Google; confirm the tier you get on a new account before the beta.

### Private LLM options

| Option | Cost | Fit |
| --- | --- | --- |
| Ollama, llama.cpp | Free software | Development and single-user local use; not built for many concurrent users |
| vLLM, SGLang | Free software | The right servers if you ever self-host; continuous batching |
| [RunPod](https://runpod.io/product) L40S 48 GB | USD 0.86/hour, about PKR 175,800 a month each | Fits a 20–30B model; two needed for failover |
| RunPod A100 80 GB / H100 80 GB | USD 1.39 / 2.89 per hour | Needed for 70B-class and larger |
| [Hetzner GEX44](https://docs.hetzner.com/general/infrastructure-and-availability/price-adjustment/) (20 GB GPU) | EUR 232 a month plus EUR 114 setup | Only 8–14B models; too weak for answer quality |
| Vast.ai | Cheaper than RunPod, variable hosts | Experiments only; no uptime guarantee |
| AWS, Google Cloud, Azure GPUs | Typically 2–4 times RunPod for the same card (estimate) | Only if you need their compliance programmes |
| Serverless GPU | Pay per second | Cold starts of several seconds or more rule it out for live answers |
| On-device LLM | No server cost | 4–8B models at 10–30 tokens/s on typical laptops; quality too low for live answers; possible for offline practice later |

### Break-even for self-hosting

- Two L40S GPUs, the minimum for failover: PKR 351,600 a month.
- API cost with the recommended routing: PKR 11.6 per interview hour.
- Break-even on GPU rent alone: about 30,300 interview hours a month.
- Break-even including one MLOps engineer at PKR 400,000 a month: about 64,700 hours.

Only your largest scenarios (10,000 subscribers at 10 hours or more) cross that line. Even there, a 20–30B open model on those GPUs answers worse than the hosted small models, and volume discounts on APIs become available. Reassess when usage passes 50,000 interview hours a month.

Open-weight licences differ: gpt-oss, most Qwen releases and DeepSeek weights are permissive, while Llama and Gemma carry their own terms. Check the licence of the exact version before any commercial deployment.

### Recommendation

1. **Fast tier, about 80% of answers.** Pick one of Claude Haiku 5.5, Gemini Flash-Lite, GPT-6 Luna or gpt-oss-120b on Groq after a bake-off in the proof of concept: first-token time measured from the EU region, and blind quality ratings on 100 real interview questions.
2. **Strong tier, about 20%.** GPT-6.1 Terra or a Sonnet-class model for coding, system design and screenshots.
3. **Fallback.** A second provider for each tier behind a circuit breaker.
4. **Privacy.** Use paid tiers only, request zero data retention where offered, and avoid providers that process data in jurisdictions your customers would object to.

## 7. Speech-to-text and audio capture

Transcribe on the user's computer by default and use a cloud API only for unsupported languages and weak machines. Local transcription has no per-minute cost; the cheapest streaming API costs PKR 34–42 per stream-hour, and an interview has two streams.

### Hosted streaming speech-to-text

| Service | USD per hour | PKR per hour | Languages | Notes |
| --- | --- | --- | --- | --- |
| [Soniox](https://soniox.com/pricing/stt/soniox-vs-deepgram) stt-rt-v5 | 0.12 | 34 | Many, in one model | Price from its own comparison page; diarization included |
| [AssemblyAI](https://assemblyai.com/blog/speech-to-text-api-pricing) Universal-Streaming | 0.15 | 42 | English, plus a 6-language model | Streaming diarization adds USD 0.12; 333 free streaming hours |
| [Deepgram](https://deepgram.com/pricing) Nova-3 streaming | 0.29 promo, 0.46 regular | 81–129 | 60+ | Sub-300 ms claimed; diarization is an add-on |
| Deepgram Flux | 0.39 promo | 109 | English, multilingual variant | Built-in turn detection |
| AssemblyAI Universal-3.6 Pro Realtime | 0.45 | 126 | 32 | Highest accuracy tier |
| Google Gemini 3.5 Transcribe Live | 0.54 | 151 | 85+ | No speaker labels in live mode |
| Speechmatics real-time enhanced | 0.54 | 151 | Many | Diarization included |
| [OpenAI](https://developers.openai.com/api/docs/pricing.md) gpt-realtime-whisper | 1.02 | 286 | Many | Expensive for this use |
| Azure real-time transcription | 1.60 | 448 | Many | Most expensive listed |
| Groq Whisper large-v3-turbo | 0.04 | 11 | 99, including Urdu | Not streaming: send each finished utterance; fine for question detection |

Google, Speechmatics and Azure rates come from [Soniox's comparison table](https://soniox.com/compare/stt/pricing), which is a competitor's page. AWS Transcribe streaming was not re-checked; it has historically sat above USD 1 an hour.

### On-device models

| Model | Languages | Accuracy | Licence | Fit |
| --- | --- | --- | --- | --- |
| [NVIDIA Parakeet TDT 0.6B v3](https://openwhispr.com/blog/parakeet-vs-whisper-vs-nemotron) | 25 European | 6.34% average word error rate | CC-BY-4.0 | Default for English; faster than real time on a laptop CPU |
| [NVIDIA Nemotron Speech Streaming](https://arxiv.org/abs/2604.14493v2) (quantised) | English | 8.20% streaming word error rate | NVIDIA open model terms | True streaming, 0.56 s latency, under 1 GB |
| Whisper large-v3-turbo (whisper.cpp, faster-whisper) | 99, including Urdu | About 7–8% | MIT | Needs Apple Silicon or a GPU for comfortable live use |
| Whisper small or base | 99 | Clearly lower | MIT | Fallback for old CPUs |
| Moonshine v2 | English | Below Parakeet | MIT | Tiny; very low latency |

### Recommended audio architecture

1. Capture system audio and microphone as two separate 16 kHz streams.
2. Run Silero VAD on both; discard silence.
3. Transcribe both streams in a sidecar process using sherpa-onnx with Parakeet (English) or whisper.cpp (Apple Silicon, other languages).
4. Download the model on first run (about 600 MB) instead of bundling it.
5. Benchmark the machine on first run. If transcription is slower than twice real time or memory is under 8 GB, switch that user to cloud mode.
6. Cloud mode relays audio through the backend to AssemblyAI or Soniox for streaming text, or to Groq Whisper per utterance for Urdu and other long-tail languages.
7. In the proof of concept, measure word error rate on two hours of your own recordings with Pakistani and Indian English accents. Choose the model on that result, not on leaderboards.

### Capture challenges by operating system

| System | How capture works | Limits |
| --- | --- | --- |
| Windows 10 and 11 | WASAPI loopback through Electron's display-media handler; no permission prompt | Captures all system sound, including notifications; per-app capture needs a native module; Bluetooth headsets drop quality in call mode |
| macOS 14.2 and later | CoreAudio Tap through Electron 39+; needs the `NSAudioCaptureUsageDescription` key and a user permission | Permission must be granted before the first interview; test after every macOS update |
| macOS 13 to 14.1 | Screen and System Audio Recording permission | Extra permission prompt |
| macOS 12 and earlier | Not supported without a virtual audio driver | Out of scope |
| Linux | Electron loopback is not supported; use a PipeWire or PulseAudio monitor source | Phase 2; varies by distribution |

Because capture happens at the operating-system level, the app works with Zoom, Google Meet, Microsoft Teams and any browser-based platform without per-platform integration. Three cross-platform issues need explicit handling: echo when the user is on speakers, devices changing mid-call, and sleep or resume during a session.

## 8. Cost analysis in PKR

An interview hour costs about PKR 28 (USD 0.10) in AI and speech services with the recommended design, and about PKR 96 if everything runs through cloud APIs. At 1,000 subscribers using 10 hours a month, the whole operation costs about PKR 1.03 million a month against PKR 5.5 million of revenue. Payment fees and support staff cost more than AI.

Exchange rate: PKR 280 per USD, rounded from the open-market selling rate of PKR 279.75 on 18 November 2026 ([Mettis Global](https://mettisglobal.news/PKR-continues-winning-streak-USD-slips-to-27655-65096)); the interbank rate was 276.55. Research date: 24 November 2026. Provider prices are verified; usage per hour, infrastructure sizes, support staffing and revenue per user are my estimates.

### Cost per interview hour

| Architecture | Speech (USD) | LLM (USD) | Total USD | PKR per hour | PKR per minute |
| --- | --- | --- | --- | --- | --- |
| A. Fully API: cloud speech on both streams, routed LLM | 0.300 | 0.041 | 0.34 | 95.6 | 1.59 |
| B. Hybrid (recommended): 80% of hours transcribed on device, routed LLM | 0.060 | 0.041 | 0.10 | 28.4 | 0.47 |
| C. On-device speech, fast model only | 0 | 0.019 | 0.02 | 5.4 | 0.09 |
| Premium model on every answer, hybrid speech | 0.060 | 0.264 | 0.32 | 90.8 | 1.51 |
| D. Fully self-hosted | Fixed GPU rent | Fixed GPU rent | From PKR 927,000 a month for three GPUs and one engineer |  |  |

### Monthly AI and speech cost, recommended architecture

PKR, with USD in brackets. Multiply by 3.4 for the fully API design.

| Subscribers | 1 h per user | 5 h | 10 h | 20 h | 50 h |
| --- | --- | --- | --- | --- | --- |
| 10 | 300 (1) | 1,400 (5) | 2,800 (10) | 5,700 (20) | 14,200 (51) |
| 100 | 2,800 (10) | 14,200 (51) | 28,400 (101) | 56,800 (203) | 142,100 (507) |
| 500 | 14,200 (51) | 71,000 (254) | 142,100 (507) | 284,100 (1,015) | 710,300 (2,537) |
| 1,000 | 28,400 (101) | 142,100 (507) | 284,100 (1,015) | 568,200 (2,029) | 1,420,600 (5,074) |
| 5,000 | 142,100 (507) | 710,300 (2,537) | 1,420,600 (5,074) | 2,841,200 (10,147) | 7,102,900 (25,368) |
| 10,000 | 284,100 (1,015) | 1,420,600 (5,074) | 2,841,200 (10,147) | 5,682,300 (20,294) | 14,205,800 (50,735) |

### Fixed monthly costs

PKR per month. Payment fees assume 5% plus PKR 100 per transaction on average revenue of PKR 5,500 per subscriber. No GPU infrastructure is needed in the recommended design.

| Cost | 10 | 100 | 500 | 1,000 | 5,000 | 10,000 |
| --- | --- | --- | --- | --- | --- | --- |
| Backend hosting | 5,600 | 11,200 | 33,600 | 56,000 | 168,000 | 308,000 |
| Database hosting | 0 | 7,000 | 16,800 | 28,000 | 84,000 | 168,000 |
| Redis and caching | 0 | 0 | 4,200 | 8,400 | 28,000 | 56,000 |
| Storage and bandwidth | 1,400 | 2,800 | 7,000 | 14,000 | 56,000 | 112,000 |
| Monitoring and logging | 0 | 8,100 | 16,800 | 28,000 | 84,000 | 140,000 |
| Email and other third-party services | 5,600 | 11,200 | 19,600 | 32,200 | 81,200 | 126,000 |
| Code signing and distribution | 8,400 | 8,400 | 8,400 | 8,400 | 8,400 | 8,400 |
| Customer support staff | 0 | 60,000 | 100,000 | 200,000 | 600,000 | 1,200,000 |
| Payment processing fees | 3,750 | 37,500 | 187,500 | 375,000 | 1,875,000 | 3,750,000 |
| **Total fixed** | **24,750** | **146,220** | **393,900** | **750,000** | **2,984,600** | **5,868,400** |

### Total monthly cost and cost per subscriber

PKR per month for the recommended architecture, with cost per subscriber in brackets.

| Subscribers | 1 h | 5 h | 10 h | 20 h | 50 h |
| --- | --- | --- | --- | --- | --- |
| 10 | 25,000 (2,503) | 26,000 (2,617) | 28,000 (2,759) | 30,000 (3,043) | 39,000 (3,896) |
| 100 | 149,000 (1,491) | 160,000 (1,604) | 175,000 (1,746) | 203,000 (2,030) | 288,000 (2,883) |
| 500 | 408,000 (816) | 465,000 (930) | 536,000 (1,072) | 678,000 (1,356) | 1,104,000 (2,208) |
| 1,000 | 778,000 (778) | 892,000 (892) | 1,034,000 (1,034) | 1,318,000 (1,318) | 2,171,000 (2,171) |
| 5,000 | 3,127,000 (625) | 3,695,000 (739) | 4,405,000 (881) | 5,826,000 (1,165) | 10,088,000 (2,018) |
| 10,000 | 6,153,000 (615) | 7,289,000 (729) | 8,710,000 (871) | 11,551,000 (1,155) | 20,074,000 (2,007) |

### Revenue and gross profit

Revenue assumes PKR 5,500 average per subscriber: 55% on Basic, 35% on Pro, 10% on Premium (section 9). Gross profit is revenue minus every cost above; it excludes the development team.

| Subscribers | Monthly revenue, PKR (USD) | Cost at 5 h | Gross profit at 5 h | Margin | Cost at 10 h | Gross profit at 10 h | Margin |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 10 | 55,000 (196) | 26,000 | 29,000 | 52% | 28,000 | 27,000 | 50% |
| 100 | 550,000 (1,964) | 160,000 | 390,000 | 71% | 175,000 | 375,000 | 68% |
| 500 | 2,750,000 (9,821) | 465,000 | 2,285,000 | 83% | 536,000 | 2,214,000 | 81% |
| 1,000 | 5,500,000 (19,643) | 892,000 | 4,608,000 | 84% | 1,034,000 | 4,466,000 | 81% |
| 5,000 | 27,500,000 (98,214) | 3,695,000 | 23,805,000 | 87% | 4,405,000 | 23,095,000 | 84% |
| 10,000 | 55,000,000 (196,429) | 7,289,000 | 47,711,000 | 87% | 8,710,000 | 46,290,000 | 84% |

At 50 hours per user the margin falls to 60–64% on the recommended design and to about zero on the fully API design. That is why no plan should be unlimited.

### Architectures compared at 1,000 subscribers and 10 hours each

| Architecture | AI and speech, PKR | Total monthly cost, PKR (USD) | Gross margin | Cost per interview hour, all-in |
| --- | --- | --- | --- | --- |
| A. Fully API | 956,000 | 1,706,000 (6,093) | 69% | PKR 171 |
| B. Hybrid (recommended) | 284,000 | 1,034,000 (3,693) | 81% | PKR 103 |
| C. On-device speech, fast model only | 54,000 | 804,000 (2,870) | 85% | PKR 80 |
| D. Fully self-hosted (4 GPUs, 1 engineer) | 1,103,000 | 1,853,000 (6,618) | 66% | PKR 185 |

Option C is cheapest but gives weaker answers on coding and design questions and no support for other languages. Option B costs PKR 230,000 a month more at this size and removes both limits.

### Break-even points

- **Operating break-even.** With a post-launch team costing PKR 1.1 million a month, the business covers its running costs at about 235 paying subscribers.
- **Development payback.** The build costs about PKR 10.7 million (section 16). At 1,000 subscribers the business clears about PKR 3.4 million a month after the team, repaying the build in a little over three months.
- **Self-hosted LLM.** About 30,300 interview hours a month on GPU rent alone; 64,700 with an engineer.
- **Self-hosted speech on a GPU.** One L40S replaces cloud speech from about 2,100 cloud-transcribed hours a month, but on-device speech is cheaper than both.

### Maximum sustainable usage per plan

Hours a month that keep 75% margin on the plan price after payment fees.

| Plan | Price, PKR | Recommended design | Fully API | Cap to set |
| --- | --- | --- | --- | --- |
| Basic | 2,500 | 14 h | 4 h | 5 h |
| Pro | 6,000 | 38 h | 11 h | 20 h |
| Premium | 20,000 | 137 h | 41 h | 50 h |

A single user running the premium model and cloud speech for 8 hours on 22 days would cost about PKR 27,800 in a month, more than the Premium price. Shared accounts multiply that. Every plan therefore carries an hour cap and a one-active-session limit.

## 9. Pricing, subscriptions and payments

PKR 20,000–25,000 a month fits the Premium tier and international buyers, not the entry price. Sell a PKR 2,500 Basic plan and hour packs in Pakistan, charge USD prices abroad through a merchant of record, and cap every plan by hours.

### Why not PKR 20,000 as the base price

- It equals USD 71–89, the month-to-month price of Sensei AI and Final Round AI, while Cluely Pro sells at USD 19.99 and Verve AI at USD 16.99 a month on annual billing.
- The average full-stack developer salary in Pakistan is [Rs 113,380 a month on Indeed](https://pk.indeed.com/career/full-stack-developer/salaries/Pakistan). PKR 20,000 is 18% of that.
- Costs allow a far lower entry price: a 5-hour Basic plan costs about PKR 370 to serve, including payment fees.

### Recommended plans

| Plan | Pakistan | International | Live hours | Mock interviews | Models |
| --- | --- | --- | --- | --- | --- |
| Free trial | Free | Free | 20 minutes, once | 1 | Fast |
| Hour pack | PKR 2,000 for 3 h; PKR 5,500 for 10 h | USD 15 for 3 h; USD 40 for 10 h | Valid 12 months | 2 per hour bought | Routed |
| Basic | PKR 2,500 a month | USD 12 | 5 | 10 | Fast |
| Pro | PKR 6,000 a month | USD 29 | 20 | 40 | Routed: fast plus strong |
| Premium | PKR 20,000 a month | USD 79 | 50 | 100 | Strong model first, priority support |
| Annual | 10 times the monthly price | Same | Same per month | Same | Same |
| Extra hours | PKR 500 an hour | USD 3 | Added to any plan |  |  |

Hour packs suit candidates with one or two interviews and sit at the low end of competitors' credit prices (USD 2–38 an hour). Single hours are not sold because the fixed fee per transaction eats too much of a small sale. Unused plan hours roll over for one month.

### Payment providers

| Provider | Type | Pakistan-registered business | Fees | Role |
| --- | --- | --- | --- | --- |
| Stripe | Processor | Not supported; [Stripe lists 46 countries](https://www.worldfirst.com/sasia/blog/business-banking-insights/stripe-guide-south-asia/) and Pakistan is not one | 2.9% + USD 0.30, plus cross-border fees | Only through a US or UK company; you then handle sales tax and VAT yourself |
| Paddle | Merchant of record | Accepts software sellers in most countries; has a [Pakistan page](https://www.paddle.com/billing/pakistan) | 5% + USD 0.50 | First choice for international cards; Paddle handles tax, invoices, chargebacks |
| Lemon Squeezy | Merchant of record | [Pakistan is on its bank-payout list](https://www.lilachbullock.com/lemon-squeezy-in-pakistan/) | 5% + USD 0.50, plus 1% payout fee | Plan B; payouts twice a month, USD 50 minimum; platform is migrating to Stripe |
| Polar | Merchant of record | Not confirmed for Pakistan | 4% + USD 0.40 | Check payout support before relying on it |
| Safepay | Local gateway | Yes | Quoted by sales | PKR cards with recurring billing |
| XPay | Local gateway | Yes | Quoted by sales | PKR subscriptions with retries and saved cards |
| PayFast | Local gateway | Yes | Quoted by sales | Cards, wallets and Raast bank transfers |
| JazzCash, Easypaisa | Wallets | Yes | Quoted by sales | Hour packs and 30-day passes; recurring billing is limited |

One source claims Stripe now serves Pakistan directly; Stripe's own country list and two other 2026 sources say it does not, so plan without it. Local gateway fees are negotiated; the cost model budgets 5% plus PKR 100 across all channels.

Recommended set-up: Paddle for international buyers, one local card gateway (Safepay or XPay) for PKR subscriptions, and wallets for prepaid packs. Apply to Paddle in week one with an accurate product description. Merchant-of-record platforms review what you sell, and approval is a launch dependency.

### Billing rules

- **Entitlements.** Each plan grants a monthly hour allowance written to an hour ledger; packs and extra hours add ledger credits.
- **Metering.** Sessions are metered per second by the backend and billed per started minute. Warnings at 10 and 2 minutes remaining; a session in progress may finish on up to 10 grace minutes.
- **Payment verification.** Access is granted only from a signed provider webhook, confirmed by a server-side API call. Client redirects are never trusted.
- **Renewals.** Provider-managed for cards. Wallet customers get a 30-day pass and reminders at 3 days and 1 day.
- **Failed payments.** Three retries over 7 days, then downgrade to free with data kept for 60 days.
- **Refunds.** Automatic within 7 days if under 30 minutes were used; none after that; no pro-rata.
- **Cancellation.** One click in the dashboard; access continues to the end of the period.
- **Abuse prevention.** One active session per account, two registered devices, one free trial per device and phone number, coupon limits, and an automatic block after a chargeback.

## 10. Backend development plan

The backend is one NestJS modular monolith with 17 modules, about 900 build hours, one PostgreSQL database and one Redis instance. Each module below can be assigned to a developer as a unit; module boundaries are strict so any of them can be split out later.

### Modules

Hours are build hours excluding QA. The milestone column refers to section 15.

| Module | Responsibility | Main tasks | Depends on | Hours | Milestone |
| --- | --- | --- | --- | --- | --- |
| `platform` | Cross-cutting foundation | Config, structured logging, OpenTelemetry, error filter, validation, Redis rate limiter, health checks, audit-log service | None | 50 | 5 |
| `auth` | Authentication and authorisation | Email and password with argon2, email verification, Google sign-in, JWT access tokens (15 min), rotating refresh tokens (30 days), desktop PKCE deep-link flow, device registration, role guards | platform | 70 | 5 |
| `users` | User management | Profile, settings, custom instructions, data export, account deletion | auth | 30 | 5 |
| `documents` | Resume and job-description processing | Upload to object storage, PDF and DOCX text extraction, LLM summary to structured JSON, STAR story extraction, chunk embeddings | ai, users | 60 | 8 |
| `ai` | Provider abstraction and model routing | Common streaming interface, adapters for OpenAI-compatible, Anthropic and Google APIs, router rules, cache-stable prompt builder, pre-generated answers, circuit breaker and fallback, cost accounting, evaluation harness | platform | 160 | 8 |
| `notifications` | Email and in-app notices | Templates for verification, receipts, quota, renewal; delivery log | users | 20 | 8 |
| `sessions` | Interview session management | Create, start, pause, end; setup data; history; deletion | users, documents | 40 | 9 |
| `realtime` | Real-time communication | WebSocket gateway, token handshake, heartbeats, backpressure, reconnect and resume, one active session per account | auth, sessions, usage | 60 | 9 |
| `transcripts` | Audio and transcription management | Store utterances as text, rolling summary job, cloud speech relay for fallback mode | realtime, ai | 50 | 9 |
| `plans-billing` | Subscription management | Plan catalogue, subscription state machine, hour ledger, entitlements, coupons, rollover | users | 60 | 11 |
| `payments` | Payment processing | Provider adapters (Paddle, local gateway), checkout creation, signed idempotent webhooks, refunds, invoices | plans-billing | 60 | 11 |
| `usage` | Usage metering | Per-second session counters in Redis, flush to PostgreSQL, quota checks, warnings | plans-billing | 30 | 11 |
| `admin` | Administrative operations | User search, credit grants, suspensions, refunds, coupons, feature flags, routing config, release management | all | 35 | 12 |
| `analytics` | Product and cost analytics | Event intake, daily aggregates, funnel and cost queries for the admin dashboard | platform | 15 | 12 |
| `mock` | Mock interviews | Question plan from the job description, turn handling, scoring rubric | ai, sessions | 70 | 13 |
| `reports` | Post-interview feedback | Background report job, storage, retrieval | ai, sessions | 50 | 13 |
| `releases` | Desktop version control | Version manifest, staged rollout percentage, minimum supported version | admin | 40 | 10 |

The Phase 2 `knowledge` and `referrals` modules slot in without schema changes to existing tables.

### Module structure

```
apps/api/src/
  main.ts
  app.module.ts
  platform/      config, logger, telemetry, rate-limit, audit, health
  auth/          controllers, strategies, guards, tokens, devices
  users/
  documents/     upload, extract, summarise, embed
  ai/
    providers/   openai-compatible, anthropic, google
    router/      rules, health, fallback
    prompts/     system, modes (behavioural, technical, coding), builders
    cache/       pregenerated, dedupe
  sessions/
  realtime/      gateway, protocol, session-state (Redis)
  transcripts/   utterances, summary job, stt-relay
  plans-billing/ plans, subscriptions, ledger, coupons
  payments/      adapters (paddle, local), webhooks, refunds
  usage/
  mock/
  reports/
  notifications/
  analytics/
  admin/
  releases/
prisma/schema.prisma
packages/shared/  API types and WebSocket event schemas (zod)
```

Rules for every module: a public service interface, no cross-module database access, DTO validation at the edge, and unit tests on services.

### Database schema

| Table | Key columns | Relations |
| --- | --- | --- |
| `users` | id, email (unique), password\_hash, name, role, country, locale, status, email\_verified\_at, deleted\_at | Parent of most tables |
| `oauth_accounts` | provider, provider\_user\_id (unique) | users |
| `devices` | fingerprint\_hash, platform, app\_version, last\_seen\_at, revoked\_at | users |
| `refresh_tokens` | token\_hash, expires\_at, rotated\_from, revoked\_at | users, devices |
| `user_settings` | answer\_style, answer\_language, custom\_instructions, overlay\_prefs (jsonb), retention\_days | users (1:1) |
| `plans` | code, price\_pkr, price\_usd, interval, live\_minutes, mock\_limit, model\_tier, active |  |
| `subscriptions` | provider, provider\_subscription\_id, status, current\_period\_end, cancel\_at\_period\_end | users, plans |
| `payments` | provider, provider\_payment\_id (unique), amount, currency, kind, status, raw (jsonb) | users, subscriptions |
| `webhook_events` | provider, event\_id (unique), type, payload, processed\_at, error |  |
| `minute_ledger` | delta\_seconds, reason, ref\_type, ref\_id, expires\_at | users; balance is the sum |
| `coupons`, `coupon_redemptions` | code, type, value, limits, validity | users, payments |
| `documents` | kind (resume, job description), storage\_key, text\_encrypted, summary (jsonb), status | users |
| `document_chunks` | ordinal, content, embedding (vector) | documents |
| `interview_sessions` | mode (live, mock), company, role, language, stt\_mode, status, started\_at, ended\_at, billable\_seconds, summary | users, documents |
| `utterances` | seq, speaker, text, started\_ms, ended\_ms, is\_question | interview\_sessions |
| `answers` | model, tier, token counts, ttft\_ms, cost\_usd, text, rating | interview\_sessions, utterances |
| `reports` | scores (jsonb), strengths, improvements, suggested\_answers | interview\_sessions (1:1) |
| `usage_daily` | date, live\_seconds, mock\_seconds, llm\_cost\_usd, stt\_cost\_usd | users |
| `ai_requests` | purpose, provider, model, tokens, latency\_ms, cost\_usd, status | users, sessions; monthly partitions, kept 90 days |
| `feature_flags` | key, value (jsonb), updated\_by |  |
| `app_releases` | platform, version, channel, min\_supported, url, signature, rollout\_percent |  |
| `audit_logs` | actor\_id, action, target\_type, target\_id, ip, meta | users |
| `notifications`, `analytics_events` | type or name, payload, timestamps | users |

Entity relationships in one line: a user has many devices, documents, sessions, payments and ledger entries, and at most one active subscription; a session has many utterances and answers and one report; a document has many chunks.

### REST API

All routes sit under `/v1` and return JSON. Access tokens go in the `Authorization` header.

| Area | Endpoints |
| --- | --- |
| Auth | `POST /auth/register`, `/auth/login`, `/auth/google`, `/auth/refresh`, `/auth/logout`, `/auth/verify-email`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/desktop/authorize`, `/auth/desktop/token` |
| Users | `GET /me`, `PATCH /me`, `GET /me/settings`, `PATCH /me/settings`, `DELETE /me`, `POST /me/export`, `GET /me/devices`, `DELETE /me/devices/:id` |
| Documents | `POST /documents`, `POST /documents/job-description`, `GET /documents`, `GET /documents/:id`, `DELETE /documents/:id` |
| Sessions | `POST /sessions`, `GET /sessions`, `GET /sessions/:id`, `PATCH /sessions/:id`, `DELETE /sessions/:id`, `POST /sessions/:id/end`, `GET /sessions/:id/transcript`, `GET /sessions/:id/report`, `POST /answers/:id/rating` |
| Mock | `POST /mock-sessions`, `GET /mock-sessions/:id` |
| Billing | `GET /plans`, `GET /billing/subscription`, `GET /billing/usage`, `GET /billing/invoices`, `POST /billing/checkout`, `POST /billing/cancel`, `POST /billing/coupons/validate` |
| Webhooks | `POST /webhooks/paddle`, `POST /webhooks/:gateway` |
| App | `GET /app/config`, `GET /app/releases/latest` |
| Admin | `GET /admin/users`, `GET /admin/users/:id`, `POST /admin/users/:id/credits`, `POST /admin/users/:id/suspend`, `GET /admin/subscriptions`, `POST /admin/payments/:id/refund`, `/admin/coupons` (CRUD), `/admin/flags`, `/admin/ai-routing`, `/admin/releases` (CRUD), `GET /admin/metrics/overview`, `GET /admin/metrics/costs`, `GET /admin/audit-logs` |

### WebSocket events

One connection per session at `wss://api.<domain>/v1/realtime`, authenticated with a short-lived session ticket. Messages are JSON except audio frames.

| Direction | Event | Payload | Purpose |
| --- | --- | --- | --- |
| Client to server | `session.start` | sessionId, sttMode, clientVersion | Open or resume a session |
| Client to server | `utterance.final` | seq, speaker, text, startedMs, endedMs | Finished utterance from on-device speech |
| Client to server | `question.detected` | seq, text, confidence, trigger (auto or manual) | Request an answer |
| Client to server | `answer.cancel` | answerId | Stop generation |
| Client to server | `audio.frame` (binary) | channel, PCM chunk | Cloud speech mode only |
| Client to server | `session.pause`, `session.resume`, `session.end` |  | Lifecycle; pausing stops metering |
| Server to client | `session.ready` | remainingSeconds, config | Handshake complete |
| Server to client | `transcript.partial`, `transcript.final` | seq, speaker, text | Cloud speech mode only |
| Server to client | `answer.start` | answerId, questionSeq, model | First token imminent |
| Server to client | `answer.delta` | answerId, text | Streamed tokens |
| Server to client | `answer.done` | answerId, usage | Answer complete |
| Server to client | `answer.error` | answerId, code | Provider failure after fallback |
| Server to client | `usage.warning`, `usage.exhausted` | remainingSeconds | Quota notices at 10 and 2 minutes |
| Server to client | `session.ended` | reason | Closed by user, quota, or a newer session |
| Both | `ping`, `pong` |  | Heartbeat every 15 seconds |

### Monolith or microservices

A modular monolith. One deployable unit behind a load balancer handles the load of every scenario in section 8, since model calls are network-bound. The first candidates to split out, if ever needed, are `realtime` and the background workers.

## 11. Desktop application development plan

The desktop app is an Electron shell with a native speech sidecar: 17 work packages and about 800 build hours across desktop, front-end and AI engineers. Windows 10/11 and macOS 14.2+ ship in the MVP; Linux follows in Phase 2.

### Modules

| Module | Process | Responsibility and main tasks | Hours | Milestone |
| --- | --- | --- | --- | --- |
| Proof of concept | All | Capture both channels, transcribe locally, stream one answer, on Windows and macOS | 80 | 4 |
| `shell` | Main | App lifecycle, single-instance lock, tray, window management, custom protocol for deep links, IPC with context isolation and an allow-listed preload | 50 | 6 |
| `auth-client` | Main | Sign-in in the system browser with PKCE, tokens in the OS keychain through `safeStorage`, silent refresh | 30 | 6 |
| `hotkeys` | Main | Configurable global shortcuts: start, pause, ask now, clear, hide; conflict detection | 20 | 6 |
| `storage` | Main | Encrypted local settings and cache; no transcripts kept on disk by default | 20 | 6 |
| `updater` | Main | Signed update feed, staged rollout, forced minimum version | 20 | 6 |
| `overlay-ui` | Renderer | Floating window: always on top, frameless, resizable, opacity and font controls, question plus streamed answer, status lights | 50 | 6 |
| `main-ui` | Renderer | Session setup, settings, permission onboarding, audio device test | 30 | 6 |
| `audio-capture` | Renderer and main | Loopback and microphone streams, device selection and hot-swap, per-OS permission flows, resampling to 16 kHz mono in an AudioWorklet, echo handling | 110 | 7 |
| `vad` | Sidecar | Silero VAD, adaptive end-of-speech logic | 30 | 7 |
| `stt-sidecar` | Native child process | sherpa-onnx or whisper.cpp runtime, model download with checksum, local socket protocol, partial and final text, hardware benchmark, crash restart | 150 | 7 |
| `question-detector` | Sidecar | Rules plus small classifier, manual trigger, debounce | 30 | 7 |
| `realtime-client` | Renderer | WebSocket client, reconnect with resume, event handling, offline states | 40 | 9 |
| `cloud-stt-mode` | Renderer | Audio frames to the backend, automatic fallback switch | 20 | 9 |
| `overlay-ui` live states | Renderer | Streaming render, cancel, history scroll, quota warnings | 40 | 9 |
| `telemetry` and tuning | All | Crash reporting, per-stage latency metrics, memory and CPU optimisation | 40 | 15 |
| `packaging` | Build | electron-builder, Windows and macOS signing, notarisation, installers, update channels | 40 | 17 |

### Project structure

```
apps/desktop/
  src/main/        shell, auth-client, hotkeys, storage, updater, sidecar-manager
  src/preload/     typed, allow-listed IPC bridge
  src/renderer/
    overlay/       floating assistant window
    app/           setup, settings, onboarding
    audio/         capture, worklets, device manager
    realtime/      WebSocket client, state store
  sidecar/         speech runtime, VAD, question detector (native binary per OS)
  build/           electron-builder config, entitlements, icons
```

### Platform plan

| Topic | Plan |
| --- | --- |
| Operating systems | Windows 10/11 x64 first, macOS 14.2+ on Apple Silicon and Intel second, both in the MVP; Linux in Phase 2 |
| System audio | Electron loopback on both systems (section 7); a device test screen proves capture before the first interview |
| Microphone permission | Requested during onboarding with a plain explanation; macOS needs usage-description keys and hardened-runtime entitlements |
| Background processing | Speech runs in the sidecar at below-normal priority; the renderer only draws |
| Floating window | One overlay window, remembered position per display, never steals focus from the meeting app |
| Global shortcuts | Registered through Electron; defaults avoid common meeting-app shortcuts; user can rebind |
| Backend communication | TLS 1.2+ only, certificate validation on, short-lived WebSocket tickets, no provider keys in the app |
| Local storage | Tokens in the OS keychain; settings encrypted; model files verified by checksum |
| Authentication | Browser-based sign-in with PKCE and a deep link back to the app; devices can be revoked from the web dashboard |
| Answer streaming | Tokens appended to the overlay as they arrive; first paint target under 50 ms after receipt |
| Automatic updates | electron-updater against object storage; 10%, 50%, 100% rollout; forced update for breaking protocol changes |
| Packaging | NSIS installer for Windows, signed DMG for macOS, separate builds per architecture |
| Code signing | Apple Developer Program (USD 99 a year) with notarisation. On Windows, an OV certificate at USD 150–300 a year; [Microsoft's cheaper Artifact Signing](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options) is limited to organisations in the USA, Canada, EU and UK. Expect SmartScreen warnings until download reputation builds |
| Crash reporting | Sentry for main, renderer and sidecar; no transcript text in reports |
| Memory and CPU targets | Under 250 MB idle; about 1 GB while transcribing with the model loaded; under 25% of a four-core CPU during an interview |
| Cross-platform testing | Matrix of Windows 10, Windows 11, macOS 14, macOS 15 and the current macOS, on low- and mid-range hardware, against Zoom, Meet and Teams with speakers, wired and Bluetooth headsets |

### Known platform limits

- Windows loopback captures all system sound. Notification sounds can reach the transcript; voice detection filters most of it.
- macOS permissions can reset after major updates. The app checks capture health at every start.
- Antivirus tools sometimes flag new unsigned or low-reputation Electron apps. Sign every build from the first beta.

## 12. Web application and admin dashboard development plan

One Next.js project serves the marketing site, the user dashboard and the admin area: 11 modules and about 400 front-end hours. It shares UI components and API types with the desktop app.

### Modules

| Module | Route group | Screens and main tasks | Hours | Milestone |
| --- | --- | --- | --- | --- |
| `marketing` | `(site)` | Landing, pricing, download, FAQ, terms, privacy, acceptable-use policy; SEO and analytics | 40 | 10 |
| `auth` | `(auth)` | Sign up, sign in, Google, email verification, password reset, desktop-authorise page | 30 | 10 |
| `onboarding` | `(app)` | Target role, resume upload, first job description, app download, permission checklist | 25 | 10 |
| `dashboard` | `(app)` | Hours remaining, recent sessions, start-mock button, notices | 20 | 10 |
| `resumes` | `(app)` | Upload, parsed preview, editable summary and stories, job descriptions, delete | 30 | 10 |
| `history` | `(app)` | Session list, transcript viewer, answer ratings, delete session | 30 | 10 |
| `settings` | `(app)` | Profile, answer style and language, custom instructions, devices, data export and deletion | 25 | 10 |
| `billing` | `(app)` | Plans, checkout (Paddle overlay or local gateway redirect), usage meter, invoices, cancel, coupon entry | 50 | 11 |
| `mock-interview` | `(app)` | Browser microphone, question flow, live transcript, end-of-session scoring | 35 | 13 |
| `reports` | `(app)` | Scores, strengths, gaps, improved answers, trend placeholder | 25 | 13 |
| `admin` | `(admin)` | See below | 90 | 12 |

### Admin dashboard screens

| Screen | Contents |
| --- | --- |
| Overview | Monthly recurring revenue, active subscribers, trials, conversion, live sessions now, AI cost today, median answer latency |
| Users | Search and filters; detail page with plan, hour ledger, devices, session metadata, payments; grant credits, suspend, delete |
| Subscriptions and payments | Status lists, failed payments, refunds, webhook event log with replay |
| Coupons | Create, limit, expire, redemption counts |
| AI routing | Model per tier, routing rules, provider health, fallback order, per-model cost and latency |
| Feature flags | Toggle features and limits without a release |
| Releases | Upload build metadata, rollout percentage, minimum supported version |
| Costs | Cost per interview hour by day, by provider and by plan; top users by cost |
| Audit log | Every admin action with actor, target and time |

Admins see session metadata by default. Opening a user's transcript requires a reason and is written to the audit log.

### Project structure

```
apps/web/
  app/(site)/      marketing pages
  app/(auth)/
  app/(app)/       dashboard, resumes, history, settings, billing, mock, reports
  app/(admin)/     role-guarded admin area
  lib/api/         typed client generated from shared schemas
packages/ui/       shadcn-based components, theme tokens
packages/shared/   zod schemas for REST and WebSocket payloads
```

## 13. UI/UX requirements

Thirteen screen groups cover web and desktop. The live overlay is the only screen used under time pressure, so it follows the strictest rule: one question, one answer, readable at a glance. Reviews of existing tools criticise text-heavy, cluttered overlays.

### Screen inventory

| Screen group | Surface | Key elements |
| --- | --- | --- |
| Landing page | Web | Clear promise, 60-second demo, pricing in PKR and USD, download buttons, honest "where you may use this" section |
| Authentication | Web | Email or Google sign-up, verification, reset; desktop authorise page |
| Onboarding | Web then desktop | Target role, resume upload, first job description, install, permission and audio test |
| Dashboard | Web | Hours left, next step, recent sessions, start a mock interview |
| Resume management | Web | Upload, parsed summary, editable stories, multiple resumes, delete |
| Interview setup | Desktop | Pick resume and job, mode (behavioural, technical, mixed), language, audio check, start |
| Live assistant | Desktop overlay | Detected question, headline answer, three supporting points, status light, pause, time remaining |
| Mock interview | Web and desktop | Question, live transcript, timer, next question, end and score |
| Interview history | Web | List with filters, transcript and answers, ratings, delete |
| Performance reports | Web | Overall score, per-question feedback, improved answers |
| Subscription and billing | Web | Plans, usage meter, hour packs, invoices, cancel |
| Settings | Web and desktop | Answer style, language, custom instructions, hotkeys, overlay look, devices, data controls |
| Admin dashboard | Web | Screens listed in section 12 |

### User journey

1. Lands on the site, watches the demo, signs up free.
2. Uploads a resume and pastes a job description.
3. Runs one mock interview in the browser and sees a scored report.
4. Downloads the desktop app and signs in through the browser.
5. Grants microphone and system-audio permission and passes the audio test.
6. Uses the 20-minute live trial on a practice call.
7. Buys an hour pack or a plan.
8. Sets up a session before each interview: resume, job, mode.
9. Reviews the report afterwards and practises weak answers.

### Live overlay rules

- The question appears as soon as it is detected, above the answer.
- The answer starts with one headline sentence of at most 20 words, then up to three short points.
- A single status light shows listening, thinking or answering.
- No dialogs, toasts or layout shifts during a session; quota warnings appear in the status bar.
- Default text size 16 px, adjustable 14–22 px; minimum window 320 by 200 px.

### Design system

- **Components.** shadcn/ui on Radix primitives in a shared `packages/ui`, used by web and desktop.
- **Type and spacing.** Inter, a 4 px spacing grid, three text sizes per surface.
- **Colour.** Neutral greys with one accent; light and dark themes from the same tokens.
- **Accessibility.** WCAG 2.2 AA contrast, full keyboard navigation, visible focus, reduced-motion support, screen-reader labels.
- **Responsive.** Web layouts at 360, 768 and 1280 px.
- **Localisation.** All strings externalised; right-to-left layout ready for Urdu in Phase 2.

## 14. Security, privacy and compliance

Three choices remove most of the exposure: store text and never audio, keep every provider key on the server, and tell users plainly where live assistance is not allowed. The legal points below need review by a privacy lawyer before an international launch; I am not a lawyer.

### Security plan

| Area | Plan |
| --- | --- |
| Authentication | argon2id password hashing, verified email, rate-limited sign-in, rotating refresh tokens with reuse detection, device binding, mandatory two-factor for admin accounts |
| API key protection | Provider keys live only in the backend secret store. The desktop app receives short-lived session tickets. Prompts, routing and pricing logic stay server-side |
| Transport encryption | TLS 1.2 or later with HSTS for REST and WebSocket. True end-to-end encryption is not possible because the backend must read the question to call a model |
| Data at rest | Encrypted volumes and backups; resume text and transcripts additionally encrypted per column with keys held in a key-management service |
| Payment security | Hosted checkout only, so no card data touches your servers; webhook signatures verified; idempotent processing |
| Subscription abuse | One active session per account, two devices, per-device trial, disposable-email blocking, daily usage anomaly alerts |
| Prompt injection | Interviewer speech, resumes, job descriptions and screenshots are treated as untrusted data: delimited in the prompt, never able to change system rules, and the live model has no tools or actions. Custom instructions are length-capped and sit below system rules |
| Desktop hardening | Context isolation, sandboxed renderers, no Node integration in the UI, strict content-security policy, signed updates only |
| Testing | Dependency and secret scanning in CI, static analysis, and an external penetration test before production |

### Privacy plan

| Area | Plan |
| --- | --- |
| Data minimisation | No raw audio is stored anywhere. With on-device speech, audio never leaves the computer |
| Retention | Transcripts 30 days by default, user-selectable 0, 7, 30 or 90; request logs without content 90 days; backups 30 days; payment records as tax law requires |
| User control | Delete one session, delete all history, export data, delete account; hard deletion within 30 days including object storage |
| AI providers | Paid API tiers only, zero-retention options where offered, signed data-processing agreements, public list of sub-processors |
| GDPR | Applies as soon as you serve EU or UK users, wherever the company sits: privacy notice, lawful basis, processor agreements, data-subject rights, 72-hour breach notification, and possibly an EU representative |
| Pakistan | No comprehensive data-protection law is in force; the [Personal Data Protection Bill is still a draft](https://www.recordinglaw.com/world-laws/world-data-privacy-laws/pakistan-data-privacy-laws/). Build to GDPR standard anyway |

### Audio and consent

The app processes what the interviewer says. That matters legally even when nothing is stored.

- In the United States, [38 states and DC allow recording with one party's consent, while 11 to 13 require everyone's consent](https://vibe.us/blog/one-party-two-party-consent-states/), including California, Florida, Illinois, Pennsylvania and Washington.
- Under GDPR, transcribing a person's speech is processing their personal data. Some countries, Germany among them, treat covert recording as a criminal matter.
- The product response: a consent reminder at every session start, a ready-made disclosure sentence the user can say or paste, no audio storage, and terms that make the user responsible for consent. Terms reduce your exposure but do not remove it.

### Interview integrity and responsible use

Many employers prohibit live AI help, and detection is rising.

- An analysis of nearly 20,000 interviews found [38.5% of candidates showed signs of cheating](https://www.shrm.org/labs/resources/when-candidates-can-fake-skills-real-time-assessment-design).
- Google's chief executive said the company will add [at least one in-person round](https://www.techspot.com/news/109060-face-face-interviews-making-comeback-age-ai-hiring.html).
- Detection vendors now target named interview assistants.

Recommended stance for the product:

1. An acceptable-use policy and an onboarding screen stating that users must follow each employer's rules and must not use live mode in proctored tests or where AI help is prohibited.
2. Practice comes first in onboarding, pricing and marketing.
3. No "undetectable" claims anywhere.
4. No feature that hides the app from screen sharing or proctoring software.
5. A visible "assistant active" indicator the user can show when assistance is disclosed.

This stance costs some demand. It also lowers three real risks: a payment provider closing the account, platform or legal action, and a reputation that blocks partnerships with universities and bootcamps.

## 15. Milestone roadmap

The MVP takes 18 milestones, about 3,390 hours and 26 weeks with a team of six, with a go/no-go decision after the proof of concept in week 4. Milestones 1–18 are the MVP; milestone 19 starts Phase 2.

&#91;embedded content: MVP roadmap · 26 weeks, go/no-go at week 4\]

Workstreams overlap because backend, desktop and web engineers work in parallel once the proof of concept passes.

### Schedule, effort and cost

Costs use the hourly rates in section 16. Team codes: TL tech lead, BE backend, DE desktop, FE front end, AI AI engineer, UX designer, QA tester, DO DevOps.

| # | Milestone | Weeks | Hours | Team | Cost, PKR (USD) | Depends on |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Research and technical feasibility | 1–2 | 60 | TL, AI | 200,000 (714) | None |
| 2 | Architecture and database design | 1–3 | 80 | TL, BE | 259,000 (925) | 1 |
| 3 | UI/UX design | 1–5 | 160 | UX, FE | 324,000 (1,157) | 1 |
| 4 | Proof of concept | 2–4 | 160 | DE, AI, TL | 490,000 (1,750) | 1 |
| 5 | Backend foundation | 4–8 | 200 | BE, DO | 560,000 (2,000) | 2, 4 |
| 6 | Desktop application foundation | 5–9 | 220 | DE, FE | 596,000 (2,129) | 3, 4 |
| 7 | Audio capturing and transcription | 7–13 | 320 | DE, AI | 960,000 (3,429) | 4, 6 |
| 8 | AI integration | 8–13 | 240 | AI, BE | 704,000 (2,514) | 5 |
| 9 | Real-time interview assistance | 12–16 | 280 | BE, AI, DE, FE | 788,000 (2,814) | 6, 7, 8 |
| 10 | Web application | 9–15 | 240 | FE, BE | 552,000 (1,971) | 3, 5 |
| 11 | Subscription and payment integration | 13–17 | 200 | BE, FE | 530,000 (1,893) | 5, 10 |
| 12 | Administrative dashboard | 15–18 | 140 | FE, BE | 338,000 (1,207) | 11 |
| 13 | Mock interviews and reports | 15–19 | 180 | AI, FE, BE | 484,000 (1,729) | 8, 9 |
| 14 | Testing and quality assurance | 10–22 | 240 | QA, DE, BE | 416,000 (1,486) | Runs alongside 7–13 |
| 15 | Performance optimisation | 19–21 | 100 | DE, AI, BE | 294,000 (1,050) | 9 |
| 16 | Security testing | 20–22 | 80 | TL, BE, DO | 245,000 (875) | 11, 12 |
| 17 | Beta release | 22–24 | 100 | DE, DO, QA | 249,000 (889) | 14, 15, 16 |
| 18 | Production deployment | 25–26 | 80 | DO, BE | 224,000 (800) | 17 |
|  | Project management, 10% | 1–26 | 308 | PM | 677,600 (2,420) |  |
|  | **MVP total** | **26** | **3,388** |  | **8,890,600 (31,752)** |  |
| 19 | Post-launch improvements (Phase 2 start) | 27–34 | 320 | Mixed | 864,000 (3,086) | 18 |

### Objectives, requirements, risks and acceptance

| # | Objective and main tasks | Technical requirements | Main risk | Acceptance criteria |
| --- | --- | --- | --- | --- |
| 1 | Confirm the three riskiest assumptions: capture works, on-device speech is accurate on target accents, answers start fast enough. Shortlist models; open provider accounts; apply to Paddle; brief a privacy lawyer | Test laptops (low and mid-range Windows, one Mac); two hours of accent recordings | Payment provider rejects the product | Written shortlist of models and providers; payment route confirmed or plan B chosen |
| 2 | Final schema, REST contracts, WebSocket protocol, repository scaffold, decision records | Monorepo, Prisma schema v1, shared zod schemas | Over-design | Schema migrates cleanly; contracts signed off by all leads |
| 3 | Wireframes then high-fidelity designs for 13 screen groups; overlay prototype; design tokens | Figma, shared component library | Overlay unreadable under pressure | Clickable prototype tested with five users; answer read correctly within 2 seconds |
| 4 | End-to-end thin slice on Windows and macOS: capture, local speech, one streamed answer | Electron shell, sidecar prototype, one model API | On-device speech too slow on low-end laptops | First words within 1.5 s median on a mid-range laptop; word error rate at or below 12% on the accent set; capture verified with Zoom, Meet and Teams |
| 5 | Platform, auth and users modules; CI/CD; staging and production environments | Docker hosts, PostgreSQL, Redis, secret store | Desktop deep-link sign-in edge cases | Sign-up to desktop sign-in works end to end; auth services have unit tests |
| 6 | Shell, auth client, overlay, hotkeys, storage, updater skeleton | Electron security baseline, signing certificates ordered | Overlay steals focus or drops behind meeting apps | Signed development builds self-update; overlay stays on top of Zoom, Meet and Teams without taking focus |
| 7 | Capture module, voice detection, speech sidecar, model downloader, hardware benchmark, question detector | Native builds per OS, model hosting on object storage | macOS permission and device edge cases; CPU load | 60-minute session without drift or crash on the test matrix; CPU under 25% on the reference laptop; 90% question detection on the test set |
| 8 | Provider adapters, router, prompts, resume and job pipeline, evaluation harness | Accounts with two providers per tier; 100-question evaluation set | Provider latency varies by hour | Bake-off report chooses models; fallback switches within 2 seconds of a provider failure; summaries correct on 20 sample resumes |
| 9 | Gateway, sessions, transcripts, desktop client, cloud speech fallback | Redis session state, shared event schemas | Reconnect and resume bugs | First words within 1.2 s median and 2.5 s at the 95th percentile over 200 questions; session survives a 30-second network drop |
| 10 | Marketing site, auth, onboarding, dashboard, resumes, history, settings | Next.js app, typed API client | Scope creep on marketing pages | All user flows pass automated end-to-end tests |
| 11 | Plans, hour ledger, metering, Paddle and one local gateway, webhooks, billing screens | Approved merchant accounts, sandbox keys | Gateway onboarding delays | Purchases, renewals, refunds and failed payments reconcile to the ledger with no drift across 100 simulated cycles |
| 12 | Admin screens from section 12 | Role guards, audit log | Low | Support resolves the ten most likely tickets without database access; every admin action is logged |
| 13 | Mock interview generator, scoring, report job, screens | Scoring rubric, browser microphone capture | Generic feedback | Ten testers rate feedback at least 4 out of 5 for usefulness |
| 14 | Test plans, automated end-to-end tests, device matrix, regression runs | Playwright, test devices, test accounts on meeting platforms | Hardware coverage gaps | No open critical or high defects; internal crash-free sessions at 99% or better |
| 15 | Profiling, memory and CPU tuning, latency tuning, load test | Load-test rig for 500 concurrent sessions | Late architectural surprises | Targets in sections 5 and 11 met; gateway adds under 100 ms at the 95th percentile under load |
| 16 | Hardening checklist, external penetration test, privacy review, processor agreements | Penetration-test vendor, lawyer review | Findings arrive late | No open high-severity findings; data export and deletion verified |
| 17 | Signing, notarisation, installers, 50–100 invited users, feedback loop | Certificates, update channels, feedback form | SmartScreen and antivirus friction | At least 50 beta users complete a session; crash-free sessions at 99% or better; top ten issues fixed |
| 18 | Production infrastructure, monitoring and alerts, runbooks, backups, support desk | Alerting, status page, support inbox | Launch-day payment issues | Backup restore drill passes; alerts reach the on-call phone; first paid transactions succeed on both payment routes |
| 19 | Screenshot analysis, multilingual speech, referrals, Linux scoping | Vision-capable model, cloud speech for Urdu | Priorities shift with user feedback | Phase 2 backlog ranked by beta data |

### MVP and later phases

- **MVP (milestones 1–18).** Every feature marked MVP in section 3.
- **Phase 2 (months 7–9).** Screenshot and coding analysis, multilingual support, knowledge base, referrals, trend reports, Linux.
- **Later.** Mobile companion, coach accounts, on-device LLM for offline practice, self-hosted inference if volume justifies it.
