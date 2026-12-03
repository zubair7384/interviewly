// Hour ledger arithmetic (decision record 8: append-only ledger). Pure functions, no database.
//
// Every credit (plan grant, pack, extra hours, trial) is a bucket with an optional expiry. Usage is taken
// from the bucket that expires soonest. Expiries and refund reversals are written as their own negative
// entries aimed at one bucket (refId), so the balance is always the plain sum of the ledger once due
// expiries have been written. Usage beyond the available credit is an overdraft (grace minutes), settled
// from the next credit.

export interface LedgerRow {
  id: string;
  deltaSeconds: number;
  reason: string;
  refId: string | null;
  expiresAt: Date | null;
  createdAt: Date;
}

export interface Bucket { creditId: string; reason: string; granted: number; remaining: number; expiresAt: Date | null; createdAt: Date }
export interface LedgerState { buckets: Bucket[]; overdraft: number; sum: number }

const TARGETED = new Set(['EXPIRY', 'REFUND_REVERSAL', 'ADMIN_ADJUSTMENT']);

/** Replays the ledger in order and returns what is left in each credit bucket. */
export function allocate(rows: LedgerRow[]): LedgerState {
  const ordered = [...rows].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id));
  const buckets: Bucket[] = [];
  let overdraft = 0, sum = 0;
  for (const r of ordered) {
    sum += r.deltaSeconds;
    if (r.deltaSeconds > 0) {
      const b: Bucket = { creditId: r.id, reason: r.reason, granted: r.deltaSeconds, remaining: r.deltaSeconds, expiresAt: r.expiresAt, createdAt: r.createdAt };
      // A new credit first settles any overdraft (grace minutes used earlier).
      const settle = Math.min(overdraft, b.remaining);
      b.remaining -= settle; overdraft -= settle;
      buckets.push(b);
      continue;
    }
    let need = -r.deltaSeconds;
    if (TARGETED.has(r.reason) && r.refId) {
      const b = buckets.find((x) => x.creditId === r.refId);
      if (b) { const take = Math.min(b.remaining, need); b.remaining -= take; need -= take; }
      overdraft += need; // a targeted entry larger than its bucket is a data error; keep the sum honest
      continue;
    }
    // Usage: soonest-expiring bucket that is still valid at the time of use.
    const at = r.createdAt.getTime();
    const usable = buckets
      .filter((b) => b.remaining > 0 && (!b.expiresAt || b.expiresAt.getTime() > at))
      .sort((a, b) => (a.expiresAt?.getTime() ?? Infinity) - (b.expiresAt?.getTime() ?? Infinity) || a.createdAt.getTime() - b.createdAt.getTime());
    for (const b of usable) {
      if (!need) break;
      const take = Math.min(b.remaining, need);
      b.remaining -= take; need -= take;
    }
    overdraft += need;
  }
  return { buckets, overdraft, sum };
}

/** Seconds the user can spend now: unexpired credit minus overdraft. */
export function spendable(state: LedgerState, now: Date): number {
  const live = state.buckets.filter((b) => !b.expiresAt || b.expiresAt.getTime() > now.getTime()).reduce((a, b) => a + b.remaining, 0);
  return live - state.overdraft;
}

/** Buckets that have expired with credit left, which the sweeper writes off. */
export function dueExpiries(state: LedgerState, now: Date): Bucket[] {
  return state.buckets.filter((b) => b.remaining > 0 && b.expiresAt && b.expiresAt.getTime() <= now.getTime());
}

/** Calendar month arithmetic that keeps the day where possible (31 Jan + 1 month = 28 or 29 Feb). */
export function addMonths(d: Date, n: number): Date {
  const r = new Date(d.getTime());
  const day = r.getUTCDate();
  r.setUTCDate(1);
  r.setUTCMonth(r.getUTCMonth() + n);
  const last = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
  r.setUTCDate(Math.min(day, last));
  return r;
}

export const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);

/** Sessions are metered per second and billed per started minute. */
export const billedSeconds = (meteredSeconds: number) => Math.ceil(Math.max(0, meteredSeconds) / 60) * 60;

export const GRACE_SECONDS = 600;
