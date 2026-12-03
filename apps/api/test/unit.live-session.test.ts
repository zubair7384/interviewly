// LiveSession with a stand-in socket: utterances the rules cannot decide go to the classifier model.
import { EventEmitter } from 'node:events';
import { LiveSession } from '../src/realtime/live-session';
import { sleep } from './helpers/audio';

class FakeSocket extends EventEmitter {
  readyState = 1; bufferedAmount = 0; sent: any[] = [];
  send(d: string) { this.sent.push(JSON.parse(d)); }
  close() { this.readyState = 3; }
  terminate() { this.readyState = 3; }
}

function session(classify: (t: string) => Promise<{ isQuestion: boolean; type: string }>) {
  let emit: ((e: any) => void) | null = null;
  const live = new LiveSession('00000000-0000-0000-0000-000000000001', 'u1', 0, {
    openSpeech: (_ch, onEvent) => { emit = onEvent; return { start: async () => undefined, send: () => undefined, end: async () => undefined } as any; },
    saveUtterance: async () => undefined, markActive: async () => undefined, setStatus: async () => undefined, finish: async () => undefined,
    classify, onClosed: () => undefined, log: () => undefined,
  });
  const ws = new FakeSocket();
  live.attach(ws as any);
  ws.emit('message', Buffer.from(JSON.stringify({ type: 'session.start', data: { clientVersion: 't', platform: 'MACOS', sttMode: 'CLOUD' } })), false);
  return { live, ws, transcript: async (text: string) => {
    // Opening the speech stream happens on the first audio frame; send one.
    const f = Buffer.alloc(14 + 640); f[0] = 1; f[1] = 1;
    ws.emit('message', f, true);
    await sleep(10);
    emit!({ kind: 'final', text, startMs: 0, endMs: 1000, provider: 'fake' });
    await sleep(20);
  } };
}

test('an uncertain utterance that the classifier confirms becomes a detected question', async () => {
  const calls: string[] = [];
  const { ws, transcript, live } = session(async (t) => { calls.push(t); return { isQuestion: true, type: 'technical' }; });
  await sleep(10);
  await transcript('The payments service and the way it scales during big sales is the main part of this role');
  const types = ws.sent.map((m) => m.type);
  expect(types).toContain('question.uncertain');
  const q = ws.sent.find((m) => m.type === 'question.detected');
  expect(q.data).toMatchObject({ classifiedBy: 'model', type: 'technical', speculative: false });
  expect(calls).toHaveLength(1);
  await live.end('USER');
});

test('clear questions and small talk never reach the classifier', async () => {
  const calls: string[] = [];
  const { transcript, live } = session(async (t) => { calls.push(t); return { isQuestion: true, type: 'other' }; });
  await sleep(10);
  await transcript('Why did you choose Postgres?');
  await transcript('Can you hear me okay?');
  expect(calls).toEqual([]);
  await live.end('USER');
});

