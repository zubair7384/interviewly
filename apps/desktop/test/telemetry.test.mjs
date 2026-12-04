// Desktop telemetry queue: batching, sanitising, retry rules, signed-out behaviour.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { Telemetry } = require('../dist/main/telemetry.js');

function fakeFetch(statuses) {
  const calls = [];
  const f = async (url, init) => { calls.push({ url, body: JSON.parse(init.body), auth: init.headers.authorization }); return { status: statuses.shift() ?? 202, ok: true }; };
  return { f, calls };
}

test('batches up to 50 events, adds base properties, keeps only short safe values', async () => {
  const { f, calls } = fakeFetch([202, 202]);
  const t = new Telemetry({ apiUrl: 'http://api', getToken: async () => 'tok', base: { appVersion: '0.1.0' }, fetch: f });
  t.currentSessionId = '11111111-1111-1111-1111-111111111111';
  for (let i = 0; i < 60; i++) t.track('app.error', { message: 'x'.repeat(500), n: i, ok: true, bad: { nested: 1 }, 'bad key': 1, fn: () => 1 });
  await t.flush();
  assert.equal(calls.length, 2);
  assert.equal(calls[0].body.events.length, 50);
  const e = calls[0].body.events[0];
  assert.equal(calls[0].auth, 'Bearer tok');
  assert.equal(e.sessionId, '11111111-1111-1111-1111-111111111111');
  assert.equal(e.props.appVersion, '0.1.0');
  assert.equal(e.props.message.length, 300);
  assert.deepEqual(Object.keys(e.props).sort(), ['appVersion', 'message', 'n', 'ok']);
  assert.equal(t.pending, 0);
});

test('server errors and rate limits keep the queue for later; invalid batches are dropped', async () => {
  const { f } = fakeFetch([503]);
  const t = new Telemetry({ apiUrl: 'http://api', getToken: async () => 'tok', base: {}, fetch: f });
  t.track('app.start');
  await t.flush();
  assert.equal(t.pending, 1);
  const g = fakeFetch([422]);
  const t2 = new Telemetry({ apiUrl: 'http://api', getToken: async () => 'tok', base: {}, fetch: g.f });
  t2.track('app.start');
  await t2.flush();
  assert.equal(t2.pending, 0);
});

test('offline keeps events; signed out drops them; the queue is capped', async () => {
  const t = new Telemetry({ apiUrl: 'http://api', getToken: async () => 'tok', base: {}, fetch: async () => { throw new Error('offline'); }, maxQueue: 5 });
  for (let i = 0; i < 8; i++) t.track('app.error', { n: i });
  await t.flush();
  assert.equal(t.pending, 5);
  const s = new Telemetry({ apiUrl: 'http://api', getToken: async () => null, base: {}, fetch: async () => { throw new Error('should not send'); } });
  s.track('app.start');
  await s.flush();
  assert.equal(s.pending, 0);
});
