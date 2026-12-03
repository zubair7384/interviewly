# Interviewly: Research and Development Plan

**Research date:** 24 November 2026. **Exchange rate:** 1 USD = PKR 276.6 (aggregators citing State Bank of Pakistan data gave 276.50–276.90 for 23–24 Nov; sbp.org.pk itself refused the fetch) [71].
**Status:** planning only. No code, dependencies, infrastructure or accounts were created.

**Evidence labels**

| Label | Meaning |
|---|---|
| **[V]** | Read today on the vendor's own page or a primary document |
| **[S]** | Secondary source (press, directory, comparison blog, competitor). Treat with caution |
| **[E]** | My estimate or calculation |
| **[U]** | Not verified; must be tested or confirmed before relying on it |

Bracketed numbers such as [12] refer to the source list in section 24.

---

## 1. Executive summary

**Verdict: technically feasible with strong unit economics. AI cost is not the main risk. Payment acceptance, positioning and retention are.**

| Question | Recommendation |
|---|---|
| Desktop | **Electron**, as you proposed. Windows 10/11 and macOS 14.2+ first; Linux later |
| Backend | **NestJS modular monolith + PostgreSQL + Prisma**. No Redis and no microservices in the MVP |
| Web | **Next.js**, one app for marketing, dashboard and admin |
| Speech-to-text | **Soniox real-time** ($0.12/stream-hour, diarization included) as lead candidate; **Deepgram** as fallback. On-device English STT in Phase 2 |
| LLM | Small, fast model for an instant outline plus a mid-tier model for the answer. Lead candidates **GPT-6 Luna** and **GPT-6.1 Terra**, behind a provider abstraction, chosen by our own evaluation |
| Self-hosting | **Not for the MVP.** Consider STT above ~5,300 session-hours/month. LLM self-hosting does not pay back before ~95,000 hours/month against a comparable-quality API |
| Variable AI cost | **~$0.49 (PKR 136) per live hour**, or $0.0082 (PKR 2.26) per minute [E] |
| PKR 20,000–25,000 | **Too high as a Pakistani monthly price.** Right for a **90-day Season Pass** locally and a **Premium monthly** plan (~$89) internationally |
| Payments | **Paddle or Polar** abroad, **Safepay** in Pakistan. Get written pre-approval before building |
| MVP | **~2,740 hours, 6 months, $41,100–$68,500 (PKR 1.14–1.89 crore)** [E] |
| Positioning | **Visible, consent-based assistant plus preparation and practice.** No stealth features |

**Where I disagree with the brief**

1. **LLM price is no longer the problem to optimise.** Small models cost $0.10/$0.50 per million tokens [1][2]. A live hour costs $0.05–$0.25 in LLM calls. Optimise for latency and answer quality first.
2. **Speech-to-text is the largest variable cost** (about 54% of the base case), so audio architecture matters more than model choice.
3. **Cheap routing can hurt the product.** On Artificial Analysis, non-reasoning Luna scores 9 and non-reasoning Terra scores 31, for roughly 0.8 s more latency [3][4]. The difference costs about $0.08 per hour.
4. **"Similar to Cluely" is a weak target.** Cluely itself moved from "cheat on everything" to meeting notes in November 2025 [5], and covert use puts payment accounts at risk (section 18).
5. **Redis and separate services add cost without benefit** at MVP scale.

**Three things could stop the project.** Resolve them before spending on development:

| Gate | Why |
|---|---|
| A payment provider approves the product in writing | Polar lists "resume, hiring, or exam tools" as restricted and reviewed [6]; Paddle prohibits "certifications and exam preparation services" and deceptive practices [7] |
| End-to-end latency measured from Pakistan | Published latency figures are not from Pakistan and are not comparable across vendors |
| STT accuracy on South Asian accents measured on our own audio | Every accent benchmark found was run by a vendor |

---

## 2. Market and competitor analysis

### 2.1 Comparison

| Product | Price | Platforms | Notable features | Reviews and complaints |
|---|---|---|---|---|
| **Cluely** | Free; Pro $19.99/mo; Pro + Undetectability $149.99/mo [V][8] | Mac download shown [V] | Unlimited responses, notes, files, custom instructions | Trustpilot 2/5 on 13 reviews [S][9]; 5–90 s delays reported by journalists [S][5] |
| **Parakeet AI** | $52/week, $99.90/mo, $33.33/mo on yearly; credits from $4.29 for resellers [V][10] | Windows, macOS 13+, Chrome (incl. Linux) [V] | Auto answer, documents, coding from screen, mock interviews, 50+ languages (one per session), custom instructions | Trustpilot 2.9 on 2–3 reviews [S]; refund complaints; 30-day vs 7-day guarantee conflict [S] |
| **Final Round AI** | Free prep tier; Pro from "$25+/mo" [V][11]. Third party: $150 monthly, $300 yearly [S][12] | macOS, Windows [V] | Live copilot, mock interviews, debriefs, 76 languages, goals, JD parsing. No free trial of live sessions | Trustpilot ~3.5 on ~249 reviews [S]; billing and support are the main themes |
| **LockedIn AI** | Credits $69.99/mo for 400 min; Unlimited $54.99–$119.99/mo on promo [S][13] | [U] | Free 5-minute sessions, up to 60 min/day | Refund limits; frequent promo price changes [S] |
| **Sensei AI** | $89/mo or $24/mo yearly [S][12][14] | [U] | Unlimited live sessions | Not researched further |
| **Verve AI** | Standard $44.99, Pro $84.99/mo; from $16.99 yearly [S][14] | [U] | 5 sessions/month on Standard | Runs competitor-comparison blogs |
| **Interview Coder** | $299/mo or $799 lifetime [S][14] | [U] | Coding focus | No refunds [S] |
| **Beyz AI** | $49.99/mo [S][12] | [U] | Unlimited | No refunds [S] |
| **Interview Buddy** | Directory listings only: free tier, paid from $19/mo [S][15] | Mobile per directory | Preparation tool. **I could not identify one clear desktop product by this name; please send the URL you mean** | No reviews found |
| **Open source** | Natively (source-available, non-commercial licence), Pluely (GPL-3.0) [V][S][16][17] | Natively: macOS 12+, Windows | Bring-your-own-key, local STT | Free alternatives cap what we can charge for basics |

Prices conflict across sources and change with promotions. Where they conflict, use the vendor's page.

### 2.2 What is known about competitor technology

| Claim | Evidence |
|---|---|
| Cluely uses Electron | Security researcher Jack Cable reported a `postMessage` flaw in its Electron app [S][9] |
| Parakeet defaults to Gemini 3.5 Flash-Lite, with Gemini 3.6 Flash for images and GPT/Claude options | Stated on its own site [V][10] |
| Natively uses Electron, Rust audio capture, SQLite with vector search, on-device ONNX STT and cloud STT | Its repository [V][16] |
| Pluely uses Tauri and React, ~10 MB | [S][17] |
| Backend, STT provider and database of Cluely, Final Round, LockedIn, Sensei, Verve | **No public evidence found. Not assumed here** |

No independent end-to-end latency test comparing these products was found. Vendor claims (for example "under 500 ms") are unverified.

### 2.3 Market gaps we can win on

| Gap | Our answer |
|---|---|
| Refund and billing complaints are the most common theme | Published usage meter, one-click cancel, 7-day refund if under 30 minutes used |
| Slow or generic answers | Published p50/p95 latency; every answer cites the resume line it used |
| "Unlimited" plans with unclear limits, or very expensive credits ($38 for one hour at Parakeet [S]) | Clear hour allowances plus cheap hour packs |
| No local-currency pricing found for Pakistan | PKR pricing with cards, wallets and Raast |
| One language per session | Urdu–English mixed speech, if testing confirms accuracy |
| Trust problems: security flaw, covert marketing | Security-first build, visible by default, local-first audio |
| Value ends with the interview | Preparation, mock interviews and feedback between interviews |

### 2.4 Demand-side headwind

Employers are reacting. Google and McKinsey brought back in-person rounds [S][18]; Amazon told candidates not to use generative AI in interviews unless explicitly permitted [S][19]; employers now ask for camera pans and hand-wave tests [S][20]; one vendor reports cheating signs in 38.5% of nearly 20,000 interviews [S, vendor figure][21]. A product that depends only on undisclosed live use is exposed. Preparation, mock interviews and permitted live use are not.

---

## 3. Product Requirements Document (PRD)

**Vision.** Help candidates prepare, practise and perform honestly, with live assistance where it is permitted.

**Primary users**

| Persona | Need | Likely plan |
|---|---|---|
| Pakistani developer applying to remote jobs | English confidence, technical recall | PK Pro or Season Pass |
| International professional changing jobs | STAR stories, JD fit | International Pro |
| Student or fresh graduate | Mock interviews, feedback | Basic or hour pack |
| Non-native speaker / accessibility user | Live captions, rephrasing, recall support | Pro |

**Session modes (core product decision)**

| Mode | Live answers? | Requirement |
|---|---|---|
| **Practice** (mock with AI) | Yes | None |
| **Prep** (study, question bank) | Yes | None |
| **Live: captions and notes** | No generated answers | Recording/transcription consent step |
| **Live: full assistance** | Yes | User confirms that the interviewer or employer allows it, plus consent step |

**Functional requirements (MVP)**

- FR1: Sign up, verify email, sign in on desktop through the system browser.
- FR2: Upload a resume (PDF/DOCX) and paste a job description; receive an editable structured profile.
- FR3: Start a session in under 30 seconds with an audio check that proves both channels carry signal.
- FR4: Transcribe interviewer and candidate separately, in real time.
- FR5: Detect questions and stream an outline, then a full answer; allow manual trigger, regenerate, shorter, longer, STAR.
- FR6: Answer follow-ups using the conversation so far.
- FR7: Analyse a user-selected screen region in Practice mode (Phase 2 for Live, where permitted).
- FR8: Session history, transcript, summary, delete one or all.
- FR9: Plan, usage meter, upgrade, cancel, hour packs.
- FR10: Admin: users, plans, usage, refunds, feature flags, provider health.

**Non-functional targets**

| Area | Target |
|---|---|
| Outline on screen after the interviewer stops | p50 ≤ 1.8 s, p95 ≤ 3.5 s |
| First token of full answer | p50 ≤ 3.0 s, p95 ≤ 5.0 s |
| Transcription lag | p50 ≤ 700 ms |
| Desktop memory / CPU in session | ≤ 450 MB / ≤ 12% on a 4-core laptop |
| Crash-free sessions | ≥ 99.5% |
| Backend availability | 99.5% MVP, 99.9% later |
| AI cost per live hour | ≤ $0.60 |

**Success metrics:** activation (first completed mock) ≥ 50%; trial-to-paid ≥ 6%; refund rate ≤ 4%; month-2 retention ≥ 35%; outline acceptance ≥ 60%. All [E]; revise after beta.