describe('answers', () => {
  function withAnswers(answerImpl?: (o: any) => AsyncIterable<any>) {
    let emit: ((e: any) => void) | null = null;
    const saved: any[] = [];
    const answer = answerImpl ?? (async function* (o: any) {
      yield { type: 'start', provider: 'fake', model: 'fake', tier: 'FAST', costUsd: () => 0 };
      for (const w of `Answer to: ${o.question}`.split(' ')) { if (o.signal.aborted) return; await sleep(5); yield { type: 'text', text: `${w} ` }; }
      yield { type: 'usage', inputTokens: 10, cachedTokens: 0, outputTokens: 5 };
    });
    const live = new LiveSession('00000000-0000-0000-0000-000000000002', 'u2', 0, {
      openSpeech: (_ch, onEvent) => { emit = onEvent; return { start: async () => undefined, send: () => undefined, end: async () => undefined } as any; },
      saveUtterance: async () => undefined, markActive: async () => undefined, setStatus: async () => undefined, finish: async () => undefined,
      answer, saveAnswer: async (a) => { saved.push(a); }, onClosed: () => undefined, log: () => undefined,
    });
    const ws = new FakeSocket();
    live.attach(ws as any);
    ws.emit('message', Buffer.from(JSON.stringify({ type: 'session.start', data: { clientVersion: 't', platform: 'MACOS', sttMode: 'CLOUD' } })), false);
    const f = Buffer.alloc(14 + 640); f[0] = 1; f[1] = 1;
    const send = (type: string, data: unknown = {}) => ws.emit('message', Buffer.from(JSON.stringify({ type, data })), false);
    return { live, ws, saved, send, ev: async (e: any) => { if (!emit) { ws.emit('message', f, true); await sleep(5); } emit!({ provider: 'fake', startMs: 0, endMs: 1000, ...e }); await sleep(5); } };
  }

  test('a speculative answer starts on partial text and is kept when the final wording matches', async () => {
    const { ws, ev, live } = withAnswers();
    await sleep(5);
    await ev({ kind: 'partial', text: 'How would you design a URL shortener for' });
    await ev({ kind: 'partial', text: 'How would you design a URL shortener for millions of users?' });
    const s = ws.sent.find((m) => m.type === 'answer.start');
    expect(s?.data.speculative).toBe(true);
    await ev({ kind: 'final', text: 'How would you design a URL shortener for millions of users?' });
    await sleep(120);
    expect(ws.sent.filter((m) => m.type === 'answer.start')).toHaveLength(1);
    const done = ws.sent.find((m) => m.type === 'answer.done');
    expect(done.data.answerId).toBe(s.data.answerId);
    expect(done.data.fromQuestionEndMs).not.toBeNull();
    await live.end('USER');
  });

  test('a speculative answer is replaced when the final question differs, and canceled when it was not a question', async () => {
    const { ws, ev, live } = withAnswers();
    await sleep(5);
    await ev({ kind: 'partial', text: 'What would you change about our onboarding?' });
    const first = ws.sent.find((m) => m.type === 'answer.start');
    expect(first).toBeDefined();
    await ev({ kind: 'final', text: 'What would you change about our onboarding? Actually, tell me how you handle code reviews instead.' });
    expect(ws.sent.find((m) => m.type === 'answer.canceled')?.data).toMatchObject({ answerId: first.data.answerId, reason: 'replaced' });
    await sleep(150);
    await ev({ kind: 'partial', text: 'Why did you pick Kafka over RabbitMQ?' });
    const spec = ws.sent.filter((m) => m.type === 'answer.start').at(-1);
    await ev({ kind: 'final', text: 'Let me share my screen first.' });
    expect(ws.sent.find((m) => m.type === 'question.retracted')).toBeDefined();
    expect(ws.sent.filter((m) => m.type === 'answer.canceled').at(-1)?.data).toMatchObject({ answerId: spec.data.answerId, reason: 'retracted' });
    await live.end('USER');
  });

  test('"ask now" without text answers the latest interviewer line; at most 90 answers an hour', async () => {
    const { ws, ev, send, live } = withAnswers(async function* () { yield { type: 'start', provider: 'fake', model: 'fake', tier: 'FAST', costUsd: () => 0 }; yield { type: 'text', text: 'ok' }; });
    await sleep(5);
    await ev({ kind: 'final', text: 'We use Kafka for the event pipeline and it is our biggest headache' });
    send('answer.request', {});
    await sleep(10);
    expect(ws.sent.find((m) => m.type === 'answer.start')?.data.question).toBe('We use Kafka for the event pipeline and it is our biggest headache');
    for (let i = 0; i < 95; i++) { send('answer.request', { text: `Question ${i}?` }); await sleep(1); }
    await sleep(20);
    expect(ws.sent.filter((m) => m.type === 'answer.start')).toHaveLength(90);
    expect(ws.sent.find((m) => m.type === 'error' && m.data.code === 'RATE_LIMITED')).toBeDefined();
    await live.end('USER');
  });
});

describe('hours during a session', () => {
  afterEach(() => jest.useRealTimers());
  test('warnings at 10 and 2 minutes, then grace, then the session ends after 10 grace minutes', async () => {
    jest.useFakeTimers({ now: new Date('2027-01-01T10:00:00Z'), doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    let finished: string | null = null;
    const live = new LiveSession('00000000-0000-0000-0000-000000000003', 'u3', 0, {
      openSpeech: () => ({ start: async () => undefined, send: () => undefined, end: async () => undefined }) as any,
      saveUtterance: async () => undefined, markActive: async () => undefined, setStatus: async () => undefined,
      finish: async (_s, reason) => { finished = reason; }, balance: async () => 660, onClosed: () => undefined, log: () => undefined,
    });
    const ws = new FakeSocket();
    live.attach(ws as any);
    ws.emit('message', Buffer.from(JSON.stringify({ type: 'session.start', data: { clientVersion: 't', platform: 'MACOS', sttMode: 'CLOUD' } })), false);
    await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
    expect(ws.sent.find((m) => m.type === 'session.ready').data.remainingSeconds).toBe(660);
    const types = () => ws.sent.filter((m) => m.type.startsWith('usage.')).map((m) => `${m.type}:${m.data.remainingSeconds ?? m.data.graceSeconds}`);
    await jest.advanceTimersByTimeAsync(61_000);   // 10 minutes left
    expect(types()).toContain('usage.warning:600');
    await jest.advanceTimersByTimeAsync(480_000);  // 2 minutes left
    expect(types()).toContain('usage.warning:120');
    await jest.advanceTimersByTimeAsync(120_000);  // 0 left
    expect(types().some((t) => t.startsWith('usage.grace:'))).toBe(true);
    expect(finished).toBeNull();
    await jest.advanceTimersByTimeAsync(601_000);  // grace used up
    expect(finished).toBe('QUOTA');
    expect(ws.sent.find((m) => m.type === 'session.ended')?.data.reason).toBe('QUOTA');
    expect(types().filter((t) => t.startsWith('usage.warning'))).toHaveLength(2);
  });
});
