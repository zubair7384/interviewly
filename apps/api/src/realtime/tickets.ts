import { Inject, Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import Redis from 'ioredis';
import { APP_CONFIG, type AppConfig } from '../platform/config';
import { randomToken, sha256 } from '../platform/crypto';

export interface TicketClaims { sessionId: string; userId: string; deviceId?: string }

/**
 * Single-use WebSocket tickets, valid for 60 seconds, stored only as hashes. With REDIS_URL set they live
 * in Redis (GETDEL makes consumption atomic), so any API instance can accept the connection; otherwise in
 * memory for a single instance.
 */
@Injectable()
export class TicketStore implements OnApplicationShutdown {
  static readonly TTL_MS = 60_000;
  private readonly log = new Logger('Tickets');
  private readonly memory = new Map<string, TicketClaims & { exp: number }>();
  private readonly redis: Redis | null;

  constructor(@Inject(APP_CONFIG) cfg: AppConfig) {
    this.redis = cfg.REDIS_URL ? new Redis(cfg.REDIS_URL, { keyPrefix: 'interviewly:ticket:', maxRetriesPerRequest: 2, enableOfflineQueue: true, lazyConnect: false }) : null;
    this.redis?.on('error', (e) => this.log.warn(`Redis: ${e.message}`));
  }

  async onApplicationShutdown() { await this.redis?.quit().catch(() => undefined); }

  get backend() { return this.redis ? 'redis' : 'memory'; }

  async issue(claims: TicketClaims, now = Date.now()) {
    const ticket = randomToken(32);
    const key = sha256(ticket);
    if (this.redis) await this.redis.set(key, JSON.stringify(claims), 'PX', TicketStore.TTL_MS);
    else {
      for (const [k, v] of this.memory) if (v.exp < now) this.memory.delete(k);
      this.memory.set(key, { ...claims, exp: now + TicketStore.TTL_MS });
    }
    return { ticket, expiresIn: TicketStore.TTL_MS / 1000 };
  }

  async consume(ticket: string, now = Date.now()): Promise<TicketClaims | null> {
    if (!ticket || ticket.length > 128) return null;
    const key = sha256(ticket);
    if (this.redis) {
      const raw = await this.redis.getdel(key).catch(() => null);
      if (!raw) return null;
      try { const c = JSON.parse(raw) as TicketClaims; return { sessionId: c.sessionId, userId: c.userId, deviceId: c.deviceId }; } catch { return null; }
    }
    const t = this.memory.get(key);
    this.memory.delete(key);
    if (!t || t.exp < now) return null;
    return { sessionId: t.sessionId, userId: t.userId, deviceId: t.deviceId };
  }
}