**Out of scope:** screen-share invisibility, hidden processes, proctoring evasion, voice cloning, automated answering on the user's behalf.

---

## 4. Recommended technology stack

### 4.1 Desktop: Electron vs Tauri vs native

| Criterion | Electron | Tauri | Native (Swift + WinUI) |
|---|---|---|---|
| Development effort with your stack | **Low** (TypeScript throughout) | Medium (Rust needed for audio) | High (two codebases) |
| Installer size | ~85–320 MB [S][22] | ~3–57 MB [S][22] | Smallest |
| Idle memory | 168 MB [S]; 409 MB under load [S] | 42 MB [S]; 172 MB under load [S] | Lowest |
| System audio | Built-in loopback; CoreAudio Tap on macOS 14.2+ [V][23] | Custom Rust plugin needed [E] | Full control |
| UI consistency | One Chromium engine | Different OS webviews | Native |
| Updates, crash tooling | Mature | Good | Varies |
| Evidence in this category | Cluely [S], Natively [V] | Pluely [S] | None found |
| MVP cost relative to Electron [E] | 1.0× | 1.3–1.5× | 2.0–2.5× |

**Decision: Electron.** The built-in audio path removes the riskiest native work. Memory is the weakness, so budget for it and keep a small native helper as a contingency.

**Revisit if** the PoC exceeds 450 MB in session, or loopback capture fails on more than 3% of test machines.

### 4.2 Full stack

| Layer | Choice | Change from your proposal |
|---|---|---|
| Desktop | Electron, React, TypeScript, Vite, Tailwind, shadcn/ui | None |
| Local storage | SQLite, encrypted with a key held in OS keychain via `safeStorage` | Added |
| Backend | NestJS (Fastify adapter), TypeScript, Zod-validated contracts shared with clients | None |
| Database | PostgreSQL + Prisma + **pgvector** | One store for relational and vector data |
| Jobs | **pg-boss** on PostgreSQL | **Replaces Redis/BullMQ until needed** |
| Real time | WebSocket for session control and token streaming | None |
| Web | Next.js, Tailwind, shadcn/ui | One app, role-gated admin |
| Files | Cloudflare R2 or Hetzner object storage | Added |
| Observability | OpenTelemetry + Sentry + hosted logs | Added |
| Repo | pnpm workspace monorepo | Added |

**Add Redis when** you run more than two API instances or need shared rate-limit counters above what PostgreSQL handles comfortably (roughly 1,000 concurrent sessions [E]).

---

## 5. Feature comparison and prioritisation

### 5.1 Matrix

● documented on vendor site, ○ third-party claim, – not found

| Feature | Cluely | Parakeet | Final Round | Interviewly MVP | Interviewly later |
|---|---|---|---|---|---|
| Live transcription and answers | ● | ● | ● | ● | ● |
| Auto question detection | – | ● | – | ● | ● |
| Resume / documents | ● files | ● | ● | ● | ● |
| JD parsing | – | – | ● | ● | ● |
| Mock interviews | – | ● | ● | ● | ● |
| Coding from screen | – | ● | ● | Practice only | Permitted live |
| Custom instructions | ● | ● | – | ● | ● |
| Post-session report | ● notes | ● notes | ● debrief | Basic | Scored |
| Multilingual | – | 50+ | 76 | English + Urdu beta | 10+ |
| Screen-share hiding | ● paid | ● | ● "Stealth" | **Excluded** | **Excluded** |
| Consent workflow | – | – | – | ● | ● |
| PKR pricing | – | – | – | ● | ● |
| Published usage meter and latency | – | – | – | ● | ● |

### 5.2 Feasibility and phase

| Feature | Feasibility | Complexity | Variable cost/hour [E] | Phase |
|---|---|---|---|---|
| System + microphone capture | High | High | $0 | MVP |
| Real-time transcription | High | Medium | $0.13–0.26 | MVP |
| Speaker separation (by channel) | High | Low | $0 | MVP |
| Question detection | High | Medium | <$0.01 | MVP |
| Streaming answers + follow-ups | High | Medium | $0.09 | MVP |
| Resume upload, JD analysis | High | Medium | ~$0.01 one-off | MVP |
| Behavioral (STAR) | High | Low | included | MVP |
| Mock interviews (text + voice input) | High | Medium | $0.25–0.45 | MVP |
| Technical Q&A | High | Low | included | MVP |
| Coding practice + screen capture | High | Medium | $0.06 | MVP (Practice) |
| Floating window, shortcuts | High | Medium | $0 | MVP |
| History, basic report | High | Low | $0.02 | MVP |
| Custom instructions | High | Low | $0 | MVP |
| Subscriptions, metering, hour packs | High | High | fees | MVP |
| Admin dashboard (core) | High | Medium | $0 | MVP |
| Auto updates, crash reports | High | Medium | $0 | MVP |
| Coupons | High | Low | $0 | MVP (provider-native) |
| Scored reports, trends | High | Medium | $0.03 | Phase 2 |
| Multilingual beyond English/Urdu | Medium | Medium | none extra | Phase 2 |
| Knowledge base / RAG documents | High | Medium | ~$0.01 | Phase 2 |
| Referral program | High | Medium | $0 | Phase 2 |
| **On-device STT (English)** | Medium | High | **saves $0.13–0.26** | Phase 2 |
| Live screen analysis where permitted | High | Medium | $0.06 | Phase 2 |
| Multi-speaker diarization (panels) | Medium | Medium | included at Soniox | Phase 2 |
| Spoken AI interviewer | High | High | TTS extra | Phase 2 |
| Linux, mobile companion, teams/universities, on-device LLM | Medium | High | varies | Future |

---

## 6. System architecture

```mermaid
flowchart LR
  subgraph Desktop["Desktop app (Electron)"]
    CAP[Audio capture<br/>system + mic] --> VAD[Local VAD + level check]
    VAD --> STTC[STT client]
    UI[Floating window] 
    LOC[(Encrypted SQLite)]
  end
  subgraph Backend["NestJS modular monolith"]
    GW[WebSocket gateway] --> ORCH[Session orchestrator]
    ORCH --> QD[Question detector]
    ORCH --> CTX[Context builder]
    ORCH --> ROUTER[AI router]
    METER[Usage metering]
    BILL[Billing webhooks]
    API[REST API]
  end
  STTC -- "audio, short-lived key" --> STT[Soniox / Deepgram]
  STT -- transcript --> STTC
  STTC -- "text events only" --> GW
  ROUTER --> LLM[OpenAI / Anthropic / Google / Groq / Cerebras]
  GW -- "streamed tokens" --> UI
  CTX --> PG[(PostgreSQL + pgvector)]
  METER --> PG
  API --> OBJ[(Object storage)]
  WEB[Next.js web + admin] --> API
  PAY[Paddle / Polar + Safepay] --> BILL
```

**Key decisions**

1. **Audio goes straight from the desktop to the STT provider** with a short-lived key. Soniox supports this: keys are created server-side, expire in seconds, and carry a `client_reference_id` that clients cannot override [V][24]. We never store or relay audio.
2. **All LLM calls go through our backend.** Provider keys, prompts and routing logic never reach the client.
3. **Modular monolith, two processes from one codebase:** API/WebSocket and background worker.
4. **Region:** Frankfurt first. Validate round-trip time from Karachi and Lahore in the PoC before committing.

**Known weakness in decision 1.** A key is only needed to connect; the stream then stays open, up to 300 minutes [V][24][25]. A modified client could keep streaming after its allowance ends. Mitigation: heartbeat, one active session per user, reconcile against provider logs by `client_reference_id`, suspend on mismatch. If testing shows this is not enough, relay audio through our gateway (about 115 MB per stream-hour).

---

## 7. Real-time audio and AI pipeline

```mermaid
sequenceDiagram
  participant I as Interviewer audio
  participant D as Desktop
  participant S as STT
  participant B as Backend
  participant L as LLMs
  I->>D: system audio frames
  D->>D: VAD, level check
  D->>S: 16 kHz PCM
  S-->>D: partial transcript
  D->>B: partial (stable words only)
  B->>B: rule-based question check
  B->>L: speculative outline (if likely question)
  S-->>D: final transcript / endpoint
  D->>B: final turn
  B->>B: confirm or cancel speculation
  L-->>D: outline tokens (fast model)
  B->>L: full answer (mid-tier model, cached context)
  L-->>D: answer tokens
```

### 7.1 Stage design and latency budget [E]

| # | Stage | Design | Target p50 | Limit p95 |
|---|---|---|---|---|
| 1 | Capture | 20 ms frames, two separate channels | 20 ms | 40 ms |
| 2 | Preprocess | Resample to 16 kHz mono; echo handling on mic only. No heavy noise reduction (it can hurt recognition) | 10 ms | 20 ms |
| 3 | VAD | Silero-class local model | 30 ms | 60 ms |
| 4 | Transcription | Streaming partials; provider endpointing | 300 ms | 700 ms |
| 5 | Speaker separation | Channel identity (system = interviewer, mic = candidate) | 0 ms | 0 ms |
| 6 | End-of-turn + question detection | Rules first, small-model check only when ambiguous; speculative start | 250 ms | 600 ms |
| 7 | Context extraction | Last 6 turns + rolling summary, in memory | 10 ms | 30 ms |
| 8 | Resume/JD retrieval | Preloaded compact profile; vector lookup only for long documents | 5 ms | 60 ms |
| 9a | Outline first token | Fast lane | 900 ms | 1,600 ms |
| 9b | Full-answer first token | Quality lane | 2,000 ms | 3,200 ms |
| 10 | Deliver + render | WebSocket, batched at 30–50 ms | 120 ms | 300 ms |

Stages overlap. Speculative start hides part of stages 4–6, which is how the 1.8 s outline target is reached. **Sub-second end to end is not realistic today.** The fastest measured first-answer tokens found were about 0.9 s (gpt-oss-120b low on Cerebras), 1.2 s (same model on Groq) and 1.3 s (GPT-6 Luna, no reasoning) [V][3][26][27].

### 7.2 Cost and latency techniques

| Technique | Use | Phase |
|---|---|---|
| Prompt caching | Stable prefix first (system, resume, JD). Cached input costs 5–10% of normal at OpenAI and Anthropic [V][1][2] | MVP |
| Two-lane answers | Outline now, full answer after | MVP |
| Reasoning off or minimal | Essential: Luna goes from 1.3 s (none) to 56 s (max) to first answer token [V][3] | MVP |
| Rules before models for detection | Cuts most classifier calls | MVP |
| Rolling summary every 5 minutes | Keeps input near 1,500 fresh tokens | MVP |
| Cancel and deduplicate | Drop superseded generations; hash normalised question | MVP |
| Connection reuse | Warm HTTP/2 and WebSocket connections | MVP |
| Output caps | Outline ≤ 120 tokens visible, answer ≤ 350 | MVP |
| Model routing | By question type and plan | MVP |
| Provider failover / hedging | Start a second provider if no token by 1.5 s; cap to 10% of calls | MVP |
| RAG | Only when documents exceed ~6,000 tokens | Phase 2 |
| Semantic cache | Prep and mock question bank only. Live answers are personal, so hits are rare | Phase 2 |

