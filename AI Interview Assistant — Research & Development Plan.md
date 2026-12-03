# AI Interview Assistant — Research & Development Plan

Nov 24, 2026 · @John

## 1. Executive summary

Build it, but prove three things first: that a payment provider will accept the product, that speech is accurate on Pakistani accents, and that answers start quickly from Pakistan. The proof of concept in week 4 is the go/no-go point, and only about PKR 1.37 million is spent before it.

| Question | Answer |
| --- | --- |
| What we build | A Windows and macOS desktop assistant, a web dashboard and admin, mock interviews and reports. Practice comes first; live help is for interviews where it is permitted |
| Desktop | Electron, React, TypeScript |
| Backend | NestJS modular monolith, PostgreSQL with pgvector, Redis |
| Speech-to-text | Soniox cloud streaming in the MVP, Deepgram fallback; on-device in Phase 2 |
| AI models | Third-party APIs, a fast model for most answers and a stronger one for hard questions. No private LLM below about 38,000 interview hours a month |
| Speed target | First words in 1.5 s median, 3.0 s at the 95th percentile |
| Screen sharing | Option, on by default, that hides the assistant window from screen sharing. Reliable on Windows 10 (2004+) and 11; may be visible on macOS 15 and later |
| Design | Polish comparable to established products such as AIApply, with our own brand (section 13) |
| AI and speech cost | About PKR 79 (USD 0.28) per interview hour in the MVP; about PKR 25 in Phase 2 |
| Gross margin | 72% at 1,000 subscribers using 10 hours each, before refunds, team and tax; 59–66% with a Pakistan-weighted plan mix |
| Launch market | Pakistan first, through a registered company; international after launch |
| Pricing | PKR 2,500 (5 h), 6,000 (15 h) and 20,000 (30 h) a month plus hour packs. PKR 20,000–25,000 suits Premium only. Under price pressure from AIApply (section 9) |
| Payments | Safepay for launch, XPay as backup; Creem, Paddle or Polar later, whichever approves |
| MVP effort | 3,344 hours, 26 weeks, PKR 8.75 million (USD 31,300); PKR 10.5 million with 20% contingency, plus PKR 2.1–4.4 million of external costs |
| Break-even | About 265–290 paying subscribers with a post-launch team of PKR 1.1 million a month; about 455–540 if few Pakistani customers choose Premium |

**Main risks.** A payment provider refuses or closes the account; employers restrict live assistance; people cancel once hired; accuracy or speed falls short in Pakistan; rivals offer unlimited or unmetered use for about USD 19–20 a month. AI cost is not among them.

**Evidence.** Prices and policies link to their sources. Key speech, model, payment and signing facts were read on vendor pages on 24 November 2026; some competitor and market figures come from third parties and are marked as such. Usage, staffing, conversion and effort figures are estimates. Legal and tax points need professional review.

## 2. Market and competitor analysis

Live interview copilots sell for USD 20–150 a month, or USD 2–38 per interview hour on credits, and the most common complaints are lag, misheard questions and billing. That leaves room for a product that is faster, honest about limits and priced for Pakistan. All PKR figures use PKR 280 per USD (open-market selling rate, 18 Nov 2026).

### Pricing and platforms

