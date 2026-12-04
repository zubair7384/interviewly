// A lock held in Redis so that work meant for one instance (the billing sweeper) runs on only one API
// instance at a time. Released only by its holder; expires on its own if the holder dies.
import { randomUUID } from 'node:crypto';
import Redis from 'ioredis';

const RELEASE = `if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end`;

export class RedisLock {
  private readonly redis: Redis;
  private readonly owner = randomUUID();
  constructor(url: string) { this.redis = new Redis(url, { keyPrefix: 'interviewly:lock:', maxRetriesPerRequest: 2, lazyConnect: false }); this.redis.on('error', () => undefined); }

  /** Runs `fn` only if the lock is free; returns false when another instance holds it. */
  async withLock<T>(name: string, ttlMs: number, fn: () => Promise<T>): Promise<T | false> {
    const got = await this.redis.set(name, this.owner, 'PX', ttlMs, 'NX');
    if (got !== 'OK') return false;
    try { return await fn(); } finally { await this.redis.eval(RELEASE, 1, name, this.owner).catch(() => undefined); }
  }

  close() { return this.redis.quit().catch(() => undefined); }
}
