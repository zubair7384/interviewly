# Milestone 13: mock interviews and reports

Status: built and tested (4 Dec 2026). The acceptance check (ten testers rate the feedback at least 4 out of 5) needs real testers and a real model (see the end of this document).

## How a mock interview works

1. **Start** on the Mock interviews page. Choose a focus (mixed, behavioural, technical, system design), the number of questions (3 to 8), and optionally a resume, a job description and a role.
2. **Questions** are written by the model from the job and resume summaries. If no model answers, questions come from a built-in bank, so practice always works.
3. **The interview room** shows one question at a time. The candidate presses "Start answering" and answers out loud.
   - The browser records the microphone at 16 kHz and streams it to the API's real-time socket as the candidate channel. This is the same pipeline, speech providers and failover as live sessions.
   - Each question is written into the transcript as the interviewer's line, so questions and answers line up.
   - The question can be read aloud on request (browser speech). This is not automatic, so the speakers are not recorded as part of the answer.
4. **The report** is built when the candidate finishes.
   - **Per answer:** relevance, structure (STAR for behavioural questions), specific examples and clarity, each scored 1 to 5. Then what worked, what to improve, and a stronger answer built only from the candidate's own facts.
   - **Overall:** a score out of 100. Unanswered questions score 0 and say so.
   - **Storage:** reports are encrypted at rest.
5. **Allowance:** mock interviews count against the plan's mock limit, not live hours.
   - Basic 10, Pro 40, Premium 100 per period
   - 2 per pack hour, valid 12 months
   - 1 on the free trial

## What was built

| Part | Where |
| --- | --- |
| Mock service: allowance, question generation with fallback bank, rubric scoring, report | `apps/api/src/mock/mock.service.ts` |
| Endpoints: `GET /v1/mock-sessions/allowance`, `POST /v1/mock-sessions`, `GET /v1/mock-sessions/:id`, `POST /:id/ticket`, `POST /:id/finish`, `GET /:id/report` | `apps/api/src/mock/mock.controller.ts` |
| Real-time protocol: client message `mock.question` (question index); mock sessions skip hour metering, suggested answers and the classifier | `packages/contracts/src/realtime.ts`, `apps/api/src/realtime/` |
| Web: Mock interviews page, interview room (microphone, live "what we heard", next, finish), report page; mock sessions in History link to their report | `apps/web/app/app/mock/` |

## Results

| Check | Result |
| --- | --- |
| API tests | 118 of 118 pass. Mock tests cover: a full interview over the socket with spoken answers on the microphone channel; report with two scored answers and one unanswered at 0; no live hours used; no suggested answers; encrypted report; allowance (trial 1, pack adds 6); other users get 404; fallback question bank when the model is down |
| Browser tests (`npm run test:e2e -w @interviewly/web`) | 13 of 13 pass in 29 s, adding the mock interview pages (start, room, finish early, report with unanswered questions, listed in History) |
| Desktop tests | 15 of 15 pass |

## Problems found and fixed

- **Stale compiled files in `packages/contracts/src`.** These had been committed since milestone 8. Jest resolves `.js` before `.ts`, so tests could load an old copy of the shared schemas. They are removed and now ignored, and every suite was rerun against the real sources.
- **AudioContext created after `await getUserMedia`.** Outside the click's user gesture, Chrome can keep it suspended and no audio flows. It is now created inside the click and resumed explicitly. Real users would have hit this.
- **Questions read aloud automatically.** This hung headless Chrome, and in real use the microphone could transcribe the computer's own voice. Reading aloud is now a button.

## Browser test hangs: cause and fix

During this milestone, full browser runs slowed from 30 seconds to 15 minutes and then stopped, at a different test each time.
- **Not the cause:** the browser, the servers and the tests themselves. Each passed alone, servers answered in milliseconds, and pages loaded in 70 ms.
- **The cause:** Playwright piped the test servers' output, and on this machine a full pipe froze the servers mid-run. The same 13 tests passed in 25 seconds against servers started separately.
- **Fix:** the config no longer pipes server output (`PW_SERVER_LOGS=1` turns it back on for debugging). The suite passes in 29 s with Playwright starting the servers.

Other notes:
- **Microphone test is opt-in.** The browser test with a fake microphone (`e2e/mock-media.spec.ts`, which plays generated tone bursts as the fake capture device) runs with `E2E_MEDIA=1`. It passes in 9 s: the audio is streamed from the browser, transcribed, and the answers scored in the report.
- **Killed runs leave processes behind.** A run killed at its `npx` wrapper can leave Chrome and the test servers running. Stop stray `playwright`, `next start -p 3101` and `api/dist/main.js` processes before rerunning.
- **Other configuration switches:**
  - `PW_EXECUTABLE_PATH` runs the tests with another Chromium build.
  - `PW_REUSE=1` runs against servers that are already running.
  - `BILLING_SCHEDULER=0` keeps the hourly billing sweeper off during browser tests.

## Open acceptance checks (blocked)

| Criterion | Blocked on |
| --- | --- |
| Ten testers rate the feedback at least 4 out of 5 for usefulness | Real testers (beta, milestone 17) and a paid model account; the scoring prompt then gets tuned on their ratings |
| Feedback quality on accented speech | Real speech provider keys and the accent recordings from milestone 1 |
| Microphone path in the browser on real machines | Test laptops (the fake-device test can run in CI on Linux with `E2E_MEDIA=1`) |
