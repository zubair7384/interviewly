# Speech and model shortlist, and bake-off method

Prices were read on 24 November 2026 (plan sections 6 and 7). Re-check them before opening paid accounts.

## Speech-to-text

| Role | Provider | Price per stream-hour | Why it is on the list | Watch |
| --- | --- | --- | --- | --- |
| Lead | Soniox real-time (v6) | USD 0.12 | Cheapest; diarization included; Urdu claimed; EU region | Default limit is 10 concurrent streams and 300 minutes per stream. Confirm billing on silence and the training policy |
| Fallback | Deepgram Nova-3 (and Flux for turn detection) | USD 0.29 promo | 150 concurrent streams; USD 200 free credit | Diarization costs extra; Urdu support to test |
| Benchmark | AssemblyAI 3.7 Realtime | USD 0.30 | Strong on Indian-accented English in its own tests | Bills connection time, including silence |

## Language models

| Tier | Candidates | Settings |
| --- | --- | --- |
| Fast (about 80% of answers) | Gemini 2.5 Flash-Lite; GPT-6 Luna; Claude Haiku 5.5; gpt-oss-120b on Groq or Cerebras | Reasoning off or the lowest level; cached prefix |
| Strong (coding, system design, Premium) | GPT-6.1 Terra; Claude Sonnet 5.5; GPT-6.2 Sol | Lowest reasoning that holds quality |

## Bake-off method (run in milestone 4)

**Speech**

1. Use the accent recordings from [accent-recording-plan.md](accent-recording-plan.md): about 2 hours of English and 30 minutes of Urdu and Urdu-English.
2. Stream each file in real time to every provider through the same relay code, from a machine in Pakistan to an EU server.
3. Measure word error rate against the human transcript (lower-case, no punctuation), the delay from end of speech to final text, and the share of questions correctly detected from the transcript.
4. Report results by speaker group as well as overall.

**Models**

1. Take 100 questions from [evaluation-set.csv](evaluation-set.csv): 30 behavioral, 25 technical, 10 system design, 10 coding, 15 follow-ups, 10 introduction and role-fit.
2. Give every model the same system prompt, the same sample resume and job description, and the conversation so far for follow-ups.
3. Measure time to first token from Pakistan through the EU server: 20 runs per model, at two times of day, reporting median and 95th percentile.
4. Have two reviewers score each answer from 1 to 5 without knowing the model, on relevance, use of the resume, correctness, brevity and usefulness to read aloud.
5. Record cost per answer from the providers' usage data.

**Decision rule**

- Speech: lowest word error rate, provided it is at or below 12% overall, no speaker group is above 18%, and the median delay is under 350 ms. Ties go to the lower price.
- Fast model: highest quality score with median first token under 700 ms from Pakistan. Strong model: highest quality with first token under 2.5 s.
- Write the result as a one-page decision record.

## Accounts to open

| Service | Purpose | Free credit | Note |
| --- | --- | --- | --- |
| Soniox | Lead speech | Check at sign-up | Ask for 50 concurrent streams for testing |
| Deepgram | Fallback speech | USD 200 | |
| AssemblyAI | Speech benchmark | USD 50 | |
| OpenAI | Luna, Terra, Sol | Varies | Set a monthly spend limit |
| Anthropic | Haiku 5.5, Sonnet 5.5 | Varies | Set a monthly spend limit |
| Google AI Studio (paid tier) | Gemini Flash-Lite | Varies | Never use the free tier for real data |
| Groq and Cerebras | gpt-oss-120b | Varies | |

Suggested cap for all provider spending across milestones 1–4: USD 200 (PKR 56,000). Use company email addresses and billing, and store keys in a password manager, never in documents or chat.
