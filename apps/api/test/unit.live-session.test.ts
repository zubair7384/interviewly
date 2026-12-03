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