---

## 8. AI provider and model comparison

### 8.1 Hosted models

Prices per million tokens, standard tier. "First answer" and index from Artificial Analysis [V]; blank means not captured.

| Model | Input | Cached | Output | Index | First answer token | Fit |
|---|---|---|---|---|---|---|
| **GPT-6 Luna** (no reasoning) [1][3] | $0.10 | $0.01 | $0.50 | 9 | 1.29 s | Outline, detection, summaries |
| GPT-6 Luna (low) | same | same | same | 10 | 2.47 s | Alternative |
| **Claude Haiku 5.5** (≤100K prompt) [2][28] | $0.10 | $0.01 | $0.50 | 36 (max) | 168 s (max), 6.4 s (low) | Reports, summaries; test thinking off for live |
| **GPT-6.1 Terra** (no reasoning) [1][4] | $1.00 | $0.05 | $5.00 | 31 | 2.06 s | **Main answer lane** |
| Claude Sonnet 5.5 [2] | $2.00 | $0.10 | $10.00 | 55 (max) | 250 s (max) | Coding and hard questions; test with thinking reduced |
| GPT-6.2 Sol [1] | $2.00 | $0.10 | $10.00 | | | Coding and hard questions |
| Claude Opus 5.5 [2] | $4.00 | $0.20 | $20.00 | | | Premium coding only |
| Gemini 3.5 Flash-Lite [29] | $0.30 | $0.03 | $2.50 | 12 | 4.81 s | Fallback |
| Gemini 3.8 Flash [29] | $0.75 (to 31 Dec 2026), then $1.50 | $0.075 / $0.15 | $3.75 / $7.50 | | | **Price doubles 1 Jan 2027** |
| DeepSeek V4.1 Flash [30] | $0.15 off-peak, $0.30 peak | $0.003 / $0.006 | $0.60 / $1.20 | 33 (max) | 39 s (max) | Cheap batch; check data terms first |
| gpt-oss-120b on Groq [31] | $0.15 | | $0.60 | | 1.21 s (low) | Fast-lane candidate |
| gpt-oss-120b on Cerebras [26] | $0.39 blended | | | | 0.92 s (low) | **Fastest found** |
| Qwen 3.8 27B on Groq (preview) [31] | $0.80 | | $4.00 | | | 450 tok/s; preview, not for production |
| GLM-5.3-Flash on Together / Fireworks [32][33] | $0.15 | $0.03 | $0.50 | 28 | 67.7 s | Async work |
| Mistral Large [34] | $0.50 | | $1.50 | | | EU option; benchmark |

**Reading the table.** Index scores come from hard tasks and mostly from maximum-effort settings. They do not predict interview-answer quality. **Final selection needs our own evaluation:** 200 questions (behavioral, technical, system design, follow-ups), blind-scored, with latency measured from Pakistan.

**Other routes**

| Route | Finding |
|---|---|
| OpenRouter | 5.5% fee on credits (8% Business) [V][35]. Good for evaluation and emergency failover, not as the main path |
| Groq | No retention by default; zero-data-retention toggle for all customers [V][36]. Llama models now "contact sales" [V][31] |
| OpenAI | API data not used for training by default; abuse logs up to 30 days; zero retention by approval [V][37] |
| Anthropic | US-only inference option at 1.1× [V][2]. Confirm retention terms for the chosen model |
| DeepSeek direct | Peak prices Mon–Fri 01:00–04:00 and 06:00–10:00 UTC, which is 06:00–09:00 and 11:00–15:00 in Pakistan. Cross-border data concern; not recommended for resumes or transcripts |

### 8.2 Open-weight models and licences

| Model | Where available | Note |
|---|---|---|
| gpt-oss-120b / 20b | Groq, Cerebras, Together, Fireworks, self-host | Licence to confirm [U] |
| Qwen 3.x | Groq, Cerebras, Together | Check the licence for each size [U] |
| GLM-5.3-Flash, DeepSeek V4.1 Flash, MiniMax M3 | Together, Fireworks | Too slow for live use at high reasoning |
| Llama, Gemma | Together lists them for fine-tuning only [V] | No longer the default hosted choice |
| NVIDIA Nemotron 3.5 Lightning 30B | Fireworks $0.05/$0.20 [V][33] | Cheapest hosted found; evaluate |

### 8.3 Routing policy

| Work | MVP lane | Fallback |
|---|---|---|
| Detection, summary, outline | GPT-6 Luna, no reasoning | gpt-oss on Groq/Cerebras |
| Behavioral and general answer | GPT-6.1 Terra, no reasoning | Gemini Flash-Lite or Sonnet 5.5 |
| Coding, system design | Sonnet 5.5 or GPT-6.2 Sol | Terra |
| Resume parsing, reports | Haiku 5.5 (batch halves price [V]) | Luna |

---

## 9. Speech-to-text comparison

### 9.1 Hosted streaming

| Provider | Price per stream-hour | Diarization | Notes |
|---|---|---|---|
| **Soniox real-time** | **$0.12** [V][38] | Included | 60+ languages incl. Urdu; US/EU/JP regions [V]. **Default limit is 10 concurrent streams** (raise on request) and 300 min per stream [V][25] |
| Google STT V2 | $0.24 [S; pages conflict with $0.96] | | Confirm in the console |
| Together, Whisper/Parakeet streaming | $0.21 [V][32] | | |
| Deepgram Nova-3 mono / multilingual | $0.288 / $0.348 promo [V][39] | +$0.12 | 150 concurrent streams; $200 credit |
| Deepgram Flux English | $0.39 promo [V] | | Built-in turn detection |
| AssemblyAI 3.7 Realtime | $0.30 [V][40] | +$0.12 | **Billed on connection time, including silence** |
| AssemblyAI 3.7 Realtime-Agent | $0.45 [V] | +$0.12 | |
| AWS Transcribe | $0.60 [V][41] | | Expensive |
| OpenAI realtime transcription | $1.02 [V][1] | | Too expensive |
| Azure Speech | Price did not render [U] | | |
| Groq Whisper turbo | $0.04 [V][31] | | Batch, not streaming. Chunking adds delay |

**Accuracy evidence is vendor-run and contradictory.** AssemblyAI's benchmark gives its own model 4.53% WER, Soniox 6.02% and Deepgram 8.64%; Soniox's gives itself 0.74% and Deepgram 1.32% [S][42][43]. Coval, as reported by Micdrop, measures Soniox finals 59 ms after speech end at 3.4% WER [S][44]. **No neutral South Asian accent test was found.**

### 9.2 On-device

| Option | Evidence | Verdict |
|---|---|---|
| **Nemotron Streaming 0.6B (int4)** | 8.20% average WER, 0.56 s algorithmic latency, 0.67 GB, 7.2× real time on **32 EPYC cores**; authors warn consumer hardware has less headroom [V][45]. Commercial use allowed under NVIDIA's licence [V][46]. English only | **Phase 2 lead candidate** |
| Parakeet TDT via CoreML | ~110× real time on M4 Pro, batch mode [S][47] | Good for final passes on Apple Silicon |
| Apple Speech (macOS 26) | Used by Natively [V][16] | Free option on new Macs |
| Whisper / faster-whisper / whisper.cpp | Not natively streaming; chunking adds delay | Offline fallback |
| Moonshine | Used by Natively [V] | Low-end fallback; benchmark |

### 9.3 Recommendation

1. **MVP:** cloud streaming, interviewer and candidate as separate streams. Base case $0.264/hour with 10% overhead.
2. **First optimisation:** merge both channels into one stream and label speakers from local channel energy, or open the microphone stream only when needed. Cuts STT to about $0.132/hour. Ship only if accuracy with overlapping speech holds.
3. **Phase 2:** on-device English on capable machines (Apple Silicon or 8+ cores with headroom), cloud elsewhere and for Urdu.
4. **Request a Soniox concurrency increase before beta.** Ten streams is five live sessions.

### 9.4 Capturing audio by platform

| OS | Method | Issues |
|---|---|---|
| **macOS 14.2+** | Electron loopback via CoreAudio Tap; default since Electron 39 [V][23] | Needs `NSAudioCaptureUsageDescription`. Without permission the track exists but carries no samples and **no error is raised** [V]. The level check in FR3 is therefore mandatory |
| macOS 13.0–14.1 | No Electron path documented without workarounds | Not supported in MVP |
| macOS ≤ 12.7.6 | Virtual device such as BlackHole [V] | Not supported |
| **Windows 10/11** | Loopback capture through `getDisplayMedia` handler | The page read does not document Windows audio. **Validate in PoC** [U]. Test Bluetooth and exclusive-mode devices |
| Linux | PipeWire/PulseAudio monitor sources | Varies by distribution. Future |

Echo: with loudspeakers the microphone hears the interviewer. Recommend headphones, apply echo cancellation on the mic, and drop mic text that duplicates the system channel within two seconds.

---

## 10. API-based vs self-hosted

### 10.1 Assumptions per live hour [E]

| Item | Quantity |
|---|---|
| Questions answered | 25 |
| Cached prefix / fresh input / output per answer | 3,000 / 1,500 / 350 tokens |
| Detection calls / summaries | 60 / 12 |
| Coding or screen requests | 3 (1,500 output tokens including reasoning) |
| Post-session report | 1 |
| Retry and regenerate allowance | +25% on LLM |
| STT overhead | +10% |

### 10.2 Variable AI cost per hour

| Configuration | STT | LLM | Total USD | Total PKR |
|---|---|---|---|---|
| Lean: one stream, small models | $0.132 | $0.060 | **$0.19** | 53 |
| Two streams, small models | $0.264 | $0.060 | $0.32 | 90 |
| **Recommended base** | $0.264 | $0.227 | **$0.49** | **136** |
| Premium models on Soniox | $0.264 | $0.514 | $0.78 | 215 |
| Deepgram multilingual + base models | $0.766 | $0.227 | $0.99 | 275 |
| AssemblyAI + premium models | $0.660 | $0.514 | $1.17 | 325 |
| OpenAI realtime STT + premium models | $2.244 | $0.514 | $2.76 | 763 |
| On-device STT + base LLM | $0 | $0.227 | $0.23 | 63 |
| On-device STT + lean LLM | $0 | $0.060 | $0.06 | 17 |

### 10.3 Monthly cost by architecture [E]

Concurrency model: hours spread over 264 working hours, peak 2× average. STT assumes 40 streams per A5000 at $0.27/hour; LLM assumes 16 generations per H100 at $2.89/hour [V prices, 48]; minimum two GPUs each. **Streams and generations per GPU are assumptions that must be benchmarked.** Operations labour: $1,000 (STT only) or $2,500 (both).

