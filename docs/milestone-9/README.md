# Milestone 9: real-time interview assistance

Status: built and tested end to end with test doubles (4 Dec 2026). The latency targets depend on real speech and model providers, which still need paid keys (see the end of this document).

## What works now

1. The candidate starts a session in the overlay. The desktop app streams both audio channels to the API.
2. The interviewer's speech is transcribed, and questions are detected by rules, with the classifier model for unclear cases.
3. **An answer starts automatically.**
   - For a clear question with a question mark, it can start while the interviewer is still talking (a speculative answer).
   - If the final wording differs, the early answer is replaced. If the interviewer was not asking after all, it is canceled.
4. The answer streams into the overlay. Shortcuts: **Answer now** (⌘↩ / Ctrl+Enter) answers the latest interviewer line; **Shorter** (⌘⇧S) regenerates the last answer at half the length.
5. Answers are stored encrypted and linked to the question.
6. **Limits:** one answer runs at a time, and at most 90 answers per hour per session.
7. **Reconnect:** if the network drops, the app reconnects with a new ticket and missed events are replayed (milestone 7). The server waits up to 2 minutes before ending the session.

## What was built

| Part | Where |
| --- | --- |
| Answers in the live session: automatic, speculative, manual, cancel, restyle, limits, latency measurement | `apps/api/src/realtime/live-session.ts` |
| Session context loaded once per live session; answer storage with cost | `apps/api/src/realtime/realtime.gateway.ts` |
| Tickets in Redis when `REDIS_URL` is set (atomic `GETDEL`), so any API instance can accept the connection | `apps/api/src/realtime/tickets.ts` |
| Overlay: answer rendering, Answer now and Shorter buttons and shortcuts, "First words" time | `apps/desktop/src/renderer/overlay.*`, `src/main/session.ts` |
| Server-overhead benchmark, 200 questions | `apps/api/test/soak.latency.test.ts` |

Protocol additions are recorded in [websocket-protocol.md](../milestone-2/websocket-protocol.md):
- `answer.canceled`
- new fields on `answer.start` and `answer.done`
- `classifiedBy`
- the `NOTHING_TO_ANSWER` and `NOT_FOUND` errors

## Results

| Check | Result | Target (plan section 15) |
| --- | --- | --- |
| API tests | 75 of 75 pass, plus the Redis ticket test when `TEST_REDIS_URL` is set (4 of 4 against Redis 7) | |
| Desktop tests | 15 of 15 pass, including a streamed answer and a restyle through the real API | |
| Server time from the final transcript to the first answer words, 200 questions, instant fake model | p50 3 ms, p95 10 ms, max 36 ms | Gateway adds under 100 ms at p95 (milestone 15) |
| Session survives a network drop | Reconnect, replay without duplicates, numbering kept (desktop test drops the socket mid-session) | Survives a 30-second drop |
| First words within 1.5 s median and 3.0 s at p95 over 200 questions | Not measurable without paid providers. The free-tier Gemini first token alone was 2.7 s median and 6.0 s p95 from Pakistan (milestone 8) | 1.5 s / 3.0 s |

The overhead is small, so first-word latency is the speech provider's endpointing time plus the model's time to first token. Speculative answers start before the interviewer finishes; they help most when the question ends with a clear question mark in the transcript.

## Choices made

- **Speculation needs rule confidence of 0.9 or more and at least four words.** In practice that means a transcribed question mark, which avoids wasted model calls on half-sentences. The final text keeps an early answer only when 60% or more of its words overlap.
- **A new answer cancels the running one.** It is stored as `CANCELED` with the text so far.
- **Answers do not use the strong tier yet.** Plan rules arrive with payments (milestone 11).
- **One session per instance.** Live session state (replay buffer, speech streams) stays in the memory of the instance holding the socket. Tickets are in Redis, so a reconnect can be routed to any instance, but the replay buffer is only on the original one. Until a session handover exists, the load balancer must route `/v1/realtime` for a session to the same instance, or run the gateway on one instance (enough for the beta). Recorded for milestone 15.
- **Redis runs on port 6380 in docker-compose**, because 6379 was taken on the development machine.
- **The BullMQ worker for documents is moved to milestone 15** (performance). In-process processing with a concurrency of 2 is enough until then.

## Open acceptance checks (blocked)

| Criterion | Blocked on |
| --- | --- |
| First words within 1.5 s median and 3.0 s p95 over 200 questions | Soniox or Deepgram keys and a paid model account; measured from Pakistan against the EU server |
| 30-second network drop on real hardware and networks | Test laptops and a real network cut (the protocol path is verified by tests) |
