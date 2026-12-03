# Milestone 7: audio capture and transcription

Status: built and tested with test doubles (4 Dec 2026). The checks that need Soniox and Deepgram keys, test laptops and live meeting apps are still open (see the end of this document).

## What was built

```
Desktop app                                             API server
-----------                                             ----------
capture window (hidden)                                 POST /v1/sessions  ->  session + 60 s ticket
  microphone, echo-cancelled        -> channel 2        WebSocket /v1/realtime?ticket=...
  system audio, loopback            -> channel 1          LiveSession (one per interview)
  16 kHz AudioWorklet, 40 ms frames                         FailoverSpeechStream per channel
  voice detection: speech + 320 ms lead-in                    Soniox -> Deepgram (order is configurable)
                   + 1.2 s tail                                5 s replay buffer, stall watchdog
        | IPC                                               question detector (rules, server side)
main process                                                utterances stored encrypted
  RealtimeClient: tickets, reconnect, replay   <-------->   metering in 15 s steps
```

| Part | Where |
| --- | --- |
| Protocol types, audio frame codec, message schemas | `packages/contracts/src/realtime.ts` |
| Speech providers: Soniox, Deepgram, offline fake | `apps/api/src/speech/` |
| Failover between providers | `apps/api/src/speech/failover.ts` |
| Sessions REST: create, ticket, end, list, get, transcript | `apps/api/src/sessions/sessions.controller.ts` |
| WebSocket gateway, single-use tickets, live session state | `apps/api/src/realtime/` |
| Question detector, ported from the proof of concept | `apps/api/src/realtime/question-detector.ts` |
| Capture window, worklet, voice detection | `apps/desktop/src/renderer/capture.ts`, `pcm-worklet.js`, `audio-core.ts` |
| Real-time client: reconnect and replay | `apps/desktop/src/main/realtime-client.ts` |
| Overlay: set-up with the recording reminder, live transcript, question, levels, pause, end | `apps/desktop/src/renderer/overlay.*`, `src/main/session.ts` |

## How failover works

- **Triggers:** the current provider reports an error, closes unexpectedly, or stalls. A stall means at least 0.8 s of speech audio has been sent and no transcript has arrived for 1.5 s (`SPEECH_STALL_MS`).
- **No lost words:** the last 5 seconds of audio are replayed into the next provider. Audio already covered by a final transcript is skipped, so lines are not repeated.
- **Timestamps:** provider timestamps are mapped back to the desktop's capture clock, so they stay correct across switches and skipped silences.
- **All providers down:** the server reports `down` to the app and retries every 3 seconds, buffering audio meanwhile.

## Results

| Check | Result | Target (plan section 15) |
| --- | --- | --- |
| API tests (`npm test -w @interviewly/api`) | 47 of 47 pass | |
| Desktop tests (`npm test -w @interviewly/desktop`) | 14 of 14 pass | |
| Failover after a provider error | Immediate; the fallback produces the full sentence from the replay buffer | Within 2 s |
| Failover after a silent stall | Under 2 s (1.5 s watchdog plus reconnect), measured in `unit.speech-failover.test.ts` | Within 2 s |
| 60-minute soak, both channels (`npm run test:soak -w @interviewly/api`) | 1,406 of 1,406 utterances returned once each; utterance numbers with no gaps; timestamp at minute 60 exact to the frame; heap flat (−5 to +1 MB) | No drift or crash in 60 minutes |
| Question detection, evaluation set (240 rows) | 100% recall, 0% false triggers, also with question marks removed | 90% |
| Question detection, holdout written after the rules (40 rows) | 80% recall, 13.3% false triggers; 96% recall if uncertain cases go to the classifier (52% and 92% without question marks) | 90% |
| Capture CPU, development Mac (Apple silicon, 10 cores), fake microphone | 1.7% across all app processes, 0.6% for the capture window | Under 12% on the reference laptop |
| Provider adapters | Soniox and Deepgram pass against local servers implementing each vendor's documented protocol (auth header, configuration, transcript assembly, errors) | |

The holdout result is the honest number: rules alone miss the 90% target. The server marks such utterances `question.uncertain`, and the classifier model in milestone 8 decides them. With that second stage the holdout reaches 96%, but this is only an upper bound until the classifier is measured.

## Security and abuse controls added

- **Tickets:** single use, valid for 60 seconds, stored as hashes, and tied to the session's owner.
- **One live session per account:** a new one replaces the old, with close code 4009.
- **Audio rate limit:** audio may not run more than 5 seconds ahead of wall-clock time on a connection, so a modified client cannot push hours of audio for transcription. Messages are capped at 64 KB, frames at 100 ms.
- **Server-side detection:** question detection runs on the server (decision record 6), so a modified client cannot trigger model calls.
- **Encryption:** transcripts are stored with AES-256-GCM field encryption.
- **Recording consent:** a reminder must be accepted for every session and is recorded with its policy version.
- **Dependency fix:** `ws` was upgraded to 8.23.0 for GHSA-37g9-w4hg-h9qr (memory exhaustion through automatic pong replies). `npm audit --omit=dev` now reports no vulnerabilities for the API.

## Changes to the protocol

These are recorded in [websocket-protocol.md](../milestone-2/websocket-protocol.md):
- `question.uncertain`, and `session.paused` / `session.resumed` confirmations.
- `stt.status` reports `channel`, `down` and `switchMs`.
- Close code 4400.
- The audio-rate rule.
- Silence handling: frame numbers and the capture clock may restart on reconnect.

## Choices made

- **Capture runs in a hidden renderer window, not a utility process (decision record 4).** Chromium's media capture is available only in renderers. Frames go to the main process over IPC, so the renderer never holds tokens.
- **40 ms frames.** This halves the number of messages compared with 20 ms and adds at most 20 ms of delay.
- **Voice detection with a minimum-statistics noise floor over 5 seconds.** A steady fan stops counting as speech after 5 seconds, while long answers are not cut off, because speech has gaps between words.
- **Tickets and live state are in memory for one API instance.** Milestone 9 moves them to Redis so that any instance can accept the connection.
- **No suggested answers yet.** `answer.request` returns `NOT_AVAILABLE` until milestones 8 and 9.

## Configuration

`apps/api/.env.example` now lists:
- `SPEECH_PROVIDERS` (failover order), `SONIOX_API_KEY`, `SONIOX_MODEL`, `DEEPGRAM_API_KEY`, `DEEPGRAM_MODEL`
- `SPEECH_STALL_MS`, `REALTIME_AUDIO_AHEAD_MS`, `PUBLIC_WS_URL`

For local work without keys, use `SPEECH_PROVIDERS=fake`. The fake provider refuses to start in production.

## Open acceptance checks (blocked)

| Criterion | Blocked on |
| --- | --- |
| Real Soniox and Deepgram behaviour, including failover between them and accuracy on the accent set | API keys with enough concurrency; the accent recordings from milestone 1 |
| 60-minute session without drift or crash on the test matrix | Test laptops (low and mid-range Windows, one Mac) and meeting accounts. The server side is verified by the soak test |
| CPU under 12% on the reference laptop | The reference laptop. The development Mac measured 1.7% |
| macOS permission and device edge cases (Bluetooth headsets, device changes, Screen Recording permission) | Manual runs on test machines |
| 90% question detection on the holdout | Milestone 8 classifier and a larger, independently written test set |