| Session-hours | Peak sessions | Premium API | **Recommended API** | Lean API | Self-hosted STT + API LLM | Fully self-hosted | On-device STT + API LLM | Hybrid (half on-device STT) |
|---|---|---|---|---|---|---|---|---|
| 100 | 1 | $117 (32.5K) | $49 (13.6K) | $19 (5,313) | $1,417 (391.9K) | $7,114 (1.97M) | $23 (6,280) | $36 (9,931) |
| 1,000 | 8 | $1,174 (324.8K) | $491 (135.8K) | $192 (53.1K) | $1,621 (448.4K) | $7,114 (1.97M) | $227 (62.8K) | $359 (99.3K) |
| 5,000 | 38 | $5,872 (1.62M) | $2,455 (679.1K) | $960 (265.7K) | $2,529 (699.6K) | $7,114 (1.97M) | $1,135 (314.0K) | $1,795 (496.5K) |
| 10,000 | 76 | $11,744 (3.25M) | $4,910 (1.36M) | $1,921 (531.3K) | $4,059 (1.12M) | $7,508 (2.08M) | $2,270 (628.0K) | $3,590 (993.1K) |
| 50,000 | 379 | $58,720 (16.24M) | $24,552 (6.79M) | $9,605 (2.66M) | $16,096 (4.45M) | $12,574 (3.48M) | $11,352 (3.14M) | $17,952 (4.97M) |
| 100,000 | 758 | $117,441 (32.48M) | $49,103 (13.58M) | $19,209 (5.31M) | $31,193 (8.63M) | $18,429 (5.10M) | $22,703 (6.28M) | $35,903 (9.93M) |
| 500,000 | 3788 | $587,203 (162.42M) | $245,516 (67.91M) | $96,047 (26.57M) | $151,965 (42.03M) | $71,594 (19.80M) | $113,516 (31.40M) | $179,516 (49.65M) |

Each cell: USD (PKR). Fully self-hosted uses weaker open models than the recommended API, so it is comparable to the Lean column, not to Recommended.

### 10.4 When self-hosting pays

| Decision | Threshold | Comment |
|---|---|---|
| Self-host STT, GPU cost only | ~1,500 session-hours/month | Misleading: ignores labour |
| **Self-host STT, with labour** | **~5,300 session-hours/month** | About 530 users at 10 h. English only; loses Urdu. Against single-stream cloud ($0.132) the threshold doubles |
| Self-host LLM vs base API | ~25,000 session-hours/month | Not like-for-like: open models on this hardware score below Terra |
| **Self-host LLM vs comparable lean API** | **~95,000 session-hours/month** | About 9,500 users at 10 h |

**Recommendation.** Stay on APIs. Build on-device STT before server GPUs: it removes the largest cost with no servers and improves privacy. Review self-hosted STT when you exceed 8,000 cloud STT session-hours for two consecutive months.

### 10.5 Hosting and serving options

| Option | Use | Verdict |
|---|---|---|
| RunPod | A5000 $0.27, L4 $0.69, 4090 $0.89, H100 $2.89/hour; serverless dearer [V][48] | First choice for experiments |
| Vast.ai | Marketplace pricing, variable hosts | Not for personal data |
| AWS / Google Cloud / Azure GPUs | Usually dearer; best compliance | Only for enterprise needs |
| Together / Fireworks dedicated | H100 $5.49 / $8.00 per hour [V][32][33] | Costlier than RunPod, less operations work |
| Hetzner | Strong for CPU hosting. Cloud prices rose in 2026: CX33 €8.49, CAX21 €10.49, CCX23 €72.99–85.99 [S][49] | **App hosting** |
| DigitalOcean | Simpler managed services | Alternative |
| Local GPU servers in Pakistan | Power, bandwidth and uptime risk | No |
| Serverless GPU | Cold starts break live latency | Batch only |
| vLLM / SGLang | Server inference | Either, if self-hosting |
| llama.cpp / Ollama | On-device or development | Not for multi-user serving |

---

## 11. Database design

```mermaid
erDiagram
  USER ||--o{ DEVICE : has
  USER ||--o{ RESUME : uploads
  USER ||--o{ JOB_TARGET : creates
  USER ||--o{ SESSION : runs
  USER ||--o{ SUBSCRIPTION : holds
  USER ||--o{ USAGE_LEDGER : accrues
  USER ||--o{ CONSENT_RECORD : gives
  PLAN ||--o{ SUBSCRIPTION : defines
  SUBSCRIPTION ||--o{ PAYMENT : generates
  RESUME ||--o{ DOCUMENT_CHUNK : split_into
  JOB_TARGET ||--o{ SESSION : targets
  SESSION ||--o{ TRANSCRIPT_TURN : contains
  SESSION ||--o{ ANSWER : produces
  SESSION ||--o| REPORT : yields
  SESSION ||--o{ AI_CALL : makes
  USER ||--o{ AUDIT_LOG : appears_in
```

| Table | Key columns |
|---|---|
| `user` | id, email, email_verified_at, password_hash?, oauth_provider, role, locale, country, status, deleted_at |
| `device` | id, user_id, fingerprint_hash, os, app_version, last_seen_at, revoked_at |
| `refresh_token` | id, user_id, device_id, token_hash, family_id, expires_at |
| `resume` | id, user_id, object_key, parsed_json (encrypted), profile_text, status |
| `job_target` | id, user_id, company, title, jd_text, analysis_json |
| `document_chunk` | id, owner_type, owner_id, text, embedding vector, token_count |
| `session` | id, user_id, job_target_id, resume_id, mode, language, state, started_at, ended_at, billable_seconds, retention_until |
| `transcript_turn` | id, session_id, seq, speaker, text (encrypted), start_ms, end_ms |
| `answer` | id, session_id, turn_id, lane, question_type, text (encrypted), first_token_ms, feedback |
| `ai_call` | id, session_id, provider, model, purpose, input/cached/output tokens, cost_micro_usd, latency_ms, status |
| `report` | id, session_id, scores_json, summary, created_at |
| `plan` | id, code, region, currency, price_minor, interval, included_seconds, features_json |
| `subscription` | id, user_id, plan_id, provider, provider_ref, status, period_start, period_end, cancel_at |
| `payment` | id, subscription_id, provider, provider_ref, amount_minor, currency, status, raw_event_id |
| `webhook_event` | id, provider, event_id (unique), payload, processed_at |
| `usage_ledger` | id, user_id, session_id?, kind (grant, consume, refund, expire), seconds, idempotency_key (unique), created_at |
| `consent_record` | id, user_id, session_id?, type, policy_version, accepted_at, ip_hash |
| `coupon`, `referral`, `feature_flag`, `notification` | Supporting tables |
| `audit_log` | id, actor_id, action, target, metadata, created_at (append-only) |

**Rules:** the usage balance is the sum of an append-only ledger, never a mutable counter. Transcripts and answers use application-level envelope encryption. `transcript_turn`, `answer` and `ai_call` are partitioned by month. Money is stored in minor units with currency.

---

## 12. Backend and desktop structure

### 12.1 Backend: modular monolith

| Option | Verdict |
|---|---|
| **Modular monolith** | **Chosen.** One deployment, one transaction boundary, small team |
| Microservices | Rejected for MVP: operational cost with no scaling need. Extraction order if ever needed: real-time gateway, then AI router, then billing |

```
apps/
  api/        NestJS (HTTP + WebSocket)
  worker/     same modules, job processors only
  web/        Next.js (marketing, dashboard, /admin)
  desktop/    Electron
packages/
  contracts/  Zod schemas, API and event types
  ui/         shared components
  config/     lint, tsconfig, env schema
```

| Module | Responsibility |
|---|---|
| `auth` | Sessions, OAuth, device authorisation, RBAC |
| `users`, `devices` | Profile, deletion, export, device limits |
| `plans`, `billing` | Catalogue, provider adapters (Paddle/Polar, Safepay), webhooks, refunds |
| `usage` | Ledger, quotas, heartbeat billing |
| `resumes`, `jobs`, `knowledge` | Parsing, analysis, chunking, retrieval |
| `sessions` | Lifecycle, modes, consent, retention |
| `realtime` | WebSocket gateway, backpressure, resume after disconnect |
| `stt` | Short-lived key issue, provider choice, reconciliation |
| `ai` | Provider interface, router, prompts (versioned), caching, cost capture, failover |
| `reports`, `notifications`, `analytics` | Reports, email, product events |
| `admin`, `audit`, `health` | Back office, append-only log, readiness |

**AI provider interface (concept):** `stream(request) → token events`, `estimateCost(usage)`, `capabilities()`, `health()`. The router uses a declarative policy table (purpose × plan × question type → ordered model list) stored in the database, so models change without deployment.

### 12.2 Desktop

| Process | Responsibility |
|---|---|
| Main | Windows, tray, shortcuts, permissions, updater, keychain, deep link |
| Renderer (dashboard) | Setup, history, settings |
| Renderer (assistant) | Floating window, always on top, adjustable opacity, **visible in screen share** |
| Utility process | Audio pipeline, VAD, STT socket, WebSocket client |

**Electron hardening:** `contextIsolation` on, `sandbox` on, `nodeIntegration` off, strict CSP, typed IPC allow-list, sender validation on every message, navigation and new windows blocked, no remote content with privileges. The reported Cluely flaw was an unvalidated `postMessage` handler that let opened websites take screenshots [S][9]. Test this class explicitly.

**Other desktop requirements**

| Area | Plan |
|---|---|
| Auth | System browser + PKCE; refresh token in OS keychain |
| Shortcuts | Ask now, hide/show, regenerate, shorter, capture region (Practice), end session; all remappable |
| Offline | Queue transcript, reconnect with sequence numbers |
| Updates | electron-updater, staged 5% → 25% → 100%, forced only for security |
| macOS signing | Apple Developer Program (about $99/year [U, not re-checked]), hardened runtime, notarisation |
| Windows signing | **Azure Artifact Signing public trust is not offered to Pakistan-based organisations** [V][50]. Buy an OV certificate with cloud key storage, from about $219/year plus signing tier [S][51], maximum validity ~458–460 days [S]. Expect SmartScreen warnings until reputation builds [V] |
| Crash reporting | Sentry with transcript scrubbing |
| Budget | ≤ 450 MB, ≤ 12% CPU, ≤ 3% idle |
| Test matrix | Win 10/11 × Intel/AMD/ARM; macOS 14.2, 15, 26 × Intel/Apple Silicon; wired, USB, Bluetooth; Zoom, Meet, Teams, Webex, browser calls |

---

## 13. API and WebSocket architecture