| Product | Monthly (USD) | Monthly (PKR) | Annual, per month | Pay-as-you-go | Free tier | Platforms |
| --- | --- | --- | --- | --- | --- | --- |
| [Cluely](https://ophyai.com/blog/career-advice/ai-interview-copilot-pricing-comparison) | 19.99 Pro; 149.99 with screen-share hiding | 5,600; 42,000 | 11.99; 44.99 | None | Limited daily responses | macOS, Windows 11, iPhone |
| [Parakeet AI](https://www.parakeet-ai.com/) | 99.90 on its own page (24 Nov 2026); 149.90 seen by a third party (Sep 2026) | 28,000–42,000 | 33.33 | 1 credit (about 1 hour) USD 38; 15 for USD 177 | 10 sessions of 10 min | Windows, macOS, Chrome |
| [Final Round AI](https://www.finalroundai.com/blog/final-round-ai-pricing) | "25+" on its own [pricing page](https://www.finalroundai.com/pricing) (24 Nov 2026); 90 (Jul) and 150 (Sep) seen earlier | 25,200–42,000 | 25 (USD 300 upfront) | None | One 10-min trial | macOS, Windows |
| [AIApply Interview Buddy](https://support.aiapply.co/en/articles/15692812-pricing-billing) | 19 (separate from its 29 Toolkit plan) | 5,320 | 8.25 (USD 99 upfront) | None | Unclear; sources conflict | Windows 10/11, macOS (14.2+ recommended) |
| LockedIn AI | 54.99 promo (109.98 list); 119.99 Professional | 15,400–33,600 | Not published | Credit plan 69.99 | 5-min sessions, 60 min a day | Windows, macOS, web, iOS, Android, Chrome |
| Verve AI | 44.99 Standard; 84.99 Pro | 12,600; 23,800 | 16.99; 34.99 | None | Three 15-min sessions | macOS, Windows, browser |
| Sensei AI | 89 | 24,920 | 24 | None | 10–15 min sessions | Web (Chrome) |
| CoPilot Interview | 14.99–49.99 | 4,200–14,000 | 199.99 a year, 30 sessions a month | 1 hr USD 5.99; 5 hrs 19.99; 15 hrs 34.99 | 10-min sessions, 2 a day | Windows 10+, macOS 12+ |
| AceRound AI | 39.90 for a 30-day pass | 11,170 | No subscription | 60 min USD 9.90; 600 min 59.90 | 30 min | Windows, macOS, browser |
| LinkJob AI | 99.99 | 28,000 | 29.99 | Lifetime 999.99 | 30-min trial | macOS, Windows, Linux |
| [Interview Coder](https://www.interviewcoder.co/blog/parakeet-ai-review) | 299 | 83,720 | Lifetime 799 | None | Free tier | Windows, macOS |

Rows without their own link come from the [OphyAI comparison of 11 tools](https://ophyai.com/blog/career-advice/ai-interview-copilot-pricing-comparison), checked on 29 Sep 2026. OphyAI and Interview Coder are competitors, so confirm at each vendor's checkout before quoting these prices.

### Interview Buddy by AIApply

You confirmed that the "Interview Buddy" in the brief is the live-interview tool from [AIApply](https://aiapply.co/), a job-search suite with resume, cover-letter, auto-apply and mock-interview tools.

| Topic | Finding |
| --- | --- |
| Price | [USD 19 a month or USD 99 a year](https://support.aiapply.co/en/articles/15692812-pricing-billing), charged in USD and sold separately from the Toolkit plan (USD 29 a month, USD 144 a year), which holds mock interviews |
| Usage limits | None published; a third-party review describes unlimited interviews and session length |
| Platforms | [Windows 10/11 64-bit, and macOS with 14.2 or later recommended](https://github.com/AiApply/interview-buddy-releases). Audio from the other speaker may not work on macOS 13 to 14.1 |
| Meeting apps | [Zoom, Google Meet, Microsoft Teams and other browser-based platforms](https://aiapply.co/interview-answer-buddy); it recommends Zoom in Chrome rather than the Zoom app |
| Features | Real-time answer suggestions from resume and job description, transcripts, post-interview feedback |
| Audio | Its release page says it transcribes "you and the other speaker"; a [third-party review](https://copilotinterview.com/blog/how-does-aiapply-work) says it captures only the interviewer. Conflict not resolved |
| Languages | Ten listed by the same review, including Hindi but **not Urdu**; AIApply's launch post claimed 20 |
| Screen sharing | Its page says it "can stay hidden during screen sharing". We offer a similar option, with an honest status display (sections 11 and 18) |
| Technology | Framework, speech provider and models are not published. `.nupkg` and `RELEASES` update files suggest a Squirrel-style Windows updater, which is an inference. Version 0.2.0 is marked latest |
| Reviews | AIApply overall shows about 4.1–4.3 on Trustpilot depending on date and page. Complaints concern refunds, support and add-on pricing. A competitor's review says fees are generally non-refundable. No Interview Buddy-specific review set was found |
| Latency | No figure published |

What it means for us:

- **Its price is the toughest benchmark.** Reportedly unlimited use at PKR 5,320 a month undercuts our 15-hour Pro plan at PKR 6,000, and its annual plan works out at PKR 2,310 a month, below our 5-hour Basic plan.
- **Our advantages** are PKR prices with cards, wallets and Raast, Urdu if testing confirms it, mock interviews in the same plan, hour packs with no subscription, clear refunds and published speed.
- **Its macOS limits match ours**, which supports the macOS 14.2 minimum. Its signed Windows installer can still trigger SmartScreen warnings, so plan for the same.

### What the products do

| Capability | Cluely | Parakeet AI | Final Round AI | AIApply Interview Buddy |
| --- | --- | --- | --- | --- |
| Live answers from call audio | Yes | Yes | Yes | Yes |
| Resume or document context | File upload, custom instructions | Document upload | Resume, job description, sample answers | Resume, job description |
| Coding interview help | General screen assistant | Yes | Yes, from screen captures | Not published |
| Mock interviews | No | One 10-min mock on free tier | Yes, with feedback | Separate Toolkit plan |
| Post-interview report | Meeting notes | Not verified | Transcripts, scores, speech clarity | Feedback |
| Languages | Not verified | Not verified | 91 claimed | 10 listed, no Urdu |
| Screen-share hiding | USD 149.99 tier only | Claimed; needs manual Zoom setting | Higher tiers only | Claimed |

### Complaints and gaps

- **Lag.** A Business Insider hands-on test [reported by eesel](https://www.eesel.ai/blog/cluely-reviews) found 5–10 seconds between a question and Cluely's suggestion. Cluely advertises 300 ms.
- **Misheard questions.** Trustpilot reviewers quoted in the [Interview Coder review](https://www.interviewcoder.co/blog/parakeet-ai-review) say Parakeet often fails to understand the question.
- **Mid-call failure.** One Parakeet user reported the tool freezing when credit ran out during a live interview.
- **Billing.** Hard cancellation, refused refunds and prices hidden until sign-up recur across Cluely, Parakeet, Final Round AI and AIApply reviews.
- **Overstated stealth.** Parakeet's own FAQ admits its process shows in Task Manager. Detection vendors now target these tools by name.
- **Linux.** Only one of the eleven tools in the comparison (LinkJob AI) ships a Linux app.
- **No local pricing.** I found none that bills in PKR or accepts JazzCash, Easypaisa or Raast.

### Technology evidence

No competitor publishes its architecture. What is verifiable: [Parakeet names its models](https://www.parakeet-ai.com/) (Gemini 3.5 Flash-Lite by default, with GPT and Claude options), a security researcher reported a flaw in Cluely's Electron app, and most products ship Windows and macOS desktop apps (Sensei AI is web-only). Treat any claim about their stack beyond this as an assumption.

### Where we can win

1. Answer in under 2 seconds to first word (median), measured and shown in the app.
2. Never cut off mid-session: warn at 10 and 2 minutes, then finish the session on grace minutes.
3. Clear billing: PKR prices, local wallets, one-click cancel, hour bundles that roll over.
4. Practice-first product (mock interviews, reports) so value does not depend on live use alone.
5. On-device speech-to-text in Phase 2, so audio can stay on the device.

## 3. Product requirements and MVP scope

The MVP is a Windows and macOS desktop assistant that hears the interview, detects each question and streams a personalised answer, plus a web dashboard, billing and a basic mock-interview mode. Everything below is technically feasible with current tools; the hard part is system-audio capture, not the AI.

### Users and goals

- **Job seeker (primary).** Uploads a resume and job description, practises with mock interviews, uses the assistant where permitted, reviews a report afterwards.
- **Admin (internal).** Manages users, plans, coupons, usage, refunds and AI spend.

### Success measures for the MVP

- First answer words on screen within 1.5 s (median) and 3.0 s (95th percentile) of the question ending. Phase 2 target with on-device speech: 1.2 s median.
- Question detected correctly in 90% of cases on a 200-question test set.
- Crash-free sessions above 99%.
- AI and speech cost below PKR 85 per interview hour on routed plans and PKR 150 on Premium.

### Feature scope

Complexity: S = under 40 hours, M = 40–120 hours, L = over 120 hours.

| Feature | Phase | Complexity | How it is built |
| --- | --- | --- | --- |
| System audio and microphone capture | MVP | L | Electron loopback capture on Windows and macOS, two separate channels |
| Real-time transcription | MVP | L | Cloud streaming speech (Soniox) relayed through the backend; second provider as fallback |
| Speaker separation | MVP | S | By channel: system audio is the interviewer, microphone is the user |
| Automatic question detection | MVP | M | Rules plus a small classifier, run on the backend on finished utterances |
| Real-time answer suggestions | MVP | M | Streamed from the backend AI router over WebSocket |
| Context-aware follow-ups | MVP | M | Rolling summary plus the last few turns in every prompt |
| Resume and CV upload | MVP | S | PDF or DOCX parsed to text, summarised once, stored encrypted |
| Job description analysis | MVP | S | Pasted text or URL, summarised into role, skills and keywords |
| Personalised answers | MVP | M | Resume and job summary sit in the cached prompt prefix |
| Behavioural answers (STAR) | MVP | S | Answer mode in the prompt, using stories extracted from the resume |
| Technical interview assistance | MVP | S | Answer mode with concise definitions, trade-offs and examples |
| Floating assistant window | MVP | M | Always-on-top, resizable, adjustable opacity and font size |
| Hide assistant from screen sharing | MVP | S | Content protection set before the window appears, status shield, self-test on Windows, warning on macOS (section 11) |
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
| On-device speech-to-text | Phase 2 | L | Streaming model in a native sidecar for English on capable machines; cloud elsewhere |
| Multilingual support | Phase 2 | M | Cloud speech models for Urdu, Hindi, Arabic and others; answers in the chosen language |
| Multi-interviewer diarization | Phase 2 | M | Cloud diarization or a local speaker-embedding model |
| Interview preparation knowledge base | Phase 2 | M | User notes and company research in pgvector, retrieved per question |
| Referral system | Phase 2 | M | Referral codes, credit ledger, fraud checks |
| Performance reports with trends | Phase 2 | M | Scores across sessions, filler words, pace, topic coverage |
| Linux desktop app | Phase 2 | M | PipeWire or PulseAudio monitor capture; AppImage and deb |
| On-device LLM option | Future | L | Small local model for offline practice only |
| Mobile companion app | Future | L | Practice and history on phone |
| Coach and team accounts | Future | L | Career coaches and bootcamps managing several candidates |
| Self-hosted inference | Future | L | Only above roughly 38,000 interview hours a month (section 8) |

### Out of scope for the MVP

- Hiding the app from task lists, the dock or proctoring and assessment software. Only the assistant window is kept out of screen sharing.
- Recording and storing raw audio. The MVP keeps text only.
- On-device speech-to-text (Phase 2), Linux, mobile, team accounts.

## 4. Recommended technology stack

Keep your proposed stack with four changes: Redis is required from day one, speech-to-text uses a cloud provider in the MVP with an on-device sidecar in Phase 2, PostgreSQL carries vectors through pgvector, and the web app and admin are one Next.js project. Linux waits for Phase 2.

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

Electron wins for the MVP because system audio is the riskiest feature and Electron already solves it on both target systems. The [Electron documentation](https://www.electronjs.org/docs/latest/api/desktop-capturer) covers loopback audio through `setDisplayMediaRequestHandler`, and since Electron 39 it uses Apple's CoreAudio Tap API on macOS 14.2 and later. Tauri's memory advantage is real but inconsistent across tests ([Tech Insider](https://tech-insider.org/tauri-vs-electron-desktop-app-framework-2026/), [Better Stack](https://betterstack.com/community/guides/scaling-nodejs/tauri-vs-electron-vs-deno-vs-electrobun/)), and the Phase 2 speech model will dominate memory either way. Revisit Tauri after launch if users complain about footprint.

### Final stack

| Layer | Choice | Why |
| --- | --- | --- |
| Desktop shell | Electron (current stable), React, TypeScript, Tailwind, shadcn/ui | As proposed |
| Speech-to-text (MVP) | Soniox real-time, relayed by the backend; Deepgram as fallback | Low price, diarization included, Urdu supported; keys and metering stay on the server |
| On-device speech (Phase 2) | Sidecar process: sherpa-onnx with a streaming model such as Nemotron | Removes the largest variable cost; keeps audio on the device |
| Voice activity detection | Silero VAD (ONNX) in a utility process | Small, accurate, MIT licence |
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

In the MVP the desktop captures two audio channels and streams them to the backend, which relays them to the speech provider, detects questions and streams answers back. Audio is processed in memory and never stored. AI and speech cost about PKR 79 per interview hour. Phase 2 moves English speech-to-text onto capable machines, cutting that to about PKR 25 and keeping audio on the device.

```mermaid
flowchart LR
  subgraph Desktop["Desktop app (Electron)"]
    CAP["Audio capture: system + mic"] --> VAD["Local VAD and level check"]
    VAD --> RT["Realtime client"]
    OV["Floating overlay"]
    OND["On-device speech (Phase 2)"]
  end
  subgraph API["Backend (NestJS modular monolith)"]
    GW["WebSocket gateway"] --> STTR["Speech relay"]
    STTR --> QD["Question detection"]
    QD --> AIR["AI router"]
    USE["Usage metering"]
    BIL["Billing and webhooks"]
  end
  RT -- "audio frames" --> GW
  OND -. "text only" .-> GW
  STTR <--> SP["Soniox / Deepgram"]
  AIR <--> LLM["LLM providers"]
  GW -- "transcript and answer tokens" --> OV
  GW --> USE
  API --> PG[("PostgreSQL + pgvector")]
  API --> RD[("Redis")]
  API --> OBJ[("Object storage")]
  WEB["Next.js web and admin"] --> API
  PAY["Payment providers"] --> BIL
```

The desktop app holds no provider keys. Every model call goes through the backend AI router, which owns prompts, context, caching, metering and the choice of model.

### Pipeline stages and latency targets

Targets are medians, measured from the moment the interviewer stops speaking.

| # | Stage | Runs on | Method | Target |
| --- | --- | --- | --- | --- |
| 1 | Audio capture | Device | 16 kHz mono, 20 ms frames, one stream per channel | 20 ms |
| 2 | Preprocessing | Device | Resample and normalise gain; echo handling on the microphone only | under 5 ms |
| 3 | Voice activity detection and end of speech | Device and speech provider | Silero VAD gates idle periods; end of speech after 500 ms of silence, 300 ms if the text already reads as a question | 300–500 ms |
| 4 | Transcription | Speech provider, via backend | Streaming partial text while speaking; final text at end of speech, including the relay hop | 150–350 ms |
| 5 | Speaker separation | By channel | System audio is the interviewer, microphone is the user | 0 ms |
| 6 | Question detection | Backend | Question words, punctuation, imperative patterns ("tell me about"), then a small classifier only when unclear | under 50 ms |
| 7 | Context extraction | Backend | Last six turns plus rolling summary from Redis | under 10 ms |
| 8 | Resume and job retrieval | Backend | Summaries live in the cached prompt; optional top-3 chunks from pgvector | under 20 ms |
| 9 | Model first token | Provider | Fast model, reasoning off, cached prefix | 350–600 ms |
| 10 | Stream to desktop | Network | WebSocket through an EU region | 100–150 ms |
|  | **End of question to first words** |  | Sum of stages: 1.0–1.7 s | **about 1.5 s; 3.0 s at the 95th percentile** |

The model target depends on which model wins the bake-off. Artificial Analysis measures [Gemini 2.5 Flash-Lite without reasoning at 0.37 s](https://artificialanalysis.ai/models/gemini-2-5-flash-lite) to first answer token, but [GPT-6 Luna without reasoning at 1.29 s](https://artificialanalysis.ai/models/gpt-6-luna), which would push the median to about 1.9–2.3 s. Claude Haiku 5.5 with thinking off has no published figure I could find. [BenchLM lists 0.43 s median latency on Groq](https://benchlm.ai/hosts/groq) but does not say whether that is first-token time. Reasoning must be off for live answers. None of these figures was measured from Pakistan, so milestone 4 must measure them.

Two interface choices make the wait feel shorter. The detected question appears on the overlay at once, and the answer opens with a one-line headline before the supporting points.

### Keeping latency and cost down

| Technique | What we do |
| --- | --- |
| Voice activity detection | Detects end of speech and pauses long idle periods. It does not remove silence cost where a provider bills connection time, as AssemblyAI does; Soniox's rule must be confirmed |
| Intelligent question detection | The model is called only for interviewer questions, never for small talk or the user's own speech |
| Local audio processing | Phase 2: on-device speech-to-text removes the largest variable cost |
| Token optimisation | Answers capped at about 150 words; structured bullets; no restating the question |
| Conversation summarisation | Every 10 turns the transcript is folded into a 200-token summary |
| Context window management | Prompt holds summary, last six turns, resume and job summaries: about 5,000 tokens in total |
| Prompt caching | System prompt, resume and job summary form a stable prefix billed at about one tenth of the input price |
| Semantic caching | Common questions ("tell me about yourself") are pre-generated at session start and served instantly |
| Retrieval (RAG) | Only for long resumes and the Phase 2 knowledge base; short resumes fit in the prompt |
| Model routing | Fast model by default; stronger model for coding, system design and long answers |
| Connection pooling | Keep-alive HTTP/2 connections to providers; one WebSocket per session |
| Speculative start | Once partial text clearly reads as a question, the answer starts early and is cancelled if the speaker continues |
| Server-side request limit | At most 90 answers per session hour and one running answer per session, so a modified client cannot run up cost |
| Request deduplication | A repeated or rephrased question within 20 seconds reuses the running answer |
| Streaming | Tokens are forwarded as they arrive; the user can stop generation with a hotkey |

## 6. AI models: third-party API or private LLM

Use third-party APIs. A fast small model costs about PKR 5 per interview hour and a mix of fast and stronger models about PKR 12, while two rented GPUs cost about PKR 446,000 a month before a single user connects. A private LLM does not pay back below roughly 38,000 interview hours a month.

### Hosted models

Prices are USD per million tokens, read from provider pages in November 2026. "Per interview hour" assumes 30 answers an hour, each with 3,000 cached and 2,000 fresh input tokens and 400 output tokens, plus classifier, summary and report calls on a cheap model.

| Model and host | Input | Cached input | Output | Speed | PKR per interview hour | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| [Claude Haiku 5.5](https://www.neoteo.com/en/anthropic-launches-claude-haiku-55-with-tiered-api-pricing) (Anthropic) | 0.10 | 0.01 | 0.50 | about 237 tokens/s | 5.4 | Price applies to prompts up to 100,000 tokens; 1M context |
| [GPT-6 Luna](https://developers.openai.com/api/docs/pricing.md) (OpenAI) | 0.10 | 0.01 | 0.50 | about 135 tokens/s | 5.4 | Run with reasoning off |
| [Gemini 2.5 Flash-Lite](https://ai.google.dev/gemini-api/docs/pricing) (Google) | 0.10 | 0.01 | 0.40 | 0.37 s first token, reasoning off | 5.0 | 1M context; [no shutdown date announced](https://aistudio.google.com/docs/deprecations); never use the free tier, which may use data for product improvement |
| Gemini 3.1 Flash-Lite (Google) | 0.25 | 0.025 | 1.50 | Not measured here | about 12 | Do not build on it: shutdown 7 May 2027 |
| gpt-oss-120b on Groq | 0.15 | 0.075 | 0.60 | about 500 tokens/s | 8.2 | Open weights; 131K context; 250,000 tokens-per-minute limit on demand, roughly 90 concurrent sessions |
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
| [RunPod](https://www.runpod.io/pricing) L40S 48 GB | USD 1.09/hour secure (0.79 community), about PKR 222,800 a month each | Fits a 20–30B model; two needed for failover |
| RunPod A100 80 GB / H100 80 GB | USD 2.09 / 2.89 per hour (secure, PCIe) | Needed for 70B-class and larger |
| Hetzner GEX44 (20 GB GPU) | EUR 232 a month plus EUR 114 setup (not verified: the original source page is gone) | Only 8–14B models; too weak for answer quality |
| Vast.ai | Cheaper than RunPod, variable hosts | Experiments only; no uptime guarantee |
| AWS, Google Cloud, Azure GPUs | Typically 2–4 times RunPod for the same card (estimate) | Only if you need their compliance programmes |
| Serverless GPU | Pay per second | Cold starts of several seconds or more rule it out for live answers |
| On-device LLM | No server cost | 4–8B models at 10–30 tokens/s on typical laptops; quality too low for live answers; possible for offline practice later |

### Break-even for self-hosting

- Two L40S GPUs, the minimum for failover: PKR 445,600 a month.
- API cost with the recommended routing: PKR 11.6 per interview hour.
- Break-even on GPU rent alone: about 38,400 interview hours a month.
- Break-even including one MLOps engineer at PKR 400,000 a month: about 72,900 hours.

On GPU rent alone, these scenarios cross the line: 1,000 subscribers at 50 hours, 5,000 at 10 hours or more, and 10,000 at 5 hours or more. With an engineer, only 5,000 at 20 hours or more and 10,000 at 10 hours or more do. Two GPUs may not carry peak load at those volumes, which raises the threshold further. A 20–30B open model on those GPUs is also expected to answer worse than the hosted models, and API volume discounts become available. Reassess when usage passes 70,000 interview hours a month.

Open-weight licences differ: gpt-oss, most Qwen releases and DeepSeek weights are permissive, while Llama and Gemma carry their own terms. Check the licence of the exact version before any commercial deployment.

### Recommendation

1. **Fast tier, about 80% of answers.** Pick one of Claude Haiku 5.5, Gemini Flash-Lite, GPT-6 Luna or gpt-oss-120b on Groq after a bake-off in the proof of concept: first-token time measured from the EU region, and blind quality ratings on 100 real interview questions.
2. **Strong tier, about 20%.** GPT-6.1 Terra or a Sonnet-class model for coding, system design and screenshots.
3. **Fallback.** A second provider for each tier behind a circuit breaker.
4. **Privacy.** Use paid tiers only, request zero data retention where offered, and avoid providers that process data in jurisdictions your customers would object to.

## 7. Speech-to-text and audio capture

Use cloud streaming speech-to-text in the MVP, with Soniox as the lead candidate and Deepgram as fallback. Two Soniox streams cost PKR 67 per interview hour. Move English speech onto capable computers in Phase 2, after measuring speed and accuracy on typical Pakistani laptops.

### Hosted streaming speech-to-text

| Service | USD per hour | PKR per hour | Languages | Notes |
| --- | --- | --- | --- | --- |
| [Soniox](https://soniox.com/pricing) real-time (v6) | 0.12 | 34 | 60+, including Urdu | **Lead candidate.** Diarization included; US, EU and Japan regions. [Default limit of 10 concurrent streams](https://docs.soniox.com/stt/rt/limits-and-quotas) (five interviews) and 300 minutes per stream; request an increase before beta |
| [AssemblyAI](https://www.assemblyai.com/pricing) 3.7 Realtime | 0.30 | 84 | Several | Current model. Billed on connection time, including silence; diarization adds USD 0.12. The older USD 0.15 model is marked replaced |
| [Deepgram](https://deepgram.com/pricing) Nova-3 streaming | 0.29 promo, 0.46 regular | 81–129 | 60+ | **Fallback.** 150 concurrent streams by default; sub-300 ms claimed; diarization is an add-on |
| Deepgram Flux | 0.39 promo | 109 | English, multilingual variant | Built-in turn detection |
| AssemblyAI Universal-3.6 Pro Realtime | 0.45 | 126 | 32 | Now listed as previous generation |
| Google Gemini 3.5 Transcribe Live | 0.54 | 151 | 85+ | No speaker labels in live mode |
| Speechmatics real-time enhanced | 0.54 | 151 | Many | Diarization included |
| [OpenAI](https://developers.openai.com/api/docs/pricing.md) gpt-realtime-whisper | 1.02 | 286 | Many | Expensive for this use |
| Azure real-time transcription | 1.60 | 448 | Many | Most expensive listed |
| Groq Whisper large-v3-turbo | 0.04 | 11 | 99, including Urdu | Not streaming: send each finished utterance; fine for question detection |

Google, Speechmatics and Azure rates come from [Soniox's comparison table](https://soniox.com/compare/stt/pricing), which is a competitor's page. [AWS Transcribe](https://aws.amazon.com/transcribe/pricing/) streaming is USD 0.60 an hour (PKR 168) in its published example. Accuracy claims conflict because most benchmarks are run by vendors, and no neutral test on South Asian accents was found.

### On-device models (Phase 2)

| Model | Languages | Accuracy | Licence | Fit |
| --- | --- | --- | --- | --- |
| [NVIDIA Parakeet TDT 0.6B v3](https://openwhispr.com/blog/parakeet-vs-whisper-vs-nemotron) | 25 European | 6.34% average word error rate | CC-BY-4.0 | **Batch model, not streaming**; useful for final passes, not live partial text |
| [NVIDIA Nemotron Speech Streaming](https://arxiv.org/abs/2604.14493v2) (quantised) | English | 8.20% streaming word error rate | NVIDIA open model terms | **Phase 2 lead candidate.** True streaming, 0.56 s latency, under 1 GB. Speed was measured on 32 server cores, so test on laptops |
| Whisper large-v3-turbo (whisper.cpp, faster-whisper) | 99, including Urdu | About 7–8% | MIT | Needs Apple Silicon or a GPU for comfortable live use |
| Whisper small or base | 99 | Clearly lower | MIT | Fallback for old CPUs |
| Moonshine v2 | English | Below Parakeet | MIT | Tiny; very low latency |

### Recommended audio architecture

**MVP**

1. Capture system audio and microphone as two separate 16 kHz streams.
2. Run Silero VAD locally to detect end of speech, check signal levels and pause long idle periods.
3. Send both streams to the backend over the session WebSocket. The backend relays them to Soniox and returns partial and final text.
4. Switch to Deepgram automatically if Soniox fails.
5. Keep audio in memory only. Reconcile provider usage logs with the hour ledger every day.
6. In the proof of concept, measure word error rate on two hours of your own recordings with Pakistani and Indian English accents, plus Urdu. Choose the provider on that result, not on vendor benchmarks.

**Phase 2**

7. Add a sidecar running a streaming model (Nemotron first) for English, downloaded on first use (about 700 MB).
8. Benchmark each machine. Use on-device speech only where it runs at least twice real time with 8 GB of memory or more; otherwise stay on cloud.
9. Test merging both channels into one cloud stream to halve speech cost. Ship it only if accuracy holds when people talk over each other.

### Capture challenges by operating system

| System | How capture works | Limits |
| --- | --- | --- |
| Windows 10 and 11 | WASAPI loopback through Electron's display-media handler; no permission prompt | Captures all system sound, including notifications; per-app capture needs a native module; Bluetooth headsets drop quality in call mode |
| macOS 14.2 and later | CoreAudio Tap through Electron 39+; needs the `NSAudioCaptureUsageDescription` key and a user permission | Permission must be granted before the first interview. Without it the track is silent and no error is raised, so the level check is mandatory; test after every macOS update |
| macOS 13 to 14.1 | Screen and System Audio Recording permission | Extra permission prompt |
| macOS 12 and earlier | Not supported without a virtual audio driver | Out of scope |
| Linux | Electron loopback is not supported; use a PipeWire or PulseAudio monitor source | Phase 2; varies by distribution |

Because capture happens at the operating-system level, the app works with Zoom, Google Meet, Microsoft Teams and any browser-based platform without per-platform integration. Three cross-platform issues need explicit handling: echo when the user is on speakers, devices changing mid-call, and sleep or resume during a session.

## 8. Cost analysis in PKR

In the MVP an interview hour costs about PKR 79 (USD 0.28) in AI and speech services, falling to about PKR 25 in Phase 2 if 80% of hours use on-device speech. At 1,000 subscribers using 10 hours a month, the MVP design costs about PKR 1.54 million a month against PKR 5.5 million of revenue, a 72% gross margin. Speech-to-text is the largest single variable cost.

Exchange rate: PKR 280 per USD, rounded from the open-market selling rate of PKR 279.75 on 18 November 2026 ([Mettis Global](https://mettisglobal.news/PKR-continues-winning-streak-USD-slips-to-27655-65096)); the interbank rate was 276.55. Research date: 24 November 2026. Soniox, OpenAI, Anthropic, RunPod, Deepgram and Safepay prices were read on vendor pages; some other prices come from third parties and are marked as such. Usage per hour, infrastructure sizes, support staffing and revenue per user are my estimates.

### Cost per interview hour

| Architecture | Speech (USD) | LLM (USD) | Total USD | PKR per hour | PKR per minute |
| --- | --- | --- | --- | --- | --- |
| **A. MVP (recommended): Soniox on both streams, routed LLM** | 0.240 | 0.041 | 0.28 | 78.8 | 1.31 |
| A2. Same design on AssemblyAI 3.7 Realtime | 0.600 | 0.041 | 0.64 | 179.6 | 2.99 |
| **B. Phase 2: 80% of hours on device, rest on Soniox, routed LLM** | 0.048 | 0.041 | 0.09 | 25.0 | 0.42 |
| C. All on-device speech, fast model only | 0 | 0.019 | 0.02 | 5.4 | 0.09 |
| Premium plan in the MVP: Soniox, strong model on every answer | 0.240 | 0.264 | 0.50 | 141.2 | 2.35 |
| Premium plan in Phase 2 | 0.048 | 0.264 | 0.31 | 87.4 | 1.46 |
| D. Fully self-hosted | Fixed GPU rent | Fixed GPU rent | From PKR 1,068,000 a month for three GPUs and one engineer |  |  |

The 80% on-device share in B is an assumption. At 50% the cost is PKR 45 an hour, and at 30% it is PKR 59.

### Monthly AI and speech cost, MVP architecture

PKR, with USD in brackets. Multiply by about 0.32 for the Phase 2 design.

| Subscribers | 1 h per user | 5 h | 10 h | 20 h | 50 h |
| --- | --- | --- | --- | --- | --- |
| 10 | 800 (3) | 3,900 (14) | 7,900 (28) | 15,800 (56) | 39,400 (141) |
| 100 | 7,900 (28) | 39,400 (141) | 78,800 (281) | 157,600 (563) | 394,000 (1,407) |
| 500 | 39,400 (141) | 197,000 (704) | 394,000 (1,407) | 788,000 (2,814) | 1,970,000 (7,036) |
| 1,000 | 78,800 (281) | 394,000 (1,407) | 788,000 (2,814) | 1,576,000 (5,629) | 3,940,000 (14,071) |
| 5,000 | 394,000 (1,407) | 1,970,000 (7,036) | 3,940,000 (14,071) | 7,880,000 (28,143) | 19,700,000 (70,357) |
| 10,000 | 788,000 (2,814) | 3,940,000 (14,071) | 7,880,000 (28,143) | 15,760,000 (56,286) | 39,400,000 (140,714) |

### Fixed monthly costs

PKR per month. Payment fees assume 5% plus PKR 100 per transaction on average revenue of PKR 5,500 per subscriber. No GPU infrastructure is needed in the recommended design. Refunds and chargebacks are not included; reserving 4% of revenue would lower every margin below by 4 points.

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

PKR per month for the MVP architecture, with cost per subscriber in brackets.

| Subscribers | 1 h | 5 h | 10 h | 20 h | 50 h |
| --- | --- | --- | --- | --- | --- |
| 10 | 26,000 (2,554) | 29,000 (2,869) | 33,000 (3,263) | 41,000 (4,051) | 64,000 (6,415) |
| 100 | 154,000 (1,541) | 186,000 (1,856) | 225,000 (2,250) | 304,000 (3,038) | 540,000 (5,402) |
| 500 | 433,000 (867) | 591,000 (1,182) | 788,000 (1,576) | 1,182,000 (2,364) | 2,364,000 (4,728) |
| 1,000 | 829,000 (829) | 1,144,000 (1,144) | 1,538,000 (1,538) | 2,326,000 (2,326) | 4,690,000 (4,690) |
| 5,000 | 3,379,000 (676) | 4,955,000 (991) | 6,925,000 (1,385) | 10,865,000 (2,173) | 22,685,000 (4,537) |
| 10,000 | 6,656,000 (666) | 9,808,000 (981) | 13,748,000 (1,375) | 21,628,000 (2,163) | 45,268,000 (4,527) |

### Revenue and gross profit

Revenue assumes PKR 5,500 average per subscriber: 55% on Basic, 35% on Pro, 10% on Premium (section 9). Gross profit is revenue minus every cost above; it excludes the development team.

| Subscribers | Monthly revenue, PKR (USD) | Cost at 5 h | Gross profit at 5 h | Margin | Cost at 10 h | Gross profit at 10 h | Margin |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 10 | 55,000 (196) | 29,000 | 26,000 | 48% | 33,000 | 22,000 | 41% |
| 100 | 550,000 (1,964) | 186,000 | 364,000 | 66% | 225,000 | 325,000 | 59% |
| 500 | 2,750,000 (9,821) | 591,000 | 2,159,000 | 79% | 788,000 | 1,962,000 | 71% |
| 1,000 | 5,500,000 (19,643) | 1,144,000 | 4,356,000 | 79% | 1,538,000 | 3,962,000 | 72% |
| 5,000 | 27,500,000 (98,214) | 4,955,000 | 22,545,000 | 82% | 6,925,000 | 20,575,000 | 75% |
| 10,000 | 55,000,000 (196,429) | 9,808,000 | 45,192,000 | 82% | 13,748,000 | 41,252,000 | 75% |

At 50 hours per user the margin falls to 2–18% from 100 subscribers up in the MVP design, and is negative at 10 subscribers. That is why no plan should be unlimited. The revenue mix also matters: the 10% of subscribers on Premium bring 37% of revenue. If only 3% choose Premium (60% Basic, 37% Pro), average revenue falls from about PKR 5,500 to PKR 4,320.

**Pakistan-first sensitivity.** Premium at PKR 20,000 is hard to sell locally, so test lower mixes. Figures are for the MVP design; break-even uses the same PKR 1.1 million team.

| Plan mix (Basic / Pro / Premium) | Average revenue, PKR | Gross margin at 1,000 subscribers, 5 h | 10 h | Break-even subscribers, 5 h | 10 h |
| --- | --- | --- | --- | --- | --- |
| 55 / 35 / 10 (base case) | 5,500 | 79% | 72% | 264 | 290 |
| 60 / 37 / 3 | 4,320 | 75% | 66% | 352 | 399 |
| 75 / 24 / 1 | 3,515 | 70% | 59% | 456 | 539 |

Treat the middle row as the planning case until real sales data exists.

### Architectures compared at 1,000 subscribers and 10 hours each

| Architecture | AI and speech, PKR | Total monthly cost, PKR (USD) | Gross margin | Cost per interview hour, all-in |
| --- | --- | --- | --- | --- |
| **A. MVP: Soniox, routed LLM (recommended)** | 788,000 | 1,538,000 (5,493) | 72% | PKR 154 |
| **B. Phase 2: 80% on device** | 250,000 | 1,000,000 (3,573) | 82% | PKR 100 |
| C. On-device speech, fast model only | 54,000 | 804,000 (2,871) | 85% | PKR 80 |
| D. Fully self-hosted (4 GPUs, 1 engineer) | 1,291,000 | 2,041,000 (7,290) | 63% | PKR 204 |

Option C is cheapest but gives weaker answers on coding and design questions and no support for other languages. Moving from A to B saves about PKR 538,000 a month at this size, which justifies the Phase 2 work once usage reaches a few thousand hours a month.

### Break-even points

- **Operating break-even.** With a post-launch team costing PKR 1.1 million a month, the MVP design covers its running costs at about 265 paying subscribers at 5 hours each, or 290 at 10 hours.
- **Development payback.** Labour with 20% contingency costs about PKR 10.5 million (section 16). At 1,000 subscribers and 10 hours, the business clears about PKR 2.9 million a month after the team, repaying that in about 3.7 months. Including external costs it takes 4.4–5.2 months. Reaching 1,000 subscribers is the hard part, and acquisition cost is not modelled.
- **Phase 2 on-device speech.** At 1,000 subscribers and 10 hours, its PKR 600,000 build cost returns in about five weeks if 80% of hours qualify.
- **Self-hosted LLM.** About 38,400 interview hours a month on GPU rent alone; 72,900 with an engineer.
- **Self-hosted speech on a GPU.** One L40S replaces Soniox from about 3,300 hours a month on rent alone; two for failover plus an engineer need about 12,600. Stream capacity per GPU is untested. On-device speech is cheaper than both.

### Maximum sustainable usage per plan

Hours a month that keep 75% margin on the plan price after payment fees, before fixed costs. Basic uses the fast model, Pro the routed models and Premium the strong model. Mock interviews are estimated at PKR 17 each (20 minutes, one cloud stream, fast model).

| Plan | Price, PKR | Cost per live hour, MVP | Hours at 75% margin, MVP | Hours at 75% margin, Phase 2 | Launch cap | Margin at cap, MVP | Margin at cap plus all mocks, MVP |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Basic | 2,500 | 72.6 | 5 h | 21 h | 5 h | 76% | 70% |
| Pro | 6,000 | 78.8 | 14 h | 43 h | 15 h | 74% | 62% |
| Premium | 20,000 | 141.2 | 27 h | 44 h | 30 h | 73% | 65% |

**Launch caps (decided): Basic 5 h, Pro 15 h, Premium 30 h.** They rise towards 20 and 50 hours if Phase 2 on-device speech delivers. Average use will sit below the caps, so these margins are worst cases.

**Lower-cost option to test in the proof of concept.** Transcribing only the interviewer halves speech cost: PKR 45 an hour on routed models instead of 79. Pro would keep 75% margin to 24 hours. The cost is weaker follow-ups and no feedback on the user's own spoken answers, so it could be a "light" live mode, with both channels kept for mock interviews and reports.

A single Premium user running 8 hours on 22 days would cost about PKR 24,900 in a month, more than the Premium price. Shared accounts multiply that. Every plan therefore carries an hour cap and a one-active-session limit.

## 9. Pricing, subscriptions and payments

PKR 20,000–25,000 a month fits the Premium tier and international buyers, not the entry price. Launch in Pakistan first with a PKR 2,500 Basic plan and hour packs, add USD prices through a merchant of record after launch, and cap every plan by hours.

### Why not PKR 20,000 as the base price

- It equals USD 71–89, the month-to-month price of Sensei AI and Final Round AI, while Cluely Pro sells at USD 19.99 and Verve AI at USD 16.99 a month on annual billing.
- The average full-stack developer salary in Pakistan is [Rs 113,380 a month on Indeed](https://pk.indeed.com/career/full-stack-developer/salaries/Pakistan). PKR 20,000 is 18% of that.
- Costs allow a far lower entry price: a 5-hour Basic plan costs about PKR 590 to serve in the MVP, including payment fees and before mock interviews.

### Recommended plans

| Plan | Pakistan | International | Live hours | Mock interviews | Models |
| --- | --- | --- | --- | --- | --- |
| Free trial | Free | Free | 20 minutes, once | 1 | Fast |
| Hour pack | PKR 2,000 for 3 h; PKR 5,500 for 10 h | USD 15 for 3 h; USD 40 for 10 h | Valid 12 months | 2 per hour bought | Routed |
| Basic | PKR 2,500 a month | USD 12 | 5 | 10 | Fast |
| Pro | PKR 6,000 a month | USD 29 | 15 | 40 | Routed: fast plus strong |
| Premium | PKR 20,000 a month | USD 79 | 30 | 100 | Strong model first, priority support |
| Annual | 10 times the monthly price | Same | Same per month | Same | Same |
| Extra hours | PKR 500 an hour | USD 3 | Added to any plan |  |  |

Hour packs suit candidates with one or two interviews and sit at the low end of competitors' credit prices (USD 2–38 an hour). Single hours are not sold because the fixed fee per transaction eats too much of a small sale. Unused plan hours roll over for one month. International prices apply after the Pakistan launch.

### Price pressure from AIApply

AIApply's Interview Buddy costs USD 19 a month (PKR 5,320) or USD 99 a year (PKR 2,310 a month) with no published limit, and Cluely Pro costs USD 19.99. Ten hours of use costs us about PKR 790, so rivals can afford generous allowances at that price.

| Option | Margin at full 15 h, live only | Trade-off |
| --- | --- | --- |
| **Keep Pro at PKR 6,000 (decided 3 Dec 2026)** | **74%** | Dearer than AIApply with a limit; must win on PKR payment, Urdu, mocks and trust |
| Test Pro at PKR 4,500 in beta | 66% | Below AIApply's monthly price; 52% if all 40 mocks are used too |
| Match unlimited | Uncontrolled | Not recommended before Phase 2 |

Pro stays at PKR 6,000. Basic at 5 hours for PKR 2,500 is also exposed to AIApply's annual price, so its value must come from mock interviews and preparation.

### Payment providers

**Customers in Pakistan**

| Provider | Methods | Fees | Recurring | Role |
| --- | --- | --- | --- | --- |
| [Safepay](https://getsafepay.pk/pricing) | Cards, wallets, Raast | Cards 2.9% + PKR 30 (international +0.3%); wallets 1.5%; Raast up to 1.5%; PKR 3,000 per dispute; no setup fee | Yes, no extra fee; not with Routing | **First choice** |
| [XPay](https://xpay.postexglobal.com/) (PostEx) | Cards, wallets, bank transfer, Google Pay | Quoted by sales | Yes, saved cards and retries | **Backup for subscriptions** |
| [Rapid Gateway](https://rapidgateway.pk/resources/best-payment-gateway-pakistan) | Cards, wallets, Raast | 2.5% cards, 2% wallets (its own figures) | Invoicing only confirmed | Backup for hour packs |
| PayFast | Cards, wallets, bank, Raast | Quoted by sales | Not confirmed | Raast specialist |
| PayPro | Invoicing | Quoted by sales | Claimed | Optional |
| JazzCash, Easypaisa direct | Wallets | About 1.5–2.5% (third party) | Conflicting claims | Use through Safepay first |
| Bank acquiring (Bank Alfalah, HBL) | Mostly cards | Negotiated | Claimed for Alfalah | Later, at volume |

**International customers**

| Provider | Pakistani sellers | Fees | Concern |
| --- | --- | --- | --- |
| [Creem](https://docs.creem.io/merchant-of-record/supported-countries) | Yes, bank payout | 3.9% + USD 0.40 | May pay only to personal accounts; generative AI products are restricted and essay mills are prohibited |
| [Paddle](https://www.paddle.com/help/start/intro-to-paddle/which-countries-are-supported-by-paddle) | Not on its unsupported list; payout route unconfirmed | 5% + USD 0.50 | [Prohibits](https://www.paddle.com/help/start/intro-to-paddle/what-am-i-not-allowed-to-sell-on-paddle) "certifications and exam preparation services" and deceptive practices; the screen-share option makes refusal more likely |
| [Polar](https://polar.sh/docs/merchant-of-record/supported-countries) | Yes | 5% + USD 0.50, +1.5% on non-US cards, plus payout fees | ["Resume, hiring, or exam tools"](https://polar.sh/docs/merchant-of-record/acceptable-use) get closer review |
| [Freemius](https://freemius.com/help/documentation/selling-with-freemius/supported-countries.md) | Yes; confirm which payout method works | 3.8% + USD 0.50 plus gateway fees | USD 100 minimum payout; bans deceptive AI content |
| Safepay international cards | Yes | 3.2% + PKR 30 | You handle foreign VAT and sales tax |
| Payoneer Checkout | Reported, not confirmed | Up to 3.99% plus a fixed fee | Eligibility unclear |
| US or UK company with Stripe | Indirectly | About USD 297–500 to form a US company, plus Stripe fees | Approval not guaranteed; extra tax and compliance work |

**Not available:** [Stripe](https://stripe.com/global) directly, Dodo Payments and PayPal receiving do not serve Pakistani sellers. [Lemon Squeezy](https://docs.lemonsqueezy.com/help/getting-started/supported-countries) is closed to new sign-ups and shuts down on 31 March 2027.

Recommended set-up: launch on Safepay, with XPay as backup. Safepay approval in writing is the launch dependency. Apply to Creem, Paddle and Polar during milestone 1 as well, with an accurate product description, so international sales can follow; keep Freemius as a fourth option and use whichever approves in writing on the best terms. International integration moves to milestone 19. Wallet and Raast customers buy prepaid packs and 30-day passes, because automatic renewal on those methods is not confirmed. Keep providers behind one adapter interface. 

**Company documents.** You are applying as a registered company. If it is a private limited company, [Safepay asks for](https://safepay.helpscoutdocs.com/article/152-list-of-documents-you-need-to-provide-safepay) an SECP-certified certificate of incorporation, SECP-certified Form I/II (under one year old) or Form A (over one year), CNICs or passports of all directors, shareholders and ultimate owners, a bank account maintenance certificate in the company's name under three months old, and the company's NTN certificate. A partnership needs its notarised deed instead. Creem's note that it may support only personal accounts matters more for a company, so confirm it first.

The cost model budgets 5% plus PKR 100 across all channels.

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

The backend is one NestJS modular monolith with 19 modules, about 970 build hours, one PostgreSQL database and one Redis instance. Each module below can be assigned to a developer as a unit; module boundaries are strict so any of them can be split out later.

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
| `realtime` | Real-time communication | WebSocket gateway, token handshake, heartbeats, backpressure, reconnect and resume, one active session per account, per-session answer limit | auth, sessions, usage | 60 | 9 |
| `stt` | Speech relay | Relay both audio channels, Soniox and Deepgram adapters, automatic failover, concurrency limits, daily reconciliation with provider logs | realtime (gateway skeleton) | 60 | 7 |
| `questions` | Question detection | Rules plus small classifier on finished utterances, manual trigger, debounce, speculative start | stt | 30 | 7 |
| `transcripts` | Transcription management | Store utterances as encrypted text, rolling summary job | realtime, ai | 30 | 9 |
| `plans-billing` | Subscription management | Plan catalogue, subscription state machine, hour ledger, entitlements, coupons, rollover | users | 60 | 11 |
| `payments` | Payment processing | Safepay adapter behind a common interface (XPay or a merchant of record can be added), checkout creation, signed idempotent webhooks, refunds, invoices | plans-billing | 60 | 11 |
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
  stt/           relay, adapters (soniox, deepgram), failover, reconciliation
  questions/     rules, classifier
  transcripts/   utterances, summary job
  plans-billing/ plans, subscriptions, ledger, coupons
  payments/      adapters (safepay, merchant-of-record), webhooks, refunds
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
| `document_chunks` | ordinal, content\_encrypted, embedding (vector) | documents |
| `interview_sessions` | mode (live, mock), company, role, language, stt\_mode, status, started\_at, ended\_at, billable\_seconds, summary | users, documents |
| `utterances` | seq, speaker, text\_encrypted, started\_ms, ended\_ms, is\_question | interview\_sessions |
| `answers` | model, tier, token counts, ttft\_ms, cost\_usd, text\_encrypted, rating | interview\_sessions, utterances |
| `consent_records` | type, policy\_version, session\_id, accepted\_at, ip\_hash | users, interview\_sessions |
| `reports` | scores (jsonb), strengths, improvements, suggested\_answers | interview\_sessions (1:1) |
| `usage_daily` | date, live\_seconds, mock\_seconds, llm\_cost\_usd, stt\_cost\_usd | users |
| `ai_requests` | purpose, provider, model, tokens, latency\_ms, cost\_usd, status | users, sessions; monthly partitions, kept 90 days |
| `feature_flags` | key, value (jsonb), updated\_by |  |
| `app_releases` | platform, version, channel, min\_supported, url, signature, rollout\_percent |  |
| `audit_logs` | actor\_id, action, target\_type, target\_id, ip, meta | users |
| `notifications`, `analytics_events` | type or name, payload, timestamps | users |

Entity relationships in one line: a user has many devices, documents, sessions, payments and ledger entries, and at most one active subscription; a session has many utterances and answers and one report; a document has many chunks.

```mermaid
erDiagram
  USERS ||--o{ DEVICES : has
  USERS ||--o{ DOCUMENTS : uploads
  USERS ||--o{ INTERVIEW_SESSIONS : runs
  USERS ||--o{ SUBSCRIPTIONS : holds
  USERS ||--o{ MINUTE_LEDGER : accrues
  USERS ||--o{ CONSENT_RECORDS : gives
  PLANS ||--o{ SUBSCRIPTIONS : defines
  SUBSCRIPTIONS ||--o{ PAYMENTS : generates
  DOCUMENTS ||--o{ DOCUMENT_CHUNKS : splits_into
  INTERVIEW_SESSIONS ||--o{ UTTERANCES : contains
  INTERVIEW_SESSIONS ||--o{ ANSWERS : produces
  INTERVIEW_SESSIONS ||--o| REPORTS : yields
  UTTERANCES ||--o{ ANSWERS : triggers
  INTERVIEW_SESSIONS ||--o{ AI_REQUESTS : makes
```

### REST API

All routes sit under `/v1` and return JSON. Access tokens go in the `Authorization` header.

| Area | Endpoints |
| --- | --- |
| Auth | `POST /auth/register`, `/auth/login`, `/auth/google`, `/auth/refresh`, `/auth/logout`, `/auth/verify-email`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/desktop/authorize`, `/auth/desktop/token` |
| Users | `GET /me`, `PATCH /me`, `GET /me/settings`, `PATCH /me/settings`, `DELETE /me`, `POST /me/export`, `GET /me/devices`, `DELETE /me/devices/:id` |
| Documents | `POST /documents`, `POST /documents/job-description`, `GET /documents`, `GET /documents/:id`, `DELETE /documents/:id` |
| Sessions | `POST /sessions`, `GET /sessions`, `GET /sessions/:id`, `PATCH /sessions/:id`, `DELETE /sessions/:id`, `POST /sessions/:id/consent`, `POST /sessions/:id/end`, `GET /sessions/:id/transcript`, `GET /sessions/:id/report`, `POST /answers/:id/rating` |
| Mock | `POST /mock-sessions`, `GET /mock-sessions/:id` |
| Billing | `GET /plans`, `GET /billing/subscription`, `GET /billing/usage`, `GET /billing/invoices`, `POST /billing/checkout`, `POST /billing/cancel`, `POST /billing/coupons/validate` |
| Webhooks | `POST /webhooks/:provider` |
| App | `GET /app/config`, `GET /app/releases/latest` |
| Admin | `GET /admin/users`, `GET /admin/users/:id`, `POST /admin/users/:id/credits`, `POST /admin/users/:id/suspend`, `GET /admin/subscriptions`, `POST /admin/payments/:id/refund`, `/admin/coupons` (CRUD), `/admin/flags`, `/admin/ai-routing`, `/admin/releases` (CRUD), `GET /admin/metrics/overview`, `GET /admin/metrics/costs`, `GET /admin/audit-logs` |

### WebSocket events

One connection per session at `wss://api.<domain>/v1/realtime`, authenticated with a short-lived session ticket. Messages are JSON except audio frames. `utterance.final` from the client is used only with Phase 2 on-device speech.

| Direction | Event | Payload | Purpose |
| --- | --- | --- | --- |
| Client to server | `session.start` | sessionId, sttMode, clientVersion | Open or resume a session |
| Client to server | `utterance.final` | seq, speaker, text, startedMs, endedMs | Phase 2: finished utterance from on-device speech |
| Client to server | `answer.request` | seq or text | Manual "ask now" trigger |
| Client to server | `answer.cancel` | answerId | Stop generation |
| Client to server | `audio.frame` (binary) | channel, seq, PCM chunk | Audio for the speech relay |
| Client to server | `session.pause`, `session.resume`, `session.end` |  | Lifecycle; pausing stops metering |
| Server to client | `session.ready` | remainingSeconds, config | Handshake complete |
| Server to client | `transcript.partial`, `transcript.final` | seq, speaker, text | Live transcript |
| Server to client | `question.detected` | seq, text, confidence | Question found by the backend |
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

The desktop app is an Electron shell that captures audio and streams it to the backend: 16 work packages and about 690 build hours. The native speech sidecar is a Phase 2 package of about 200 hours. Windows 10/11 and macOS 14.2+ ship in the MVP; Linux follows in Phase 2.

### Modules

| Module | Process | Responsibility and main tasks | Hours | Milestone |
| --- | --- | --- | --- | --- |
| Proof of concept | All | Capture both channels, transcribe through Soniox and Deepgram, stream one answer, on Windows and macOS | 80 | 4 |
| `shell` | Main | App lifecycle, single-instance lock, tray, window management, custom protocol for deep links, IPC with context isolation and an allow-listed preload | 50 | 6 |
| `auth-client` | Main | Sign-in in the system browser with PKCE, tokens in the OS keychain through `safeStorage`, silent refresh | 30 | 6 |
| `hotkeys` | Main | Configurable global shortcuts: start, pause, ask now, clear, hide; conflict detection | 20 | 6 |
| `storage` | Main | Encrypted local settings and cache; no transcripts kept on disk by default | 20 | 6 |
| `updater` | Main | Signed update feed, staged rollout, forced minimum version | 20 | 6 |
| `overlay-ui` | Renderer | Floating window: always on top, frameless, resizable, opacity and font controls, question plus streamed answer, status lights | 50 | 6 |
| `capture-privacy` | Main | Content protection on the overlay before first show, shield status, Windows self-test by capturing its own screen, macOS warning, settings toggle | 30 | 6 |
| `main-ui` | Renderer | Session setup, settings, permission onboarding, audio device test | 30 | 6 |
| `audio-capture` | Renderer and main | Loopback and microphone streams, device selection and hot-swap, per-OS permission flows, resampling to 16 kHz mono in an AudioWorklet, echo handling | 110 | 7 |
| `vad` | Utility process | Silero VAD, level check, adaptive end-of-speech logic | 30 | 7 |
| `stt-client` | Utility process | Audio framing, buffering, reconnect and replay, device hot-swap, fallback status | 60 | 7 |
| `realtime-client` | Renderer | WebSocket client, reconnect with resume, event handling, offline states | 40 | 9 |
| `overlay-ui` live states | Renderer | Streaming render, cancel, history scroll, quota warnings | 40 | 9 |
| `telemetry` and tuning | All | Crash reporting, per-stage latency metrics, memory and CPU optimisation | 40 | 15 |
| `packaging` | Build | electron-builder, Windows and macOS signing, notarisation, installers, update channels | 40 | 17 |
| `stt-sidecar` (Phase 2, not in the total) | Native child process | sherpa-onnx runtime, streaming model, model download with checksum, hardware benchmark, crash restart | 200 | 19 |

### Project structure

```
apps/desktop/
  src/main/        shell, auth-client, hotkeys, storage, updater
  src/preload/     typed, allow-listed IPC bridge
  src/renderer/
    overlay/       floating assistant window
    app/           setup, settings, onboarding
    audio/         capture, worklets, device manager
    realtime/      WebSocket client, state store
  src/utility/     VAD, speech client
  sidecar/         Phase 2: on-device speech runtime (native binary per OS)
  build/           electron-builder config, entitlements, icons
```

### Platform plan

| Topic | Plan |
| --- | --- |
| Operating systems | Windows 10/11 x64 first, macOS 14.2+ on Apple Silicon and Intel second, both in the MVP; Linux in Phase 2 |
| System audio | Electron loopback on both systems (section 7); a device test screen proves capture before the first interview |
| Microphone permission | Requested during onboarding with a plain explanation; macOS needs usage-description keys and hardened-runtime entitlements |
| Background processing | VAD and audio streaming run in a utility process; the renderer only draws. The Phase 2 sidecar runs at below-normal priority |
| Floating window | One overlay window, remembered position per display, never steals focus from the meeting app |
| Screen-share privacy | `setContentProtection(true)` before the overlay is first shown. Windows 10 version 2004+ and Windows 11 remove it from capture; older Windows shows a black box, so the option is blocked there. On macOS, apps using ScreenCaptureKit still capture the window ([Electron documentation](https://www.electronjs.org/docs/latest/api/browser-window)), so the app shows "May be visible" unless tests prove otherwise. Test matrix: `docs/milestone-1/screen-share-hiding-test-plan.md` |
| Global shortcuts | Registered through Electron; defaults avoid common meeting-app shortcuts; user can rebind |
| Backend communication | TLS 1.2+ only, certificate validation on, short-lived WebSocket tickets, no provider keys in the app |
| Local storage | Tokens in the OS keychain; settings encrypted; model files verified by checksum |
| Authentication | Browser-based sign-in with PKCE and a deep link back to the app; devices can be revoked from the web dashboard |
| Answer streaming | Tokens appended to the overlay as they arrive; first paint target under 50 ms after receipt |
| Automatic updates | electron-updater against object storage; 10%, 50%, 100% rollout; forced update for breaking protocol changes |
| Packaging | NSIS installer for Windows, signed DMG for macOS, separate builds per architecture |
| Code signing | Apple Developer Program (USD 99 a year) with notarisation, enrolled as an organisation; confirm current requirements, such as a D-U-N-S number, in milestone 1. On Windows, an OV certificate at USD 150–300 a year; Microsoft's cheaper Artifact Signing [is not offered to Pakistani organisations](https://learn.microsoft.com/en-us/azure/artifact-signing/quickstart) for public trust. Expect SmartScreen warnings until download reputation builds |
| Crash reporting | Sentry for main, renderer and utility processes; no transcript text in reports |
| Memory and CPU targets | Under 250 MB idle; under 450 MB and 12% of a four-core CPU during an MVP interview. Phase 2 with a local model: about 1 GB and under 25% |
| Cross-platform testing | Matrix of Windows 10, Windows 11, macOS 14, macOS 15 and the current macOS, on low- and mid-range hardware, against Zoom, Meet and Teams with speakers, wired and Bluetooth headsets |

### Known platform limits

- Screen-share hiding cannot stop a photo of the screen, a share of the overlay window itself, or assessment tools that look for hidden overlays. Microsoft states the mechanism is not a security feature.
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
| `settings` | `(app)` | Profile, answer style and language, custom instructions, screen-share privacy, devices, data export and deletion | 25 | 10 |
| `billing` | `(app)` | Plans, checkout (Safepay at launch), usage meter, invoices, cancel, coupon entry | 50 | 11 |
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
| Settings | Web and desktop | Answer style, language, custom instructions, hotkeys, overlay look, screen-share privacy and test, devices, data controls |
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
- A single status light shows listening, thinking or answering, and a shield icon shows whether the window is hidden from screen sharing.
- No dialogs, toasts or layout shifts during a session; quota warnings appear in the status bar.
- Default text size 16 px, adjustable 14–22 px; minimum window 320 by 200 px.

### Design system and quality bar

**Benchmark.** The product must look as polished as established tools such as AIApply: clean layouts, clear hierarchy, generous spacing, consistent components and believable trust signals. Match that standard, not their brand. Do not copy their logo, colours, illustrations, page layouts or wording; trade dress and copyright apply.

| Element | Specification |
| --- | --- |
| Brand | Own name, logo and accent colour, chosen in milestone 3 after a trademark check |
| Components | shadcn/ui on Radix primitives in a shared `packages/ui`, used by web and desktop; Lucide icons |
| Typography | Bricolage Grotesque for headlines and large numbers; Atkinson Hyperlegible Next for all interface text, chosen for legibility under stress (round 2, 3 Dec 2026). Body 15 px; overlay answer 17 px |
| Colour | Ink, ajrak indigo for actions, cool paper backgrounds, and marigold used only to highlight the key phrase in live answers; madder for errors, leaf for success. Visual idea: the jaali lattice. Tokens in `docs/milestone-3/design-tokens.json` |
| Spacing and shape | 4 px grid, 8–12 px radius, subtle borders rather than heavy shadows |
| Motion | 150–200 ms transitions; none during live answers except streaming text; respects reduced-motion settings |
| Live overlay | Dark translucent panel, default 380 × 240 px. Header: status light, shield and timer. Then the detected question, a bold one-line headline answer and up to three short points. Footer: hotkey hints and hours left |
| Marketing site | Product video in the first screen, PKR pricing, real testimonials only, and no user-count claims until they are true |
| Accessibility | WCAG 2.2 AA contrast, full keyboard navigation, visible focus, screen-reader labels, reduced motion |
| Responsive | Web layouts at 360, 768 and 1280 px; desktop app checked at 100%, 125% and 150% Windows scaling and on Retina screens |
| Localisation | All strings externalised; right-to-left layout ready for Urdu in Phase 2 |

**Quality gates.** Milestone 3 delivers Figma designs for all 13 screen groups, a clickable prototype, design tokens and a component library. A professional designer leads it, and five target users test the prototype; at least four must find the overlay answer within 2 seconds. Every release is checked against the Figma designs before beta.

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
| Data minimisation | No raw audio is stored by us. In the MVP, audio is streamed through the backend to the speech provider and held in memory only; transcripts of both speakers are stored as encrypted text until retention ends. With Phase 2 on-device speech, audio stays on the computer but transcript text is still sent to the backend |
| Retention | Transcripts 30 days by default, user-selectable 0, 7, 30 or 90; request logs without content 90 days; backups 30 days; payment records as tax law requires |
| User control | Delete one session, delete all history, export data, delete account; hard deletion within 30 days including object storage |
| AI providers | Paid API tiers only, zero-retention options where offered, signed data-processing agreements that forbid training or reuse, public list of sub-processors. Soniox's training policy and certifications must be confirmed in its agreement |
| GDPR | Applies as soon as you serve EU or UK users, wherever the company sits: privacy notice, lawful basis, processor agreements, data-subject rights, 72-hour breach notification, and possibly an EU representative |
| Pakistan | No comprehensive data-protection law is in force; the [Personal Data Protection Bill is still a draft](https://www.recordinglaw.com/world-laws/world-data-privacy-laws/pakistan-data-privacy-laws/). Build to GDPR standard anyway |
| EU AI Act | Article 50 transparency duties are [reported in force since 2 August 2026](https://elevateconsult.com/insights/eu-ai-act-article-50-icp-impact/). Label AI output and have counsel confirm our role |

### Audio and consent

The app processes what the interviewer says. That matters legally even when nothing is stored.

- In the United States, [38 states and DC allow recording with one party's consent, while 11 to 13 require everyone's consent](https://vibe.us/blog/one-party-two-party-consent-states/), including California, Florida, Illinois, Pennsylvania and Washington.
- Under GDPR, transcribing a person's speech is processing their personal data. Some countries, Germany among them, treat covert recording as a criminal matter.
- [Otter.ai and Granola face lawsuits](https://news.bloomberglaw.com/ip-law/ai-notetaking-poses-wiretapping-discovery-and-ethical-pitfalls) over transcription without everyone's consent. Courts disagree on whether a vendor that may reuse the data counts as an eavesdropper.
- Launching in Pakistan does not remove these duties. Many users will interview with US, UK or EU employers, and the interviewer's local law can still apply.
- The product response: a consent reminder at every session start, stored as a consent record, a ready-made disclosure sentence the user can say or paste, no audio storage, and terms that make the user responsible for consent. Terms reduce your exposure but do not remove it.

### Interview integrity and responsible use

Many employers prohibit live AI help, and detection is rising.

- An analysis of nearly 20,000 interviews found [38.5% of candidates showed signs of cheating](https://www.shrm.org/labs/resources/when-candidates-can-fake-skills-real-time-assessment-design).
- Google's chief executive said the company will add [at least one in-person round](https://www.techspot.com/news/109060-face-face-interviews-making-comeback-age-ai-hiring.html).
- Detection vendors now target named interview assistants.

Recommended stance for the product:

1. An acceptable-use policy and an onboarding screen stating that users must follow each employer's rules and must not use live mode in proctored tests or where AI help is prohibited.
2. Practice comes first in onboarding, pricing and marketing.
3. No "undetectable" claims anywhere. Describe the option as keeping private notes out of screen sharing on supported systems.
4. The option to hide the assistant window from screen sharing shows its true status: hidden on Windows 10 version 2004+ and Windows 11, "may be visible" on macOS unless tests prove otherwise. The app itself is never hidden from task lists, the dock or other software.
5. A visible "assistant active" indicator the user can show when assistance is disclosed.

Offering screen-share hiding (decided 3 December 2026) increases three risks: a payment provider refusing or closing the account, platform or legal action, and a reputation that blocks partnerships with universities and bootcamps. Describe the option fully in every payment application and get the lawyer's view before beta (`docs/milestone-1/lawyer-brief.md`).

## 15. Milestone roadmap

The MVP takes 18 milestones, about 3,340 hours and 26 weeks with a team of six, with a go/no-go decision after the proof of concept in week 4. Milestones 1–18 are the MVP; milestone 19 starts Phase 2.

```mermaid
gantt
  title MVP roadmap, 26 weeks (started 3 Dec 2026; later dates assume no slip)
  dateFormat YYYY-MM-DD
  axisFormat %d %b
  section Validate
  M1 Research             :2026-12-03, 2w
  M2 Architecture         :2026-12-03, 3w
  M3 UI/UX                :2026-12-03, 5w
  M4 Proof of concept     :2026-12-10, 3w
  Go / no-go              :milestone, 2026-12-30, 0d
  section Build
  M5 Backend foundation   :2026-12-24, 5w
  M6 Desktop foundation   :2026-12-31, 5w
  M7 Audio and speech     :2027-01-14, 7w
  M8 AI integration       :2027-01-21, 6w
  M9 Real-time assistance :2027-02-18, 5w
  M10 Web application     :2027-01-28, 7w
  M11 Payments            :2027-02-25, 5w
  M12 Admin               :2027-03-11, 4w
  M13 Mocks and reports   :2027-03-11, 5w
  section Release
  M14 QA                  :2027-02-04, 13w
  M15 Performance         :2027-04-08, 3w
  M16 Security            :2027-04-15, 3w
  M17 Beta                :2027-04-29, 3w
  M18 Launch              :2027-05-20, 2w
```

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
| 6 | Desktop application foundation | 5–9 | 250 | DE, FE | 686,000 (2,450) | 3, 4 |
| 7 | Audio capturing and transcription | 7–13 | 290 | DE, BE, AI | 858,000 (3,064) | 4, 5, 6 |
| 8 | AI integration | 8–13 | 240 | AI, BE | 704,000 (2,514) | 5 |
| 9 | Real-time interview assistance | 12–16 | 240 | BE, AI, DE, FE | 672,000 (2,400) | 6, 7, 8 |
| 10 | Web application | 9–15 | 240 | FE, BE | 552,000 (1,971) | 3, 5 |
| 11 | Subscription and payment integration | 13–17 | 200 | BE, FE | 530,000 (1,893) | 5, 10 |
| 12 | Administrative dashboard | 15–18 | 140 | FE, BE | 338,000 (1,207) | 11 |
| 13 | Mock interviews and reports | 15–19 | 180 | AI, FE, BE | 484,000 (1,729) | 8, 9 |
| 14 | Testing and quality assurance | 10–22 | 240 | QA, DE, BE | 416,000 (1,486) | Runs alongside 7–13 |
| 15 | Performance optimisation | 19–21 | 100 | DE, AI, BE | 294,000 (1,050) | 9 |
| 16 | Security testing | 20–22 | 80 | TL, BE, DO | 245,000 (875) | 11, 12 |
| 17 | Beta release | 22–24 | 100 | DE, DO, QA | 249,000 (889) | 14, 15, 16 |
| 18 | Production deployment | 25–26 | 80 | DO, BE | 224,000 (800) | 17 |
|  | Project management, 10% | 1–26 | 304 | PM | 668,800 (2,389) |  |
|  | **MVP total** | **26** | **3,344** |  | **8,753,800 (31,264)** |  |
| 19 | Post-launch improvements (Phase 2 start, including 200 h for on-device speech and international payments) | 27–38 | 520 | Mixed | 1,464,000 (5,229) | 18 |

### Objectives, requirements, risks and acceptance

| # | Objective and main tasks | Technical requirements | Main risk | Acceptance criteria |
| --- | --- | --- | --- | --- |
| 1 | Confirm the three riskiest assumptions: capture works, cloud speech is accurate on target accents, answers start fast enough. Shortlist models; open provider accounts; request a Soniox concurrency increase; apply to Safepay, Creem, Paddle and Polar; brief a privacy lawyer | Test laptops (low and mid-range Windows, one Mac); two hours of accent recordings | Safepay rejects the product | Written shortlist of models and providers; payment route confirmed or plan B chosen |
| 2 | Final schema, REST contracts, WebSocket protocol, repository scaffold, decision records | Monorepo, Prisma schema v1, shared zod schemas | Over-design | Schema migrates cleanly; contracts signed off by all leads |
| 3 | Wireframes then high-fidelity designs for 13 screen groups; overlay prototype; design tokens | Figma, shared component library | Overlay unreadable under pressure | Clickable prototype tested with five users; answer read correctly within 2 seconds |
| 4 | End-to-end thin slice on Windows and macOS: capture, cloud speech through a relay, one streamed answer; speech and model bake-off | Electron shell, relay prototype, two speech and three model APIs | Latency from Pakistan misses the target | First words within 1.8 s median from Pakistan on a mid-range laptop; word error rate at or below 12% on the accent set; capture verified with Zoom, Meet and Teams |
| 5 | Platform, auth and users modules; CI/CD; staging and production environments | Docker hosts, PostgreSQL, Redis, secret store | Desktop deep-link sign-in edge cases | Sign-up to desktop sign-in works end to end; auth services have unit tests |
| 6 | Shell, auth client, overlay, screen-share privacy, hotkeys, storage, updater skeleton | Electron security baseline, signing certificates ordered | Overlay steals focus or drops behind meeting apps | Signed development builds self-update; overlay stays on top of Zoom, Meet and Teams without taking focus; overlay hidden from full-screen shares on Windows 11 |
| 7 | Capture module, voice detection, speech client, backend speech relay with failover, question detection | Soniox and Deepgram accounts with enough concurrency | macOS permission and device edge cases; provider limits | 60-minute session without drift or crash on the test matrix; CPU under 12% on the reference laptop; failover within 2 seconds; 90% question detection on the test set |
| 8 | Provider adapters, router, prompts, resume and job pipeline, evaluation harness | Accounts with two providers per tier; 100-question evaluation set | Provider latency varies by hour | Bake-off report chooses models; fallback switches within 2 seconds of a provider failure; summaries correct on 20 sample resumes |
| 9 | Gateway, sessions, transcripts, desktop client, answer limits | Redis session state, shared event schemas | Reconnect and resume bugs | First words within 1.5 s median and 3.0 s at the 95th percentile over 200 questions; session survives a 30-second network drop |
| 10 | Marketing site, auth, onboarding, dashboard, resumes, history, settings | Next.js app, typed API client | Scope creep on marketing pages | All user flows pass automated end-to-end tests |
| 11 | Plans, hour ledger, metering, Safepay behind a common interface, webhooks, billing screens | Approved merchant accounts, sandbox keys | Gateway onboarding delays | Purchases, renewals, refunds and failed payments reconcile to the ledger with no drift across 100 simulated cycles |
| 12 | Admin screens from section 12 | Role guards, audit log | Low | Support resolves the ten most likely tickets without database access; every admin action is logged |
| 13 | Mock interview generator, scoring, report job, screens | Scoring rubric, browser microphone capture | Generic feedback | Ten testers rate feedback at least 4 out of 5 for usefulness |
| 14 | Test plans, automated end-to-end tests, device matrix, regression runs | Playwright, test devices, test accounts on meeting platforms | Hardware coverage gaps | No open critical or high defects; internal crash-free sessions at 99% or better |
| 15 | Profiling, memory and CPU tuning, latency tuning, load test | Load-test rig for 500 concurrent sessions | Late architectural surprises | Targets in sections 5 and 11 met; gateway adds under 100 ms at the 95th percentile under load |
| 16 | Hardening checklist, external penetration test, privacy review, processor agreements | Penetration-test vendor, lawyer review | Findings arrive late | No open high-severity findings; data export and deletion verified |
| 17 | Signing, notarisation, installers, 50–100 invited users, feedback loop | Certificates, update channels, feedback form | SmartScreen and antivirus friction | At least 50 beta users complete a session; crash-free sessions at 99% or better; top ten issues fixed |
| 18 | Production infrastructure, monitoring and alerts, runbooks, backups, support desk | Alerting, status page, support inbox | Launch-day payment issues | Backup restore drill passes; alerts reach the on-call phone; first paid transactions succeed through Safepay |
| 19 | On-device speech, international payments, screenshot analysis, multilingual speech, referrals, Linux scoping | Streaming speech model in a sidecar, vision-capable model, cloud speech for Urdu | Laptops too slow; priorities shift with user feedback | On-device speech at least twice real time and within 2 points of cloud word error rate on qualifying machines; backlog ranked by beta data |

### MVP and later phases

- **MVP (milestones 1–18).** Every feature marked MVP in section 3.
- **Phase 2 (months 7–9).** On-device speech-to-text, screenshot and coding analysis, multilingual support, knowledge base, referrals, trend reports, Linux.
- **Later.** Mobile companion, coach accounts, on-device LLM for offline practice, self-hosted inference if volume justifies it.

## 16. Resources, timeline and budget

The MVP needs a team of six for 26 weeks, with some people covering more than one of the nine roles below. Labour is PKR 8.75 million; with a 20% contingency and external costs the budget is PKR 12.6–14.9 million.

### Hourly rates and effort

The rates below reproduce every milestone cost in section 15. They are planning rates including overhead, not quotes. Where milestones are shared, the split between roles is my allocation.

| Role | Rate, PKR per hour | Hours | Cost, PKR (USD) | Main work |
| --- | --- | --- | --- | --- |
| Tech lead | 3,500 | 140 | 490,000 (1,750) | Architecture, proof of concept, security |
| Backend | 2,800 | 790 | 2,212,000 (7,900) | API, speech relay, billing, sessions |
| Desktop | 3,000 | 610 | 1,830,000 (6,536) | Electron, audio, screen-share privacy, updates |
| AI | 3,000 | 440 | 1,320,000 (4,714) | Models, prompts, evaluation, question detection |
| Front end | 2,200 | 540 | 1,188,000 (4,243) | Web, admin, overlay |
| Designer | 2,000 | 140 | 280,000 (1,000) | Flows, design system |
| QA | 1,500 | 230 | 345,000 (1,232) | Device matrix, automation |
| DevOps | 2,800 | 150 | 420,000 (1,500) | Environments, CI/CD, launch |
| Project management | 2,200 | 304 | 668,800 (2,389) | Planning, vendor approvals |
| **Total** |  | **3,344** | **8,753,800 (31,264)** |  |

Backend is the largest load: 790 hours over 26 weeks is about one full-time engineer with little slack, so plan 1.25 people from week 7 to week 18.

### Budget

| Item | Low, PKR (USD) | High, PKR (USD) |
| --- | --- | --- |
| Labour | 8,753,800 (31,264) | 8,753,800 (31,264) |
| Contingency, 20% | 1,750,800 (6,253) | 1,750,800 (6,253) |
| Legal and privacy review | 840,000 (3,000) | 2,240,000 (8,000) |
| External penetration test | 560,000 (2,000) | 1,400,000 (5,000) |
| Test devices | 420,000 (1,500) | 420,000 (1,500) |
| Signing certificates and Apple programme | 98,000 (350) | 168,000 (600) |
| Provider usage in development and beta | 140,000 (500) | 140,000 (500) |
| **Total** | **12,562,600 (44,866)** | **14,872,600 (53,116)** |

External items are estimates and need quotes. Marketing, customer acquisition, company registration and taxes are not included.

### Spending gates

| Gate | Week | Released | Condition to continue |
| --- | --- | --- | --- |
| 1. Validate | 0 | Milestones 1–4: about PKR 1,374,000 with project management | Proof of concept passes; Safepay (or XPay) approves in writing |
| 2. Build core | 4 | Milestones 5–9: about PKR 3.75 million with project management | Live assistance meets speed and accuracy targets |
| 3. Complete and release | 16 | Remaining milestones and external work | Security review clear; beta crash-free at 99% |
| 4. Phase 2 | 26 | PKR 1,464,000 | Beta retention and revenue support it |

Some milestone 10–14 work overlaps gate 2, so treat gate 2 as the point to confirm that work continues.

## 17. Infrastructure, deployment and risks

### Environments and deployment

| Stage | Set-up |
| --- | --- |
| Development | Docker Compose, provider sandboxes, recorded audio fixtures |
| Staging | Small copy of production with test payment keys |
| Beta, up to 100 users | Two Docker hosts in an EU region, managed PostgreSQL, Redis, object storage, Cloudflare |
| 1,000 users | Load balancer, two or three API hosts, separate worker, PostgreSQL replica |
| 10,000 users | Four to six API hosts, speech relay scaled separately, Redis replica, second region |

- **Region.** Start in the EU and confirm round-trip time from Karachi, Lahore and Islamabad in the proof of concept before committing.
- **Relay bandwidth.** Two 16 kHz PCM streams use about 230 MB per interview hour in each direction through the backend. 10,000 hours a month is about 2.3 TB in and 2.3 TB out, so check the host's traffic allowance.
- **Peak load.** Assuming use is spread over 264 working hours a month with a peak of twice the average, 1,000 subscribers at 10 hours means about 76 concurrent interviews and 152 speech streams; 10,000 means about 758 and 1,516. Confirm provider limits above those figures. The default Soniox limit of 10 streams and Deepgram's 150 are both below the 1,000-subscriber peak.
- **Releases.** GitHub Actions, database migrations before deploy, rolling restart that drains live sessions, desktop rollout at 10%, 50% and 100%.
- **Backups.** Point-in-time recovery for 7 days, encrypted weekly off-site copy, restore drill every quarter. Targets: lose at most 5 minutes of data, recover within 1 hour.
- **Monitoring.** A trace for each question from audio to first token; alerts on median and 95th-percentile delay, cost per hour, provider errors, webhook failures and unusual usage.
- **Spend protection.** Provider budget caps, a daily global limit, per-user limits and an admin kill switch.

### Risk register

| # | Risk | Likelihood | Impact | Mitigation | Trigger to act |
| --- | --- | --- | --- | --- | --- |
| 1 | Payment provider refuses or closes the account; more likely with screen-share hiding | High | Critical | Accurate description, written Safepay approval before build, XPay backup, international applications in parallel, adapter interface | No written Safepay or XPay approval by week 4 |
| 2 | Speech accuracy too low on accents or Urdu | Medium | High | Bake-off on own recordings, key-term hints, second provider | Word error rate above 12% |
| 3 | Answers too slow from Pakistan | Medium | High | Model bake-off, speculative start, EU routing, direct-to-provider speech with short-lived keys as a fallback design | Median above 1.8 s in the proof of concept |
| 4 | Audio capture fails on some devices | Medium | High | Level check, device matrix, native helper as contingency | More than 3% of beta sessions |
| 5 | Legal claim over consent or recording | Medium | High | No audio storage, consent records, no-training contracts, counsel | Any complaint or new ruling |
| 6 | Employers restrict live assistance | High | Medium | Practice-first product, acceptable-use policy, disclosure tools | Live share of revenue above 70% |
| 7 | Customers leave after getting hired | High | High | Hour packs, long practice loop, referrals | Month-2 retention below 35% |
| 8 | Plan caps set above sustainable use | Medium | Medium | Launch caps in section 8, daily cost reports | Plan margin below 60% |
| 9 | Speech provider limits or outage | High | High | Raise limits in week 1, Deepgram fallback, load test | Peak above 70% of limit |
| 10 | Low-cost and open-source rivals, led by AIApply at USD 19 (reportedly unlimited) and Cluely at USD 19.99 | High | High | PKR pricing and local payment, Urdu, mocks in every plan, beta price test | Trial conversion below 5% |
| 11 | Model prices or availability change | High | Low | Provider abstraction, quarterly review | Any announced retirement |
| 12 | Account sharing and trial abuse | High | Medium | One session, two devices, verified trials | Top 1% above 10% of cost |
| 13 | Windows signing delays and SmartScreen warnings | Medium | Medium | Order the certificate in week 1, sign every build | No certificate by week 8 |
| 14 | Backend workload slips the schedule | Medium | High | Extra backend capacity weeks 7–18, scope control | Two milestones late by a week |
| 15 | On-device speech too slow on common laptops | Medium | Low in MVP | Phase 2 only, per-machine benchmark, cloud stays available | Under half of machines qualify |
| 16 | Rupee falls against the dollar | Medium | Medium | Quarterly price review | Move of more than 7% |
| 17 | Few Pakistani customers choose Premium | High | Medium | Plan on the 60/37/3 mix, add international sales after launch | Premium share below 3% |
| 18 | Screen-share hiding fails on macOS or is detected by assessment tools | High | Medium | Truthful shield status, test matrix before every release, no "undetectable" claims | Any user report of visibility where the app said hidden |

## 18. Final recommended architecture and decisions

### Recommendation

| Area | MVP | Change later when |
| --- | --- | --- |
| Desktop | Electron on Windows 10/11 and macOS 14.2+ | Tauri or a native helper if memory or capture problems persist |
| Audio | Two channels, streamed, never stored | One merged stream if accuracy holds |
| Speech-to-text | Soniox through a backend relay, Deepgram fallback | On-device for English in Phase 2; self-hosted GPU only above about 12,600 cloud hours a month including an engineer |
| Language models | Two-tier API routing with fallbacks | Self-hosting review above about 70,000 hours a month |
| Backend | NestJS modular monolith, PostgreSQL, Redis | Split the speech relay first if it limits scaling |
| Web and admin | One Next.js app | Separate admin if access rules require it |
| Launch market and payments | Pakistan first on Safepay, XPay as backup | Merchant of record after launch; foreign company and Stripe if volume justifies it |
| Plans | 5, 15 and 30 hours, packs, no unlimited plan | Raise caps after Phase 2 |
| Integrity | Assistant window visible to the user; option to hide it from screen sharing (reliable on Windows only); consent step; acceptable-use policy | Re-test hiding on every macOS and meeting-app release |

### Hiding the app from screen sharing

**Decided on 3 December 2026: build it**, reversing the 24 November decision. The overlay uses Electron content protection, set before the window first appears.

- **Windows 10 version 2004+ and Windows 11:** the window is removed from screen capture, which covers Zoom, Teams and Meet according to third-party reports. Our own test matrix confirms it in milestone 4.
- **macOS 15 and later:** apps that use ScreenCaptureKit still capture the window, as [Electron's documentation](https://www.electronjs.org/docs/latest/api/browser-window) states. The app must say "May be visible" there.
- **Everywhere:** a photo of the screen, sharing the overlay window itself, and assessment tools that look for hidden overlays can still reveal it.

Costs and risks: about 30 build hours (PKR 90,000) in milestone 6; higher chance that a payment provider refuses the product, especially Paddle; and legal questions for the lawyer. Describe the feature fully in every payment application.

### Decisions

| # | Decision | Status or recommendation |
| --- | --- | --- |
| 1 | On-device speech in the MVP or Phase 2 | **Decided: Phase 2** |
| 2 | Screen-share hiding | **Decided 3 Dec 2026: build it** (reverses 24 Nov), with truthful status and no "undetectable" claims |
| 3 | Launch caps | **Decided: Pro 15 h, Premium 30 h until Phase 2** |
| 4 | Launch market | **Decided: Pakistan first** |
| 5 | Legal form | **Decided: private limited company**; single-member (SMC) if you are the only owner, which needs a nominee director who is a close relative |
| 6 | Spending gate | **Decided: gate 1 only (milestones 1–4, about PKR 1.37 million)** |
| 7 | "Interview Buddy" in the brief | **Answered: AIApply Interview Buddy** (section 2) |
| 8 | Pro price | **Decided: PKR 6,000** |
| 9 | Milestones 1–3 | **Started 3 Dec 2026**; working files in `docs/milestone-1/`, `docs/milestone-2/` and `docs/milestone-3/` |
| 11 | Milestone 4 go/no-go | **Decided 3 Dec 2026: continue to milestone 5**; latency and accuracy gates still open (see `docs/milestone-4/README.md`) |
| 10 | UI quality | **Decided:** polish comparable to established products such as AIApply, with our own brand (section 13) |

Decisions recorded 24 November and 3 December 2026. Milestones 1–3 are under way within the gate 1 limit, in the recommended order; milestone 4 follows once provider accounts, recordings and test machines are ready.
