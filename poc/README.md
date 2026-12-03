# Milestone 4 proof of concept

Throwaway code to prove the riskiest parts before the real build (milestone 5 onwards):
capture both audio channels, relay them to speech-to-text, detect questions, stream an answer, and hide
the window from screen sharing. Production code will be rewritten in the monorepo with proper builds.

Requires Node 23.6 or later (runs TypeScript directly) and, for the desktop app, Electron 45 (installed by `npm install`).

## Run

```bash
cd poc
npm install
cp .env.example .env        # optional; everything defaults to fake providers
npm test                    # 18 tests: protocol, detector, providers, relay
npm run relay               # terminal 1: relay on ws://127.0.0.1:8787/v1/realtime
npm run desktop             # terminal 2: overlay app; click "Start session"
npm run desktop:smoke       # headless check: window, preload, protection flag
```

Benchmarks:

| Command | Measures |
| --- | --- |
| `npm run bench:detect` | Question detection on the 240-line evaluation set and a fresh holdout set |
| `npm run bench:pipeline` | End of speech to first answer token through the relay (fake or real providers) |
| `npm run bench:llm` | Model first-token time and sample answers for each `LLM_BENCH` candidate |
| `npm run bench:wer -- <dir>` | Word error rate for speech-to-text output against human transcripts |

## Layout

| Path | What |
| --- | --- |
| `shared/protocol.mjs` | Binary audio frames and event envelope (spec: `docs/milestone-2/websocket-protocol.md`) |
| `shared/question-detector.mjs` | Rule-based detector; flags unclear utterances for the classifier model |
| `relay/` | WebSocket relay: speech providers (fake, Soniox, Deepgram), model providers (fake, OpenAI-compatible), sessions |
| `desktop/` | Electron app: overlay, loopback and microphone capture, screen-share protection and self-test |
| `bench/` | Benchmarks above |
| `fixtures/` | Fictional profile; detector holdout phrasings |

## Known limits

- Soniox, Deepgram and OpenAI-compatible adapters follow the vendors' published protocols but have not run against the live services (no keys yet).
- On macOS 14.2+, system audio needs the `NSAudioCaptureUsageDescription` key in the app's Info.plist. When run unpackaged from a terminal, the terminal app's Info.plist applies, so the interviewer channel may be silent. Packaging with that key is part of milestone 6.
- No authentication: the relay binds to localhost only. Single-use session tickets come in milestone 5.
- The screen-share self-test checks Electron's own capture path. Meeting apps must still be tested by hand (see `docs/milestone-1/screen-share-hiding-test-plan.md`).