### 13.1 REST (prefix `/v1`)

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/device/start`, `/auth/device/complete`, `/auth/password/reset` |
| User | `GET/PATCH /me`, `POST /me/export`, `DELETE /me`, `GET/DELETE /me/devices/:id` |
| Resume | `POST /resumes/upload-url`, `POST /resumes`, `GET/PATCH/DELETE /resumes/:id` |
| Job targets | `POST/GET /jobs`, `POST /jobs/:id/analyze`, `DELETE /jobs/:id` |
| Knowledge | `POST/GET/DELETE /documents` |
| Sessions | `POST /sessions`, `POST /sessions/:id/consent`, `POST /sessions/:id/stt-token`, `POST /sessions/:id/end`, `GET /sessions`, `GET /sessions/:id`, `DELETE /sessions/:id`, `POST /sessions/:id/report` |
| Mock | `POST /mocks`, `GET /mocks/:id` |
| Billing | `GET /plans`, `POST /billing/checkout`, `POST /billing/portal`, `POST /billing/cancel`, `GET /usage` |
| Webhooks | `POST /webhooks/paddle`, `/webhooks/polar`, `/webhooks/safepay` |
| Admin | `GET /admin/users`, `/admin/usage`, `/admin/costs`, `/admin/providers`, `POST /admin/refunds`, `/admin/grants`, `PATCH /admin/routing`, `GET /admin/audit` |
| System | `GET /health`, `/ready`, `/app/version` |

### 13.2 WebSocket events

| Direction | Event | Payload |
|---|---|---|
| C→S | `session.join` | session_id, last_seq |
| C→S | `turn.partial` / `turn.final` | seq, speaker, text, timings, confidence |
| C→S | `answer.request` | trigger, style |
| C→S | `answer.cancel` | answer_id |
| C→S | `context.image` | object_key (Practice, or where permitted) |
| C→S | `heartbeat` | stream_open, seconds_streamed |
| C→S | `answer.feedback` | answer_id, rating |
| S→C | `session.ready` | limits, remaining_seconds |
| S→C | `question.detected` | question_id, text, type, confidence |
| S→C | `answer.delta` / `answer.done` | answer_id, lane, seq, text |
| S→C | `usage.update` / `usage.warning` | remaining_seconds |
| S→C | `provider.switched` | stage, provider |
| S→C | `session.ended` | reason |
| S→C | `error` | code, retryable |

Every event carries `event_id`, `session_id` and `seq`. Delivery is at least once; clients deduplicate. Servers replay from `last_seq` for 5 minutes.

---

## 14. Subscription and pricing strategy

### 14.1 Is PKR 20,000–25,000 right?

| Interpretation | USD | Verdict |
|---|---|---|
| Monthly, Pakistan | $72–$90 | **Too high.** Indeed's average Pakistani software engineer base is ~PKR 89,000/month [S][52], so this is 22–28% of pay. ChatGPT Plus costs about PKR 5,700 and Go about PKR 1,400 [S][53] |
| Monthly, international Premium | $72–$90 | **Reasonable.** Within the Sensei $89, Verve $84.99, Parakeet $99.90 range |
| **90-day Season Pass, Pakistan** | $72–$90 | **Best use of this number** |
| Hour bundle | $72–$90 | Only for 40+ hours |

No Pakistani competitor with public PKR pricing for this product was found; local prices below are hypotheses to test.

### 14.2 Recommended tiers

| Tier | Pakistan | International | Live hours | Includes |
|---|---|---|---|---|
| **Free trial** | PKR 0 | $0 | 30 min once | 1 mock, 1 resume. Verified email and device; no card |
| **Basic** | PKR 2,999/mo | $24/mo | 3 / 4 | Prep, 5 mocks, standard models |
| **Professional** | PKR 7,999/mo | $49/mo | 10 / 12 | Unlimited prep (fair use), 20 mocks, reports |
| **Premium** | PKR 14,999/mo | $89/mo | 25 / 30 | Premium coding models, priority support |
| **Season Pass (90 days)** | **PKR 24,999** | $129 | 40 total | Premium features, one payment, no renewal |
| **Hour packs** | 1 h PKR 999; 5 h PKR 3,999 | 1 h $12; 5 h $45 | | Valid 6 months |
| **Annual** | 10× monthly price | 10× monthly price | Monthly allowance, no rollover | Two months free |

Live hours include mock voice time at half rate. Regional prices require a local payment method and matching country to limit arbitrage.

### 14.3 Margin per tier at full allowance [E]

| Tier | Price | After fees and 4% refunds | AI cost at full allowance | Margin at full use | Margin at 40% use | Max hours for 70% margin | Hours to zero |
|---|---|---|---|---|---|---|---|
| PK Basic | $10.84 (PKR 2,999) | $9.99 | $1.47 (PKR 407) | 79% | 87% | 4 h | 20 h |
| PK Professional | $28.92 (PKR 7,999) | $26.82 | $4.91 (PKR 1,358) | 76% | 86% | 13 h | 54 h |
| PK Premium | $54.23 (PKR 14,999) | $50.38 | $12.28 (PKR 3,395) | 70% | 84% | 25 h | 102 h |
| **PK Season Pass** | $90.38 (PKR 24,999) | $84.03 | $19.64 (PKR 5,433) | 71% | 84% | 42 h | 171 h |
| PK 1-hour pack | $3.61 (PKR 999) | $3.25 | $0.49 (PKR 136) | 77% | 85% | 1 h | 6 h |
| PK 5-hour pack | $14.46 (PKR 3,999) | $13.35 | $2.46 (PKR 679) | 75% | 86% | 6 h | 27 h |
| Intl Basic | $24.00 (PKR 6,638) | $20.98 | $1.96 (PKR 543) | 79% | 84% | 8 h | 42 h |
| Intl Professional | $49.00 (PKR 13,553) | $43.35 | $5.89 (PKR 1,630) | 76% | 84% | 18 h | 88 h |
| Intl Premium | $89.00 (PKR 24,617) | $79.16 | $14.73 (PKR 4,075) | 72% | 82% | 34 h | 161 h |
| Intl Season Pass | $129.00 (PKR 35,681) | $114.95 | $19.64 (PKR 5,433) | 74% | 83% | 50 h | 234 h |
| Intl 1-hour pack | $12.00 (PKR 3,319) | $10.24 | $0.49 (PKR 136) | 81% | 84% | 3 h | 20 h |
| Intl 5-hour pack | $45.00 (PKR 12,447) | $39.78 | $2.46 (PKR 679) | 83% | 86% | 16 h | 81 h |

Before fixed infrastructure and support. Season Pass figures cover the whole 90 days.

### 14.4 Why not unlimited

One account used 160 hours in a month costs $79; a shared account used 300 hours costs $147. Either exceeds the $49 plan. If marketing needs "unlimited", use a published 40-hour fair-use cap, one concurrent session, two devices and paid top-up beyond it.

### 14.5 Payment providers for a Pakistan-based business

| Provider | Pakistani seller? | Fees | Verdict |
|---|---|---|---|
| **Paddle** | Pakistan not on the unsupported list [V][54] | 5% + $0.50 [V][55] | **Apply first.** Merchant of record. Risk: prohibited "exam preparation" and deceptive practices [V][7]. Confirm payout method |
| **Polar** | Pakistan listed for payouts [V][56] | 5% + $0.50 (Starter), +1.5% non-US cards; payouts $2/month + 0.25% + $0.25, up to 1% FX; $15 per dispute [V][57] | **Apply in parallel.** "Resume, hiring, or exam tools" get closer review [V][6] |
| **Safepay** | Yes (local) | 2.9% + PKR 30 cards, +0.3% international; wallets 1.5%; Raast up to 1.5%; PKR 3,000 per dispute; no setup or subscription fee [V][58] | **Use for Pakistan.** Subscriptions not available with Routing |
| Stripe | **No.** Not on the supported list [V][59] | | Only via a US/UK/UAE entity; approval not guaranteed |
| Lemon Squeezy | Was yes | | **Excluded: closed to sign-ups, shuts down 31 March 2027** [V][60] |
| Dodo Payments | **No** Pakistani merchant onboarding [S][61] | | Excluded |
| PayFast.pk, JazzCash, Easypaisa direct | Likely | Not confirmed [U] | Backup for wallets |
| US LLC + Stripe | Possible, ~$297–500 to form [S] | Stripe fees + compliance | Contingency; take US and Pakistani tax advice |

**Tax:** PSEB-registered IT exporters are reported to pay 0.25% final tax on foreign receipts; extension date is reported as 2029 or 2030 [S][62]. Confirm with a tax adviser whether merchant-of-record payouts qualify.

### 14.6 Billing operations

| Area | Plan |
|---|---|
| Verification | Signed webhooks, unique event IDs, daily reconciliation against provider |
| Metering | Server-side heartbeat every 15 s; reconcile with STT provider logs daily |
| Renewal failure | 3 retries over 7 days, then downgrade, keep data 30 days |
| Refunds | Full within 7 days if under 30 minutes used; unused hour packs within 14 days |
| Cancellation | One click, active to period end |
| Abuse | One live session, two devices, velocity limits, disposable-email block, device-hash trial limit, anomaly alerts above 3× median |

---

## 15. Financial projections

**Basis [E]:** variable AI $0.491/hour; blended payment fee 4.7% + $0.305 (half domestic, half international); 4% refund and chargeback reserve; taxes, salaries and marketing excluded from gross profit.

### 15.1 Monthly fixed infrastructure by scale

| Item | 10 subs | 100 subs | 500 subs | 1,000 subs | 5,000 subs | 10,000 subs |
|---|---|---|---|---|---|---|
| Backend hosting | $25 | $40 | $90 | $150 | $500 | $950 |
| Database | $20 | $30 | $70 | $120 | $450 | $850 |
| Redis/cache | $0 | $10 | $20 | $35 | $120 | $220 |
| Storage and bandwidth | $5 | $10 | $30 | $60 | $250 | $500 |
| Monitoring and logging | $0 | $30 | $60 | $100 | $350 | $650 |
| Signing and distribution | $35 | $35 | $35 | $35 | $35 | $35 |
| Other third-party (email etc.) | $20 | $35 | $60 | $100 | $350 | $650 |
| Customer support | $0 | $100 | $350 | $500 | $2,000 | $3,800 |
| **Total USD** | **$105** | **$290** | **$715** | **$1,100** | **$4,055** | **$7,655** |
| **Total PKR** | **29.0K** | **80.2K** | **197.8K** | **304.3K** | **1.12M** | **2.12M** |

Hosting on Hetzner-class servers; database managed or self-run (Neon charges $0.106/CU-hour and $0.35/GB-month on Launch [V][63]). Signing covers both certificates averaged monthly. GPU cost is zero in the recommended API architecture; see 10.3 for GPU variants.

### 15.2 Total AI + infrastructure cost per month

| Subscribers | 1 h/user | 5 h/user | 10 h/user | 20 h/user | 50 h/user |
|---|---|---|---|---|---|
| 10 | $110 (30.4K) | $130 (35.8K) | $154 (42.6K) | $203 (56.2K) | $351 (97.0K) |
| 100 | $339 (93.8K) | $536 (148.1K) | $781 (216.0K) | $1,272 (351.9K) | $2,745 (759.3K) |
| 500 | $961 (265.7K) | $1,943 (537.3K) | $3,170 (876.9K) | $5,625 (1.56M) | $12,991 (3.59M) |
| 1,000 | $1,591 (440.1K) | $3,555 (983.4K) | $6,010 (1.66M) | $10,921 (3.02M) | $25,652 (7.10M) |
| 5,000 | $6,510 (1.80M) | $16,331 (4.52M) | $28,607 (7.91M) | $53,158 (14.70M) | $126,813 (35.08M) |
| 10,000 | $12,565 (3.48M) | $32,207 (8.91M) | $56,758 (15.70M) | $105,861 (29.28M) | $253,171 (70.03M) |

### 15.3 AI + infrastructure cost per subscriber per month

| Subscribers | 1 h/user | 5 h/user | 10 h/user | 20 h/user | 50 h/user |
|---|---|---|---|---|---|
| 10 | $10.99 (PKR 3,040) | $12.96 (PKR 3,583) | $15.41 (PKR 4,262) | $20.32 (PKR 5,621) | $35.05 (PKR 9,695) |
| 100 | $3.39 (PKR 938) | $5.36 (PKR 1,481) | $7.81 (PKR 2,160) | $12.72 (PKR 3,519) | $27.45 (PKR 7,593) |
| 500 | $1.92 (PKR 531) | $3.89 (PKR 1,075) | $6.34 (PKR 1,754) | $11.25 (PKR 3,112) | $25.98 (PKR 7,187) |
| 1,000 | $1.59 (PKR 440) | $3.56 (PKR 983) | $6.01 (PKR 1,662) | $10.92 (PKR 3,021) | $25.65 (PKR 7,095) |
| 5,000 | $1.30 (PKR 360) | $3.27 (PKR 903) | $5.72 (PKR 1,583) | $10.63 (PKR 2,941) | $25.36 (PKR 7,015) |
| 10,000 | $1.26 (PKR 348) | $3.22 (PKR 891) | $5.68 (PKR 1,570) | $10.59 (PKR 2,928) | $25.32 (PKR 7,003) |

### 15.4 Scenario A: your price (PKR 22,500 = $81.34 per month)

| Subscribers | MRR | Payment fees | 1 h/user | 5 h/user | 10 h/user | 20 h/user | 50 h/user |
|---|---|---|---|---|---|---|---|
| 10 | $813 (225.0K) | $41 | $630 (174.2K) **77%** | $610 (168.7K) **75%** | $586 (162.0K) **72%** | $536 (148.4K) **66%** | $389 (107.6K) **48%** |
| 100 | $8,134 (2.25M) | $413 | $7,057 (1.95M) **87%** | $6,861 (1.90M) **84%** | $6,615 (1.83M) **81%** | $6,124 (1.69M) **75%** | $4,651 (1.29M) **57%** |
| 500 | $40,672 (11.25M) | $2,064 | $36,021 (9.96M) **89%** | $35,039 (9.69M) **86%** | $33,811 (9.35M) **83%** | $31,356 (8.67M) **77%** | $23,991 (6.64M) **59%** |
| 1,000 | $81,345 (22.50M) | $4,128 | $72,372 (20.02M) **89%** | $70,408 (19.47M) **87%** | $67,953 (18.80M) **84%** | $63,042 (17.44M) **77%** | $48,311 (13.36M) **59%** |
| 5,000 | $406,725 (112.50M) | $20,641 | $363,304 (100.49M) **89%** | $353,484 (97.77M) **87%** | $341,208 (94.38M) **84%** | $316,656 (87.59M) **78%** | $243,002 (67.21M) **60%** |
| 10,000 | $813,449 (225.00M) | $41,282 | $727,064 (201.11M) **89%** | $707,422 (195.67M) **87%** | $682,871 (188.88M) **84%** | $633,768 (175.30M) **78%** | $486,458 (134.55M) **60%** |

Cells: gross profit USD (PKR) and gross margin, after AI, infrastructure, support, fees and refund reserve.

### 15.5 Scenario B: blended recommended pricing ($30 = PKR 8,298 average revenue)

| Subscribers | MRR | Payment fees | 1 h/user | 5 h/user | 10 h/user | 20 h/user | 50 h/user |
|---|---|---|---|---|---|---|---|
| 10 | $300 (83.0K) | $17 | $161 (44.5K) **54%** | $141 (39.1K) **47%** | $117 (32.3K) **39%** | $68 (18.7K) **23%** | -$80 (-22.0K) **-27%** |
| 100 | $3,000 (829.8K) | $172 | $2,369 (655.4K) **79%** | $2,173 (601.0K) **72%** | $1,927 (533.1K) **64%** | $1,436 (397.3K) **48%** | -$37 (-10.1K) **-1%** |
| 500 | $15,000 (4.15M) | $857 | $12,582 (3.48M) **84%** | $11,600 (3.21M) **77%** | $10,372 (2.87M) **69%** | $7,917 (2.19M) **53%** | $552 (152.6K) **4%** |
| 1,000 | $30,000 (8.30M) | $1,715 | $25,494 (7.05M) **85%** | $23,530 (6.51M) **78%** | $21,075 (5.83M) **70%** | $16,164 (4.47M) **54%** | $1,433 (396.5K) **5%** |
| 5,000 | $150,000 (41.49M) | $8,575 | $128,915 (35.66M) **86%** | $119,094 (32.94M) **79%** | $106,818 (29.55M) **71%** | $82,267 (22.76M) **55%** | $8,612 (2.38M) **6%** |
| 10,000 | $300,000 (82.98M) | $17,150 | $258,285 (71.44M) **86%** | $238,643 (66.01M) **80%** | $214,092 (59.22M) **71%** | $164,989 (45.64M) **55%** | $17,679 (4.89M) **6%** |

Cells: gross profit USD (PKR) and gross margin, after AI, infrastructure, support, fees and refund reserve.

**Reading the tables**

- **Scenario A is the best margin but the weakest demand assumption.** Expect far fewer Pakistani subscribers at that price.
- **Scenario B at 50 hours is nearly break-even.** This is why allowances matter; no recommended tier includes 50 hours.
- **At 5–10 hours, Scenario B earns 64–80% gross margin from 100 subscribers up.**
- Cost per interview: a 45-minute interview costs about **$0.37 (PKR 102)**.

### 15.6 Break-even subscribers

Contribution is after AI, fees, refunds and $1.00 per user of infrastructure and support.

| Monthly operating budget (team, marketing, tools) | Scenario A, 10 h | Scenario B, 5 h | Scenario B, 10 h |
|---|---|---|---|
| $3,000 (PKR 0.83M) | 45 | 127 | 142 |
| $6,000 (PKR 1.66M) | 89 | 254 | 284 |
| $10,000 (PKR 2.77M) | 147 | 424 | 473 |

Build-cost recovery: at 1,000 subscribers, Scenario B, 5 hours, gross profit is about $23,500/month. After $10,000 of operating cost, a $41,100 build is recovered in about three months **at that scale**. Reaching 1,000 subscribers is the hard part, and acquisition cost is unknown.

### 15.7 Sensitivity

| Change | Effect |
|---|---|
| STT price doubles | +$0.26/hour; Scenario B at 10 h loses about 9 points of margin |
| One mixed STT stream works | −$0.13/hour |
| On-device STT for half of hours | −$0.13/hour |
| Premium models for everyone | +$0.29/hour |
| Refunds 10% instead of 4% | −6 points |
| Acquisition cost $25, two-month lifetime at $30 | Consumes ~$12.50 of ~$24 monthly contribution |

**Churn is structural:** people stop when they find a job. Season Passes and hour packs fit that behaviour better than long subscriptions.

---

## 16. Infrastructure and deployment

| Stage | Setup |
|---|---|
| Development | Docker Compose, provider sandboxes, recorded audio fixtures |
| Beta (≤100) | One app server + worker, managed PostgreSQL, object storage, Cloudflare |
| 1,000 | Two app servers behind a load balancer, PostgreSQL with replica, daily restore test |
| 10,000 | 4–6 app servers, Redis, read replica, second region for the gateway |

- **CI/CD:** GitHub Actions; checks, migrations, blue-green deploy; signed desktop builds on macOS and Windows runners.
- **Backups:** point-in-time recovery 7 days, encrypted weekly off-site copy. RPO 5 min, RTO 1 hour.
- **Observability:** traces per question (capture → token), dashboards for latency, cost per hour and provider errors; alerts on p95, spend per hour, webhook failure.
- **Spend protection:** provider budget caps, global daily limit, per-user limit, admin kill switch.

---

## 17. UI/UX requirements

### 17.1 Screens

| Surface | Screen | Essentials |
|---|---|---|
| Web | Landing | Value, honest-use statement, PKR/USD price switch, latency page, download |
| Web | Auth | Email, Google; device link |
| Web/Desktop | Onboarding | Goal → resume → job → audio check → first mock, under 5 minutes |
| Both | Dashboard | Next interview, hours left, start button, recent sessions |
| Both | Resume management | Parsed profile, edit, versions, delete |
| Desktop | Interview setup | Mode, job, language, consent, audio meters |
| Desktop | **Live assistant** | Question bar, outline (3–5 bullets), answer, controls, timer, usage, recording indicator |
| Both | Mock interview | Interviewer prompt, timer, follow-ups |
| Both | History, report | Transcript, answers, strengths, next actions, delete |
| Web | Billing | Plan, meter, invoices, cancel |
| Both | Settings | Shortcuts, opacity, instructions, privacy, devices |
| Web | Admin | Users, revenue, cost per hour, providers, refunds, audit |

### 17.2 Journey

```mermaid
flowchart LR
  A[Landing] --> B[Sign up] --> C[Resume + job] --> D[Audio check] --> E[Free mock]
  E --> F[Feedback report] --> G{Interview coming?}
  G -- yes --> H[Choose plan or pass] --> I[Mode + consent] --> J[Live session] --> K[Report]
  G -- no --> L[Daily practice] --> E
  K --> L
