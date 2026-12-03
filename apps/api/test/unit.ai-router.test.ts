// Model router: fallback timing (milestone 8 target: switch within 2 seconds of a provider failure),
// commitment after the first token, JSON fallback, cancellation, cost and request logging.
import { PrismaService } from '../src/platform/prisma.service';
import { loadConfig } from '../src/platform/config';
import { AiRouter, costUsd, type Route } from '../src/ai/router';
import { FakeChatProvider } from '../src/ai/providers/fake';

const db = new PrismaService();
const cfg = loadConfig();
afterAll(() => db.$disconnect());

const route = (provider: string, firstTokenTimeoutMs = 1500, price = 1): Route => ({ provider, model: `${provider}-model`, maxTokens: 100, firstTokenTimeoutMs, inputUsdPerM: price, cachedUsdPerM: price / 10, outputUsdPerM: price * 5 });

function routerWith(providers: Record<string, FakeChatProvider>, routes: Route[]) {
  const r = new AiRouter(cfg, db);
  r.providers.clear();
  for (const [k, p] of Object.entries(providers)) r.providers.set(k, p);
  r.routes = async () => routes;
  return r;
}

async function collect(it: AsyncIterable<any>) {
  const out = { text: '', start: null as any, usage: null as any };
  for await (const c of it) { if (c.type === 'start') out.start = c.info; else if (c.type === 'text') out.text += c.text; else if (c.type === 'usage') out.usage = c; }
  return out;
}

const req = { system: 'You help.', messages: [{ role: 'user' as const, content: 'Tell me about yourself.' }] };

test('an outage before the first token moves to the next route immediately', async () => {
  const sessionUser = { userId: null, sessionId: null };
  const r = routerWith({ a: new FakeChatProvider('a', { failBeforeFirstToken: true, firstTokenMs: 50 }), b: new FakeChatProvider('b', { firstTokenMs: 40 }) }, [route('a'), route('b')]);
  const t0 = Date.now();
  const out = await collect(r.stream('ANSWER', 'FAST', req, sessionUser));
  expect(Date.now() - t0).toBeLessThan(500);
  expect(out.start.route.provider).toBe('b');
  expect(out.start.attempts).toEqual([{ provider: 'a', model: 'a-model', error: 'a: simulated outage' }]);
  expect(out.text).toMatch(/^I would start/);
});

test('a provider that never answers is abandoned after its first-token deadline, within 2 seconds', async () => {
  const r = routerWith({ a: new FakeChatProvider('a', { hang: true }), b: new FakeChatProvider('b') }, [route('a', 1500), route('b')]);
  const t0 = Date.now();
  const out = await collect(r.stream('ANSWER', 'FAST', req));
  const ms = Date.now() - t0;
  expect(out.start.route.provider).toBe('b');
  expect(ms).toBeGreaterThanOrEqual(1500);
  expect(ms).toBeLessThan(2000);
});

test('after the first token the route is fixed: a later failure is reported, not retried elsewhere', async () => {
  const flaky = new FakeChatProvider('a');
  flaky.stream = async function* () { yield { type: 'text', text: 'Partial ' }; throw new Error('connection reset'); };
  const backup = new FakeChatProvider('b');
  const r = routerWith({ a: flaky, b: backup }, [route('a'), route('b')]);
  await expect(collect(r.stream('ANSWER', 'FAST', req))).rejects.toThrow('connection reset');
  expect(backup.calls).toBe(0);
});

test('complete() tries the next route when the reply is not valid JSON', async () => {
  const r = routerWith({ a: new FakeChatProvider('a', { reply: 'Sure! Here you go.' }), b: new FakeChatProvider('b', { reply: '{"ok": true}' }) }, [route('a'), route('b')]);
  const { value, route: used } = await r.complete('QUESTION_CLASSIFY', 'FAST', { ...req, json: true }, {}, (t) => { const v = JSON.parse(t); return v as { ok: boolean }; });
  expect(value).toEqual({ ok: true });
  expect(used.provider).toBe('b');
});

test('cancellation stops the stream and does not fall back', async () => {
  const slow = new FakeChatProvider('a', { firstTokenMs: 20, tokenMs: 50 });
  const backup = new FakeChatProvider('b');
  const r = routerWith({ a: slow, b: backup }, [route('a'), route('b')]);
  const ac = new AbortController();
  const p = collect(r.stream('ANSWER', 'FAST', { ...req, signal: ac.signal }));
  setTimeout(() => ac.abort(), 120);
  await expect(p).rejects.toThrow();
  expect(backup.calls).toBe(0);
});

test('every attempt is logged with status, timing and cost; unknown prices are logged as unknown', async () => {
  const marker = (await db.user.create({ data: { email: `ai-${Date.now()}@example.com`, passwordHash: 'x' } })).id;
  const unpriced = { ...route('b'), inputUsdPerM: null, outputUsdPerM: null, cachedUsdPerM: null };
  const r = routerWith({ a: new FakeChatProvider('a', { failBeforeFirstToken: true }), b: new FakeChatProvider('b') }, [route('a'), unpriced]);
  await collect(r.stream('ANSWER', 'FAST', req, { userId: marker }));
  await new Promise((res) => setTimeout(res, 100));
  const rows = await db.aiRequest.findMany({ where: { userId: marker }, orderBy: { createdAt: 'asc' } });
  expect(rows.map((x) => [x.provider, x.status])).toEqual([['a', 'FALLBACK'], ['b', 'OK']]);
  expect(rows[1].ttftMs).not.toBeNull();
  expect(rows[1].outputTokens).toBeGreaterThan(0);
  expect(rows[1].costUsd).toBeNull();
});

test('cost uses the cached-token rate for cached input', () => {
  const r = route('x', 1000, 2); // input 2, cached 0.2, output 10 per million
  expect(costUsd(r, { inputTokens: 1_000_000, cachedTokens: 500_000, outputTokens: 100_000 })).toBeCloseTo(1 + 0.1 + 1, 6);
});

test('routes come from the database, skip providers without keys, and end with the fake model in development', async () => {
  const r = new AiRouter(cfg, db); // test env: no provider keys, AI_FAKE=1
  const routes = await r.routes('ANSWER', 'FAST');
  expect(routes.map((x) => x.provider)).toEqual(['fake']);
  r.providers.set('anthropic', new FakeChatProvider('anthropic'));
  r.invalidate();
  const withKey = await r.routes('ANSWER', 'FAST');
  expect(withKey[0]).toMatchObject({ provider: 'anthropic', model: 'claude-haiku-5-5', inputUsdPerM: 0.1, outputUsdPerM: 0.5 });
  expect(withKey.at(-1)?.provider).toBe('fake');
});
