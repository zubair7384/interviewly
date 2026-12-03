import { Injectable } from '@nestjs/common';
import { randomToken, sha256 } from '../platform/crypto';

export interface TicketClaims { sessionId: string; userId: string; deviceId?: string }

/**
 * Single-use WebSocket tickets, valid for 60 seconds, stored as hashes. In memory for one API instance;
 * milestone 9 moves this to Redis so any instance can accept the connection.
 */
@Injectable()
export class TicketStore {
  static readonly TTL_MS = 60_000;
  private readonly tickets = new Map<string, TicketClaims & { exp: number }>();

  issue(claims: TicketClaims, now = Date.now()) {
    this.sweep(now);
    const ticket = randomToken(32);
    this.tickets.set(sha256(ticket), { ...claims, exp: now + TicketStore.TTL_MS });
    return { ticket, expiresIn: TicketStore.TTL_MS / 1000 };
  }

  consume(ticket: string, now = Date.now()): TicketClaims | null {
    if (!ticket || ticket.length > 128) return null;
    const key = sha256(ticket);
    const t = this.tickets.get(key);
    this.tickets.delete(key);
    if (!t || t.exp < now) return null;
    return { sessionId: t.sessionId, userId: t.userId, deviceId: t.deviceId };
  }

  private sweep(now: number) { for (const [k, v] of this.tickets) if (v.exp < now) this.tickets.delete(k); }
}