```

### 17.3 Design system

Neutral surfaces with one accent; 14–16 px base; 8 px grid; light and dark. The live window favours glanceability: outline first, at most five bullets, no scrolling to reach the key point, keyboard-only operation. WCAG 2.2 AA contrast, reduced-motion support, screen-reader labels, adjustable text size, full RTL support for Urdu.

---

## 18. Security, privacy and compliance

### 18.1 Positioning and interview integrity

**Recommendation: do not build screen-share hiding, process hiding or proctoring evasion.**

| Reason | Detail |
|---|---|
| User harm | Employers such as Amazon forbid undisclosed AI use [S]; candidates risk withdrawn offers |
| Payment risk | Providers prohibit deceptive practices [V][6][7][64]. Losing the account stops revenue |
| Distribution risk | Microsoft can revoke signing for confirmed misuse under its service [V][65] |
| Market signal | Cluely moved away from this positioning [S][5] |

**Controls in the product**

- Mode selection with a plain statement of what each allows; record the user's confirmation.
- Full live answers require confirming that the employer permits assistance. Ready-made disclosure message to copy.
- Visible window, visible recording indicator, normal app name and process.
- Detect known assessment/proctoring pages when the user captures them and decline to answer.
- Terms that forbid impersonation and prohibited use; suspension process.

Confirmation does not prove permission. It sets expectations and supports enforcement.

### 18.2 Recording and transcription consent

Bloomberg Law lists California, Florida, Illinois, Maryland, Massachusetts, Montana, New Hampshire, Pennsylvania and Washington as all-party-consent states [S][66]. Otter.ai and Granola face suits over transcription without all-party consent [S][66][67]. Courts differ on whether a vendor that may reuse data is a third-party eavesdropper, so **our STT and LLM contracts must forbid reuse or training**.

Plan: no audio stored; consent reminder by user location; disclosure script; default 30-day transcript retention with a zero-retention option; immediate deletion. **Engage counsel in Pakistan, the EU and the US before launch.**

### 18.3 Regulation

| Law | Position |
|---|---|
| GDPR | Applies when serving EU users: DPA, sub-processor list, transfers (SCCs), access/erasure, DPIA for transcript processing. Interviewers are data subjects too |
| EU AI Act Art. 50 | Transparency duties reported in force since 2 August 2026; not delayed by the Digital Omnibus except narrow marking relief to 2 December 2026 [S][68]. Label AI output. Confirm our role with counsel |
| Pakistan | No comprehensive data protection act found in force; PECA 2016 (amended 2025) applies [S][62]. Follow GDPR-grade practice anyway |
| US states | Consent laws above; CCPA when thresholds are met |
| Platforms | Zoom's acceptable-use page covers impersonation and private information; no rule on consent to record was found on it [V][69]. Meet and Teams terms not reviewed [U]. We integrate with none of them and join no meetings |

### 18.4 Technical controls

| Area | Control |
|---|---|
| Transport | TLS 1.3 everywhere; secure WebSocket. (This is not end-to-end encryption; providers must see content to process it. Do not market it as such) |
| At rest | Disk encryption plus envelope encryption of resumes, transcripts, answers |
| Auth | Argon2id, rotating refresh tokens with reuse detection, PKCE, MFA for admins |
| Keys | Provider keys in a secrets manager, server-side only; STT keys ~60 s lifetime |
| Business logic | Prompts, routing and quotas on server |
| Prompt injection | Resume, JD, transcript and screen text treated as untrusted data in delimited blocks; no tools with side effects; output rendered as sanitised text; injection test set in CI |
| Payments | Hosted checkout only; no card data touches us |
| Uploads | Type and size limits, malware scan, isolated parsing |
| Abuse | Section 14.6 |
| Audit | Append-only log of admin and data access |
| Deletion | Self-service; hard delete within 30 days including vectors and backups by expiry |
| Testing | Dependency and secret scanning, Electron checklist, external penetration test before launch |

### 18.5 Provider retention summary

| Provider | Finding |
|---|---|
| OpenAI | No training by default; logs ≤30 days; zero retention on approval [V][37] |
| Groq | Not retained by default; zero retention available [V][36] |
| Soniox | States audio processed in memory only [S][70]. Training policy and certifications **to confirm in the DPA** |
| Deepgram, AssemblyAI, Anthropic, Google | Confirm in DPA before use [U] |

---

## 19. MVP scope

**In:** Windows and macOS 14.2+; auth; resume and JD; Practice, Prep and both Live modes; English plus Urdu beta; two-lane answers; STAR; coding in Practice; history and basic report; plans, packs, Season Pass, metering; admin core; signed auto-updates; consent and deletion.

**Out:** Linux, mobile, on-device STT, RAG library, spoken AI interviewer, scored analytics, referrals, teams, self-hosted models, live screen analysis.

**Release gates:** latency and accuracy targets met on the test matrix; provider approval in writing; penetration-test criticals closed; AI cost ≤ $0.60/hour measured over 100 beta hours.

---

## 20. Milestone roadmap

Cost at **$15/hour** blended loaded in-house rate [E]. (Levels.fyi lists senior Lahore median total pay near PKR 3.84M/year [S][52], about $7/hour before overhead.) An agency rate of $25 raises totals by two-thirds.

Roles: **DE** desktop/audio, **BE** backend/AI, **FE** web full-stack, **UX**, **QA**, **PM**.

| # | Milestone | Objectives and tasks | Technical needs | Depends on | Hours | Team | Cost USD (PKR) | Main risk | Acceptance criteria |
|---|---|---|---|---|---|---|---|---|---|
| M0 | Research and feasibility | Provider approvals, legal scoping, accent dataset, vendor accounts (trial credits) | Test audio, sandbox accounts | Your approval | 120 | BE, PM | 1,800 (0.50M) | Approval refused | Written answer from ≥1 provider; 200-question eval set |
| M1 | Architecture and database | Contracts, schema, threat model, ADRs | Prisma schema draft | M0 | 80 | BE, DE | 1,200 (0.33M) | Over-design | Schema, API and threat model reviewed |
| M2 | UI/UX | Flows, prototypes, design system, 8 user tests | Figma | M0 | 160 | UX, PM | 2,400 (0.66M) | Cluttered live window | 8 users complete setup unaided |
| M3 | **Proof of concept** | Audio on both OSes, STT bake-off, LLM bake-off, latency from Pakistan | Electron spike | M0 | 160 | DE, BE | 2,400 (0.66M) | Audio failures | **Go/no-go:** outline p50 ≤ 2.2 s; capture works on ≥ 95% of test machines; WER ≤ 12% on our accents |
| M4 | Backend foundation | Auth, users, devices, jobs, logging, CI | NestJS, PostgreSQL | M1 | 200 | BE | 3,000 (0.83M) | Scope creep | Auth and RBAC tests pass; deploy automated |
| M5 | Desktop foundation | Shell, windows, login, updater, hardening, signing | Certificates | M1, M3 | 200 | DE | 3,000 (0.83M) | Signing delays | Signed build updates itself on both OSes |
| M6 | Audio and transcription | Capture, VAD, STT client, device changes, reconnect | Short-lived keys | M3, M5 | 240 | DE, BE | 3,600 (1.00M) | Bluetooth, echo | 60-min session with no loss on the matrix |
| M7 | AI integration | Provider layer, prompts, routing, caching, resume/JD, evals | Provider APIs | M4 | 240 | BE | 3,600 (1.00M) | Generic answers | ≥ 4.0/5 blind score; failover works |
| M8 | Real-time assistance | Detection, speculation, streaming, live UI, modes, consent | WebSocket | M6, M7, M2 | 240 | DE, BE | 3,600 (1.00M) | False triggers | Detection precision ≥ 90%, recall ≥ 85%; latency targets met |
| M9 | Subscription and payments | Plans, checkout, webhooks, ledger, refunds, packs | Provider accounts | M4, M0 | 200 | BE, FE | 3,000 (0.83M) | Provider change | Ledger reconciles to zero difference over 500 test events |
| M10 | Web and admin | Landing, dashboard, billing, admin | Next.js | M2, M4 | 240 | FE | 3,600 (1.00M) | Scope creep | Admin handles refund, grant, routing change |
| M11 | Testing and QA | Matrix, regression, accessibility, load | Device lab | M8–M10 | 220 | QA, all | 3,300 (0.91M) | Device variety | No open critical or high bugs |
| M12 | Performance | Memory, CPU, latency, cost | Profilers | M8 | 100 | DE, BE | 1,500 (0.41M) | Electron memory | All section 3 targets met |
| M13 | Security testing | Pen test support, fixes, privacy review | External tester (fee extra, $2–5k [E]) | M9, M10 | 100 | BE, DE | 1,500 (0.41M) | Late findings | No criticals; deletion verified |
| M14 | Beta | 50–100 users, 4 weeks, support | Feedback tools | M11–M13 | 160 | All | 2,400 (0.66M) | Low recruitment | ≥ 100 live/mock hours; ≥ 40% "very disappointed" if removed |
| M15 | Production launch | Monitoring, runbooks, staged release | Production | M14 | 80 | All | 1,200 (0.33M) | Launch load | 14 days within targets |
| | **MVP total** | | | | **2,740** | | **41,100 (11.37M)** | | |
| M16 | Post-launch (8 weeks) | On-device STT pilot, scored reports, referrals, RAG | | M15 | 320 | All | 4,800 (1.33M) | | STT cost per hour −25% |

At $25/hour the MVP is $68,500 (PKR 18.95M). External extras [E]: legal $3,000–8,000, penetration test $2,000–5,000, devices $1,500, certificates $350–600.

---

## 21. Timeline and resources

```mermaid
gantt
  dateFormat YYYY-MM-DD
  axisFormat %b %d
  section Validate
  M0 Feasibility and approvals :a0, 2026-12-07, 3w
  M3 Proof of concept          :a3, after a0, 3w
  M1 Architecture              :a1, after a0, 2w
  M2 UI/UX                     :a2, after a0, 5w
  section Build
  M4 Backend foundation        :b4, after a3, 4w
  M5 Desktop foundation        :b5, after a3, 4w
  M6 Audio and STT             :b6, after b5, 4w
  M7 AI integration            :b7, after b4, 4w
  M9 Payments                  :b9, after b4, 4w
  M10 Web and admin            :b10, after b4, 5w
  M8 Real-time assistance      :b8, after b6, 4w
  section Release
  M11-M13 QA, perf, security   :c1, after b8, 4w
  M14 Beta                     :c2, after c1, 4w
  M15 Launch                   :c3, after c2, 1w
