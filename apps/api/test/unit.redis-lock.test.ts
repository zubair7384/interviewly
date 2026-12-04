// Only one holder at a time; released by its holder; expires if the holder dies. Needs TEST_REDIS_URL.
import { RedisLock } from '../src/platform/redis-lock';

const url = process.env.TEST_REDIS_URL;
(url ? test : test.skip)('one instance runs the job; the other skips it while it is held', async () => {
  const a = new RedisLock(url!), b = new RedisLock(url!);
  const name = `test-${Date.now()}`;
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  const first = a.withLock(name, 5000, async () => { await held; return 'a'; });
  await new Promise((r) => setTimeout(r, 50));
  expect(await b.withLock(name, 5000, async () => 'b')).toBe(false);
  release();
  expect(await first).toBe('a');
  expect(await b.withLock(name, 5000, async () => 'b')).toBe('b'); // free again after release
  // A lock whose holder died expires by itself.
  const c = new RedisLock(url!);
  await (c as any).redis.set(name, 'someone-else', 'PX', 100);
  expect(await b.withLock(name, 5000, async () => 'b')).toBe(false);
  await new Promise((r) => setTimeout(r, 150));
  expect(await b.withLock(name, 5000, async () => 'b')).toBe('b');
  await a.close(); await b.close(); await c.close();
});
