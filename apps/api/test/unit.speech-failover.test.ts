// Speech failover (milestone 7 target: switch provider within 2 seconds of a failure, without losing words).
import { FakeSpeechProvider } from '../src/speech/fake';
import { FailoverSpeechStream, type SpeechStatus } from '../src/speech/failover';
import { frames, silence, sleep, tone, utterance } from './helpers/audio';

type Ev = { kind: string; text: string; startMs: number; endMs: number; provider: string };

function harness(providers: FakeSpeechProvider[], stallMs = 1500) {
  const events: Ev[] = [], statuses: SpeechStatus[] = [];
  const s = new FailoverSpeechStream(providers, { ref: 't', language: 'en', channel: 1, stallMs, retryDownMs: 200, onEvent: (e) => events.push(e), onStatus: (st) => statuses.push(st) });
  let clock = 0;
  /** Sends frames in real time (40 ms apart) so wall-clock watchdogs behave as in production. */
  const play = async (fs: Int16Array[], realTime = true) => {
    for (const f of fs) { s.send(f, clock); clock += 40; if (realTime) await sleep(40); }
  };
  return { s, events, statuses, play, finals: () => events.filter((e) => e.kind === 'final') };
}

afterEach(() => jest.useRealTimers());

test('uses the first provider and maps times to the capture clock', async () => {
  const p = new FakeSpeechProvider('primary', ['Tell me about yourself.']);
  const h = harness([p]);
  await h.s.start();
  await h.play(frames(silence(400)), false);
  await h.play(utterance(1000, 700), false);
  await sleep(150);
  await h.s.end();
  expect(h.statuses[0]).toEqual({ provider: 'primary', state: 'ok' });
  const f = h.finals();
  expect(f).toHaveLength(1);
  expect(f[0]).toMatchObject({ text: 'Tell me about yourself.', provider: 'primary' });
  expect(f[0].startMs).toBeGreaterThanOrEqual(380);
  expect(f[0].startMs).toBeLessThanOrEqual(440);
});

test('switches to the fallback immediately when the provider reports an error, and replays buffered audio', async () => {
  const primary = new FakeSpeechProvider('primary', ['Lost line.'], { errorAfterFrames: 20 });
  const fallback = new FakeSpeechProvider('fallback', ['Why did you choose Postgres?']);
  const h = harness([primary, fallback]);
  await h.s.start();
  const t0 = Date.now();
  await h.play(utterance(1500, 800), false);
  await sleep(150);
  await h.s.end();
  const fo = h.statuses.find((x) => x.state === 'failover')!;
  expect(fo.provider).toBe('fallback');
  expect(fo.switchMs!).toBeLessThan(2000);
  expect(Date.now() - t0).toBeLessThan(2000);
  // The fallback heard the start of the utterance from the replay buffer: one complete final, not a fragment.
  expect(h.finals().map((f) => [f.provider, f.text])).toEqual([['fallback', 'Why did you choose Postgres?']]);
  expect(fallback.opened[0].receivedMs).toBeGreaterThanOrEqual(2200);
});

test('switches within 2 seconds when the provider silently stops responding', async () => {
  const primary = new FakeSpeechProvider('primary', ['never'], { stallAfterFrames: 1 });
  const fallback = new FakeSpeechProvider('fallback', ['How would you scale it?']);
  const h = harness([primary, fallback], 1500);
  await h.s.start();
  const t0 = Date.now();
  let switchedAt = 0;
  const speech = utterance(2600, 800);
  for (const f of speech) {
    await h.play([f]);
    if (!switchedAt && h.statuses.some((x) => x.state === 'failover')) switchedAt = Date.now() - t0;
  }
  await sleep(150);
  await h.s.end();
  expect(switchedAt).toBeGreaterThan(0);
  expect(switchedAt).toBeLessThan(2000);
  expect(h.finals().at(-1)).toMatchObject({ provider: 'fallback', text: 'How would you scale it?' });
}, 10_000);

test('does not treat silence as a stall', async () => {
  const primary = new FakeSpeechProvider('primary', ['x'], { stallAfterFrames: 1 });
  const fallback = new FakeSpeechProvider('fallback');
  const h = harness([primary, fallback], 300);
  await h.s.start();
  await h.play(frames(silence(1200)));
  await h.s.end();
  expect(h.statuses.filter((x) => x.state !== 'ok')).toEqual([]);
});

test('skips a provider that cannot connect at start', async () => {
  const h = harness([new FakeSpeechProvider('primary', [], { openFails: true }), new FakeSpeechProvider('fallback', ['Hello there, how was the drive in?'])]);
  await h.s.start();
  expect(h.s.provider).toBe('fallback');
  await h.s.end();
});

test('reports "down" when every provider fails, keeps buffering, and recovers', async () => {
  const flaky = new FakeSpeechProvider('primary', ['What is your notice period?'], { openFails: true });
  const h = harness([flaky]);
  await h.s.start();
  expect(h.statuses.at(-1)?.state).toBe('down');
  (flaky as any).faults.openFails = false;
  await h.play(frames(tone(1200)), false);
  await sleep(350); // retry after 200 ms
  await h.play(frames(silence(800)), false);
  await sleep(150);
  await h.s.end();
  expect(h.statuses.some((x) => x.provider === 'primary' && x.state === 'failover')).toBe(true);
  expect(h.finals().map((f) => f.text)).toEqual(['What is your notice period?']);
});

test('end() closes the provider stream and ignores later audio', async () => {
  const p = new FakeSpeechProvider('primary');
  const h = harness([p]);
  await h.s.start();
  await h.s.end();
  h.s.send(tone(40), 0);
  expect(p.opened[0].ended).toBe(true);
  expect(p.opened[0].frames).toBe(0);
});

test('audio sent while the first provider is still connecting is delivered, not lost', async () => {
  const p = new FakeSpeechProvider('slow', ['What are your salary expectations?'], { openDelayMs: 300 });
  const h = harness([p]);
  const started = h.s.start();
  await h.play(utterance(1200, 800), false); // all audio arrives before the provider is connected
  await started;
  await sleep(150);
  await h.s.end();
  expect(h.finals().map((f) => f.text)).toEqual(['What are your salary expectations?']);
});

test('failover does not repeat utterances the old provider already finalised', async () => {
  const primary = new FakeSpeechProvider('primary', ['First question here?', 'never'], { errorAfterFrames: 70 });
  const fallback = new FakeSpeechProvider('fallback', ['Second question here?']);
  const h = harness([primary, fallback]);
  await h.s.start();
  await h.play(utterance(1200, 800), false); // 50 frames: finalised by primary
  await sleep(150);
  await h.play(utterance(1200, 800), false); // primary fails at frame 70, mid-utterance
  await sleep(150);
  await h.s.end();
  expect(h.finals().map((f) => [f.provider, f.text])).toEqual([['primary', 'First question here?'], ['fallback', 'Second question here?']]);
});