```

Dates are illustrative and assume approval by early December. Total about 27 weeks with ~3.5 full-time equivalents: DE 1.0, BE 1.0, FE 0.75, UX 0.3, QA 0.3, PM 0.2. One experienced developer alone would need roughly 11–14 months [E].

**Spend gate:** only M0–M3 (520 hours, $7,800 / PKR 2.16M) is committed before the go/no-go decision.

---

## 22. Risks and mitigation

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Payment provider rejects or closes account | Medium | Critical | Written approval in M0; two providers; no stealth; Safepay separate |
| Accent or Urdu accuracy too low | Medium | High | Bake-off in M3; key-term hints; two providers |
| Latency from Pakistan misses target | Medium | High | Measure first; regional endpoints; speculation; fast lane |
| Audio capture failures | Medium | High | Level check, device matrix, native helper contingency |
| Consent or wiretap claim | Medium | High | No audio storage, consent flow, no-training contracts, counsel |
| Employer detection and backlash | High | Medium | Prep and practice first; permitted live use |
| High churn | High | High | Season Pass, packs, practice loop |
| Cheap rivals and open source | High | Medium | Local pricing, trust, support, quality |
| Model price or availability changes | High | Low | Provider layer; note Gemini 3.8 Flash price rise on 1 Jan 2027 |
| Soniox concurrency limit (10) | High | High | Request increase in M0; Deepgram fallback at 150 |
| STT metering bypass | Low | Medium | Reconciliation; relay option |
| Account sharing and trial abuse | High | Medium | Section 14.6 |
| Signing delays for a Pakistani entity | Medium | Medium | Start in M0; CA-issued OV certificate |
| Rupee depreciation | Medium | Medium | Review PKR prices quarterly |
| Key-person dependency | Medium | High | ADRs, runbooks, pairing |

---

## 23. Final recommended architecture

| Area | MVP decision | Scale trigger and change |
|---|---|---|
| Desktop | Electron; Windows + macOS 14.2+ | Native helper if audio failures > 3% |
| Audio | Two separate channels, no stored audio | One mixed stream if accuracy holds |
| STT | Soniox direct with short-lived keys; Deepgram fallback | On-device in Phase 2; self-host review > 8,000 cloud hours/month |
| LLM | Luna + Terra; Sonnet 5.5 or Sol for coding | Re-evaluate quarterly; self-host review > 95,000 hours/month |
| Backend | NestJS modular monolith + worker | Split gateway when needed |
| Data | PostgreSQL + pgvector + pg-boss | Redis above ~1,000 concurrent sessions |
| Web | One Next.js app | |
| Payments | Paddle or Polar + Safepay | Add entity and Stripe if justified |
| Pricing | Hour allowances, packs, PKR 24,999 Season Pass | Test after beta |
| Trust | Visible, consent-based, deletable | |

### Decisions needed from you

1. **Positioning:** approve the visible, consent-based approach without stealth features?
2. **Pricing:** approve PKR 24,999 as a 90-day pass, with lower monthly tiers?
3. **Market order:** Pakistan and international together, or international first?
4. **Entity:** Pakistan-registered company only, or also a foreign entity? This affects payments and signing.
5. **Budget gate:** approve only M0–M3 ($7,800) first?
6. **Interview Buddy:** which product (URL) did you mean?

**Development has not started and will not start without your explicit approval.**

---

## 24. Sources (accessed 24 November 2026)

1. OpenAI API pricing: https://developers.openai.com/api/docs/pricing
2. Anthropic pricing: https://platform.claude.com/docs/en/about-claude/pricing
3. Artificial Analysis, GPT-6 Luna: https://artificialanalysis.ai/models/gpt-6-luna
4. Artificial Analysis, GPT-6.1 Terra: https://artificialanalysis.ai/models/gpt-6-1-terra
5. Wikipedia, Cluely: https://en.wikipedia.org/wiki/Cluely
6. Polar acceptable use: https://polar.sh/docs/merchant-of-record/acceptable-use
7. Paddle prohibited products: https://www.paddle.com/help/start/intro-to-paddle/what-am-i-not-allowed-to-sell-on-paddle
8. Cluely pricing: https://cluely.com/pricing
9. Cluely security and reviews (competitor blog; Trustpilot): https://www.finalroundai.com/blog/cluely-data-breach ; https://ca.trustpilot.com/review/cluely.com
   The widely repeated "83,000-user breach" is disputed and is not relied on here.
10. Parakeet AI: https://www.parakeet-ai.com/
11. Final Round AI pricing: https://www.finalroundai.com/pricing
12. Price-per-hour comparison (published by a competitor, checked 13 Nov 2026): https://copilotinterview.com/blog/ai-interview-copilots-compared-on-price-per-hour
13. LockedIn AI: https://docs.lockedinai.com/docs/billing/plans-credits-and-promos ; https://copilotinterview.com/blog/lockedin-ai-pricing
14. Copilot pricing comparisons: https://renekin.com/blog/ai-interview-copilot-pricing ; https://extrabrain.app/blog/best-ai-interview-copilots-2026/ ; https://copilotinterview.com/blog/ai-interview-copilots-compared-on-billing-terms
15. AI Interview Buddy directory listings: https://www.capterra.com/p/10040075/AI-Interview-Buddy/ ; https://www.getapp.com/all-software/a/ai-interview-buddy/
16. Natively: https://github.com/Natively-AI-assistant/natively-cluely-ai-assistant
17. Pluely: https://awesome.ecosyste.ms/projects/github.com%2Fiamsrikanthnani%2Fpluely
18. Entrepreneur, in-person interviews: https://www.entrepreneur.com/business-news/google-mckinsey-reintroduce-in-person-interviews-due-to-ai/496041
19. ITPro, Amazon (14 Mar 2025): https://www.itpro.com/business/careers-and-training/amazon-bans-ai-tools-during-job-interviews
20. Allwork.Space (Sep 2026): https://allwork.space/2026/09/employers-are-changing-job-interviews-to-catch-ai-cheating-from-camera-pans-to-hand-wave-tests/
21. Fabric figure, reported in search results on employer responses: https://builtin.com/articles/ai-job-interview-cheating-debate (the exact page carrying this figure was not confirmed)
22. Electron vs Tauri measurements: https://tech-insider.org/tauri-vs-electron-2026/ ; https://betterstack.com/community/guides/scaling-nodejs/tauri-vs-electron-vs-deno-vs-electrobun/ ; https://dev.to/gethopp/tauri-vs-electron-performance-bundle-size-and-the-real-trade-offs-1el4
23. Electron desktopCapturer: https://www.electronjs.org/docs/latest/api/desktop-capturer
24. Soniox direct streaming: https://docs.soniox.com/stt/guides/direct-stream
25. Soniox limits: https://docs.soniox.com/stt/rt/limits-and-quotas
26. Artificial Analysis, Cerebras: https://artificialanalysis.ai/providers/cerebras
27. Artificial Analysis, Groq: https://artificialanalysis.ai/providers/groq
28. Artificial Analysis, Claude Haiku 5.5 and leaderboard: https://artificialanalysis.ai/models/claude-haiku-5-5 ; https://artificialanalysis.ai/leaderboards/models
29. Gemini pricing: https://aistudio.google.com/docs/pricing ; https://artificialanalysis.ai/models/gemini-3-5-flash-lite
30. DeepSeek pricing: https://api-docs.deepseek.com/quick_start/pricing
31. Groq models: https://console.groq.com/docs/models
32. Together pricing: https://www.together.ai/pricing
33. Fireworks pricing: https://fireworks.ai/pricing
34. Mistral pricing: https://mistral.ai/pricing
35. OpenRouter pricing: https://openrouter.ai/pricing
36. Groq data: https://console.groq.com/docs/your-data
37. OpenAI data controls: https://developers.openai.com/api/docs/guides/your-data
38. Soniox pricing and comparison: https://soniox.com/pricing ; https://soniox.com/compare-stt
39. Deepgram pricing: https://deepgram.com/pricing
40. AssemblyAI pricing: https://www.assemblyai.com/pricing
41. AWS Transcribe pricing: https://aws.amazon.com/transcribe/pricing/
42. AssemblyAI benchmarks: https://www.assemblyai.com/benchmarks
43. Soniox benchmarks: https://soniox.com/benchmarks
44. Micdrop on STT APIs: https://micdrop.dev/blog/top-speech-to-text-apis-voice-agents
45. On-device streaming ASR paper: https://arxiv.org/html/2604.14493v2
46. Nemotron Speech Streaming: https://huggingface.co/nvidia/nemotron-speech-streaming-en-0.6b
47. Parakeet CoreML: https://huggingface.co/FluidInference/parakeet-tdt-0.6b-v3-coreml
48. RunPod pricing: https://www.runpod.io/pricing
49. Hetzner price changes: https://northflank.com/blog/hetzner-cloud-server-price-increases ; https://trackvps.com/hetzner-cloud-pricing ; https://cloudtally.eu/hetzner-cloud-prices
50. Azure Artifact Signing quickstart (supported countries): https://learn.microsoft.com/en-us/azure/artifact-signing/quickstart
51. Code-signing certificates: https://www.ssldragon.com/ssl-certificates/code-signing/ ; https://ssl.com/guide/esigner-pricing-for-code-signing/
52. Pakistani salaries: https://pk.indeed.com/career/software-engineer/salaries ; https://www.levels.fyi/t/software-engineer/levels/senior/locations/islamabad-pak.md
    (sources measure different things and do not reconcile)
53. ChatGPT pricing in Pakistan: https://whizi.io/resources/chatgpt-plus-price-in-pakistan/ ; https://digiteazy.com/chatgpt-plus-price-in-pakistan/
54. Paddle countries: https://www.paddle.com/help/start/intro-to-paddle/which-countries-are-supported-by-paddle
55. Paddle pricing: https://www.paddle.com/pricing
56. Polar countries: https://polar.sh/docs/merchant-of-record/supported-countries
57. Polar fees: https://polar.sh/docs/merchant-of-record/fees
58. Safepay pricing: https://getsafepay.pk/pricing
59. Stripe countries: https://stripe.com/global
60. Lemon Squeezy: https://docs.lemonsqueezy.com/help/getting-started/supported-countries
61. Dodo Payments on Pakistan: https://dodopayments.com/blogs/sell-software-from-pakistan
62. Pakistani tax and data protection: https://filing.pk/blog/freelancer-tax-pakistan ; https://pakcec.com/data-protection-law-pakistan/ ; https://bvlogic.com/b2b/pakistan/
63. Neon pricing: https://neon.com/pricing
64. Stripe restricted businesses: https://stripe.com/legal/restricted-businesses
65. Azure Artifact Signing FAQ: https://learn.microsoft.com/en-us/azure/artifact-signing/faq
66. Bloomberg Law on AI notetaking: https://news.bloomberglaw.com/ip-law/ai-notetaking-poses-wiretapping-discovery-and-ethical-pitfalls
67. Computerworld on Granola: https://www.computerworld.com/?p=4206255
68. EU AI Act Article 50: https://www.gibsondunn.com/eu-ai-act-omnibus-agreement-postponed-high-risk-deadlines-and-other-key-changes/ ; https://elevateconsult.com/insights/eu-ai-act-article-50-icp-impact/
69. Zoom acceptable use: https://www.zoom.com/en/trust/acceptable-use-guidelines/
70. Soniox Urdu: https://soniox.com/speech-to-text/urdu
71. Exchange rate: https://pakera.pk/pkr-dollar-exchange-rate-6-november-2026-pakistan/ ; https://www.investify.pk/dollar-rate-in-pakistan

### Not verified in this research

Azure Speech price; confirmed Google STT price; Mistral Voxtral price; Cerebras price list and rate limits; independent latency for Interview Coder, Sensei, Verve or LockedIn; Windows loopback detail in Electron docs; GPU stream and generation capacity; Paddle payout route to Pakistan; Soniox training policy and certifications; Meet and Teams terms; Apple programme fee; Pakistani competitors; acquisition cost; any legal conclusion (seek counsel).
