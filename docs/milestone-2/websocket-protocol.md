# Real-time protocol (WebSocket), version 1

**Endpoint:** `wss://api.<domain>/v1/realtime?ticket=<ticket>`. The ticket comes from `POST /sessions` or `POST /sessions/{id}/ticket`, is single use and expires after 60 seconds. One connection per session; a second connection for the same account closes the first with `session.ended` reason `REPLACED`.

## Message format

**Text frames:** JSON with a common envelope.

```json
{ "v": 1, "type": "answer.delta", "id": "evt_01J...", "sessionId": "uuid", "seq": 412, "ts": 1764761234567, "data": { } }
```

- `seq` increases per direction. The server keeps the last 5 minutes of its events for replay.
- Delivery is at least once. Clients ignore any `seq` they have already handled.
- Unknown `type` values are ignored, so new events can be added without breaking older apps.

**Binary frames:** audio only, client to server.

| Bytes | Field | Notes |
| --- | --- | --- |
| 0 | Version | `0x01` |
| 1 | Channel | `0x01` system audio (interviewer), `0x02` microphone (candidate) |
| 2–5 | Frame sequence | uint32, big-endian, per channel |
| 6–13 | Capture time | uint64 milliseconds since session start |
| 14– | Audio | PCM signed 16-bit little-endian, 16 kHz mono, 20–100 ms per frame |

## Client to server

| Type | Data | When |
| --- | --- | --- |
| `session.start` | `clientVersion`, `platform`, `sttMode` (`CLOUD` in MVP), `lastServerSeq` (on reconnect) | First message after connecting |
| `audio.vad` | `channel`, `state` (`speech` or `silence`), `atMs` | Local voice activity changes; lets the server pause idle streams |
| `answer.request` | `text` (optional), `afterSeq` | Manual "ask now" hotkey |
| `answer.cancel` | `answerId` | Stop hotkey |
| `answer.style` | `answerId`, `style` (`shorter`, `longer`, `star`) | Regenerate with a different style |
| `session.pause` / `session.resume` | none | Pausing stops metering and audio relay |
| `session.end` | none | User ends the session |
| `privacy.status` | `protected` (bool), `method` (`WDA_EXCLUDEFROMCAPTURE`, `NSWINDOW_SHARING_NONE`, `NONE`), `selfTest` (`passed`, `failed`, `not_run`) | Desktop reports screen-share protection state, for support and analytics only |
| `utterance.final` | `seq`, `speaker`, `text`, `startedMs`, `endedMs` | **Phase 2 only**, from on-device speech |
| `ping` | none | Every 15 seconds |

## Server to client

| Type | Data | Notes |
| --- | --- | --- |
| `session.ready` | `remainingSeconds`, `limits` (`answersPerHour`, `maxConcurrentAnswers`), `config` | After `session.start` |
| `transcript.partial` | `speaker`, `text`, `startedMs` | Replaced by the next partial or final for the same speaker |
| `transcript.final` | `utteranceSeq`, `speaker`, `text`, `startedMs`, `endedMs` | |
| `question.detected` | `utteranceSeq`, `text`, `type` (`behavioral`, `technical`, `system_design`, `coding`, `follow_up`, `other`), `confidence`, `speculative` (bool) | `speculative: true` if raised from partial text; may be followed by `question.retracted` |
| `question.retracted` | `utteranceSeq` | Speaker continued; any speculative answer is cancelled |
| `answer.start` | `answerId`, `utteranceSeq` (null for a typed question), `tier`, `model`, `question`, `speculative`, `style` | First token is imminent. A speculative answer starts from partial text and is kept if the final wording overlaps by 60% or more, otherwise replaced |
| `answer.delta` | `answerId`, `text` | Append in order |
| `answer.done` | `answerId`, `ttftMs`, `fromQuestionEndMs`, `speculative`, `usage` | `fromQuestionEndMs`: server time from the end of the question to the first words (negative waits are 0) |
| `answer.canceled` | `answerId`, `reason` (`user`, `replaced`, `retracted`, `ended`) | Added in milestone 9 |
| `answer.error` | `answerId`, `code`, `retryable` | After fallback has failed |
| `stt.status` | `channel`, `provider`, `state` (`ok`, `failover`, `down`), `reason`, `switchMs` | Shown as a small status message. `down` means every provider failed; the server keeps retrying |
| `question.uncertain` | `utteranceSeq`, `text` | Added in milestone 7: the rules found no question but could not rule one out; the classifier model decides (milestone 8), and a yes arrives as `question.detected` with `classifiedBy: "model"` |
| `session.paused` / `session.resumed` | none | Added in milestone 7: confirms `session.pause` and `session.resume` |
| `usage.update` | `remainingSeconds` | Every 60 seconds |
| `usage.warning` | `remainingSeconds` | At 10 and 2 minutes |
| `usage.grace` | `graceSeconds` | Hours ran out; the session may continue for up to 10 grace minutes |
| `session.ended` | `reason` (`USER`, `QUOTA`, `REPLACED`, `IDLE`, `ERROR`, `SUSPENDED`) | The server then closes the socket |
| `error` | `code`, `message`, `retryable` | Protocol errors |
| `pong` | none | |

## Rules

- **Answer limits:** at most one running answer per session (a new one cancels the old with `answer.canceled` reason `replaced`) and 90 answers per rolling hour. Extra requests receive `error` with code `RATE_LIMITED`.
- **Answers (milestone 9):** answers start automatically when a question is detected. `answer.request` without `text` answers the interviewer's current partial line or latest final line; `NOTHING_TO_ANSWER` if nothing was heard. `answer.style` on an unknown answer returns `NOT_FOUND`.
- **Metering:** the server counts session time from `session.ready` to `session.end` or disconnect, excluding pauses, in 15-second steps. Disconnects longer than 2 minutes end the session.
- **Reconnect:** the client gets a new ticket, sends `session.start` with `lastServerSeq`, and the server replays newer events. Audio during the gap is not replayed.
- **Backpressure:** if the client's socket buffer passes 1 MB, the server drops `transcript.partial` events first, then batches `answer.delta`.
- **Close codes:** 4001 invalid ticket, 4003 suspended, 4009 replaced, 4029 rate limited, 4400 protocol error (no `session.start` within 10 seconds), 4402 no hours left.
- **Audio rate (milestone 7):** on each connection, audio on a channel may run at most 5 seconds ahead of wall-clock time (a catch-up allowance); beyond that the server sends `RATE_LIMITED` and closes with 4029. Frame sequence numbers and the capture clock may restart on a new connection.
- **Silence (milestone 7):** the desktop app does not send long silences. It sends speech plus 320 ms before it and 1.2 seconds after it, and reports changes with `audio.vad`. The capture clock keeps running, so timestamps stay aligned.
- **Versioning:** `v` in every envelope; breaking changes raise it and the server supports the previous version for 90 days.
