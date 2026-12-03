# Milestone 4: Proof of concept

**Started:** 3 December 2026. **Code:** [`poc/`](../../poc/README.md). **Status:** built and tested with fake providers; the go/no-go decision is waiting for real measurements.

## What was built

| Part | Status |
| --- | --- |
| Binary audio protocol (20 ms frames, two channels) and event envelope | Done, tested |
| Relay: WebSocket sessions, speech providers (fake, Soniox, Deepgram), model providers (fake, OpenAI-compatible) | Done; live adapters untested without keys |
| Question detection: rules, plus "unclear" utterances sent to a classifier model | Done |
| Speculative answers from stable partial text, with retraction and no duplicate answers | Done |
| Answer limits (90 per hour, one at a time), origin check, malformed-frame rejection | Done, tested |
| Desktop app: overlay, system-audio loopback and microphone at 16 kHz, screen-share protection, self-test, global shortcuts, security baseline | Written; Electron run pending (see below) |
| Benchmarks: detection, end-to-end timing, model first-token time, word error rate | Done |
| Tests | 18 of 18 pass (`npm test`) |

## Results so far

### Question detection

| Test set | Questions detected | Non-questions wrongly triggered | Target |
| --- | --- | --- | --- |
| Evaluation set (240 lines) | 100% | 0% | 90% / 10% |
| Same, question marks removed | 100% | 0% | |
| Fresh holdout (40 lines, written after the rules) | **80%** | **13%** | Fails |
| Holdout, question marks removed | **52%** | **13%** | Fails |

The evaluation-set scores are not trustworthy, because the same person wrote the set and the rules. On new phrasings the rules alone miss the target. Most misses (4 of 5, and 10 of 12 without punctuation) are flagged as unclear and would go to the classifier model, which cannot be measured without a real model. The two false triggers were meeting logistics ("Can you see the document I just shared?"). The holdout was not used to tune the rules, so it stays a fair test.

### Timing through the relay (fake providers)

| Measure | Median | 95th percentile |
| --- | --- | --- |
| End of speech to first answer token | 1,132 ms | 1,137 ms |
| Final transcript to first token | 453 ms | 458 ms |

The fake delays add up to 1,150 ms (500 ms end-of-speech silence, 200 ms speech finalisation, 450 ms model first token), so the relay itself adds almost nothing locally. Real numbers depend on the providers and the network from Pakistan.

### Bugs found and fixed by the benchmarks

- A two-word partial ("Tell me") triggered a speculative answer, then the full question was answered again. Speculation now needs a substantial, confident partial, and a final transcript that matches a finished speculative answer no longer triggers a duplicate.
- The fake model ignored an already-cancelled request.

### Competitor evidence

On a development Mac, the running processes of AIApply's Interview Buddy (version 0.2.2) identify **Electron 40.10.6**. That confirms a direct competitor uses the same desktop framework we chose.

## Go/no-go decision

**3 December 2026: you decided to continue to milestone 5** without the full gate measurements. Measured so far from Pakistan over a mobile hotspot: Gemini 3.5 Flash-Lite first token 3.5 s median (6.3 s at the 95th percentile), and per-utterance Gemini transcription adds about 5–6 s. Both miss the 1.8 s target; streaming speech-to-text (Soniox or Deepgram) and a faster model route are still untested. The gate measurements below remain open risks to close before beta.

## Gate criteria (still open)

You asked me to stop and report if the targets are missed. They cannot be measured yet, so this milestone is paused at the gate:

| Gate criterion (plan, milestone 4) | Status | Needs |
| --- | --- | --- |
| First words within 1.8 s median from Pakistan | Not measurable with fakes | Provider keys, run from Pakistan |
| Speech error rate at or below 12% on our accents | Not measurable | Accent recordings and speech keys |
| Capture works with Zoom, Meet and Teams on Windows and macOS | Not testable here | Test laptops; packaged app for macOS |
| Question detection at least 90%, at most 10% false triggers | Rules alone fail on fresh phrasings | A model key for the classifier stage |
| Screen-share hiding works on Windows | Not testable on this Mac | Windows laptop |

## What I need from you to finish milestone 4

1. **API keys** in `poc/.env` (copy `.env.example`): Soniox, Deepgram, and at least one model provider (OpenAI, Google, Groq or Anthropic via an OpenAI-compatible endpoint). Do not paste keys into chat.
2. **Accent recordings** from the milestone 1 plan, saved as WAV files with transcripts.
3. **A Windows 10 or 11 laptop and a Mac on macOS 15 or 26** to run the capture and screen-share matrix.

With those, I run `bench:llm`, `bench:pipeline` (real providers), `bench:detect` with the classifier, and `bench:wer`, then give you the go/no-go result.
