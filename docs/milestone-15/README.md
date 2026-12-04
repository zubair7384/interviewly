# Milestone 15: performance optimisation

Status: the server-side target is met (4 Dec 2026). The gateway adds about 2 ms at p95 with 500 concurrent live sessions on one API process. First-word latency with real providers and CPU on the reference laptop still need keys and hardware (see the end of this document).

## Load test

`apps/api/load/realtime-load.ts` (`npm run load -w @interviewly/api -- --sessions 500 --seconds 60 --api <url>`). Each simulated desktop app:
- creates a session and opens the real-time socket;
- streams interviewer audio in real time: 40 ms frames, 1.5 s of speech then 1 s of silence, so a new question every 2.5 s;
- receives automatic answers;
- starts at a random offset, so clients are not in lockstep.

While it runs, the script probes `/health` twice a second to see whether the API stays responsive.

**Setup:**
- API: one process on the development Mac (Apple silicon), with the fake speech provider and fake model. The fake model sends its first token after 30 ms.
- Database: local PostgreSQL in Docker.
- Load generator: one Node process on the same machine.

| Concurrent sessions | Audio frames per second | Answers | Question end to first words, p50 / p95 / max | `/health` p95 | Errors, dropped sessions | API CPU peak (mean) | API memory |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 50 | 1,378 | 496 | 31 / 37 / 60 ms | 3 ms | 0, 0 | – | – |
| 200 | 5,230 | 2,479 | 31 / 34 / 75 ms | 2 ms | 0, 0 | 88% | 245 MB |
| 400 | 9,935 | 4,622 | 31 / 33 / 87 ms | 3 ms | 0, 0 | 117% | 475 MB |
| 500, before the decode fix | 12,236 | 8,622 | 31 / 34 / 75 ms | 4 ms | 0, 0 | 211% | 510 MB |
| **500, after the decode fix** | **12,235** | **8,617** | **30 / 32 / 76 ms** | **2 ms** | **0, 0** | **95% (63%)** | **270–365 MB** |

The fake model takes 30 ms to its first token, so the server's own share at p95 is about 2 ms with 500 sessions. Plan section 15's target is under 100 ms at p95 under load.

## Optimisations

- **Audio frame encode and decode** copy the samples in one block instead of one at a time through a `DataView` (the wire format is little-endian, like the CPUs we run on; big-endian machines keep the old path). 200,000 frames now decode in about 80 ms. At 500 sessions this halved API CPU (211% to 95% peak) and cut memory by about a third.
- **Billing sweeper on one instance:** a Redis lock (`interviewly:lock:billing-sweep`) runs it on one API instance at a time. The lock is released only by its holder and expires if the holder dies. Without Redis it runs locally, as before.

## Scaling decisions, with the numbers

- **One real-time gateway instance for the beta and launch.** One process handled 500 concurrent sessions with headroom. The plan expects far fewer at launch.
  - Live session state (replay buffer, speech streams) stays in that process's memory; tickets are already in Redis.
  - Moving live state to Redis for hand-over between instances waits until one instance is no longer enough. The trigger is sustained CPU above 70% or more than 400 concurrent sessions.
  - Until then, a second API instance can serve the REST API, with `/v1/realtime` routed to the gateway instance.
- **The document pipeline stays in-process,** with a concurrency of 2, rather than moving to BullMQ now. It handles a few documents per user. It moves to a worker when the API needs several instances for REST traffic.
- **The fake speech provider costs more CPU than the real ones.** It analyses every frame; real providers only forward bytes. With real providers, the API holds two outbound sockets per session (one per channel), so 500 sessions means about 1,000 provider connections. The provider concurrency limits (Soniox asked for 50 at first) bound this long before CPU does.

## Results against targets

| Target (plan sections 5, 11 and 15) | Result |
| --- | --- |
| Gateway adds under 100 ms at p95 under load (500 concurrent sessions) | About 2 ms at p95 at 500 sessions; 32 ms total including the 30 ms fake model |
| No errors or drops under load | 0 errors and 0 dropped sessions at every level |
| 60-minute session without drift (milestone 7 soak) | Still passes; also in `npm run qa` |
| Desktop CPU under 12% on the reference laptop | 1.7% on the development Mac (milestone 7); the reference laptop is still needed |

## Open checks (blocked)

| Target | Blocked on |
| --- | --- |
| First words in 1.5 s median and 3.0 s at p95 with real providers | Speech and model keys; measured from Pakistan against the EU server |
| Load test on production-like hardware (EU host, managed PostgreSQL, separate load machine) | Paid hosting (milestone 18) |
| Desktop CPU and memory on the low-end and reference laptops | Test laptops |
