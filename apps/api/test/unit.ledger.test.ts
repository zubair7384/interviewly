// Hour ledger arithmetic: buckets, soonest-expiry-first usage, overdraft, expiry, reversals, month maths.
import { addMonths, allocate, billedSeconds, dueExpiries, spendable, type LedgerRow } from '../src/billing/ledger';

let n = 0;
const at = (day: number) => new Date(Date.UTC(2027, 0, 1) + day * 86_400_000);
const row = (day: number, delta: number, reason: string, extra: Partial<LedgerRow> = {}): LedgerRow => ({ id: `r${String(++n).padStart(3, '0')}`, deltaSeconds: delta, reason, refId: null, expiresAt: null, createdAt: at(day), ...extra });

test('usage comes from the credit that expires soonest', () => {
  const plan = row(0, 54_000, 'PLAN_GRANT', { expiresAt: at(60) });
  const pack = row(1, 10_800, 'PACK_PURCHASE', { expiresAt: at(365) });
  const s = allocate([plan, pack, row(2, -3_600, 'SESSION_USAGE')]);
  expect(s.buckets.find((b) => b.creditId === plan.id)!.remaining).toBe(50_400);
  expect(s.buckets.find((b) => b.creditId === pack.id)!.remaining).toBe(10_800);
  expect(spendable(s, at(3))).toBe(61_200);
});

test('expired credit is not spendable, and is written off by an expiry entry', () => {
  const trial = row(0, 1_200, 'TRIAL_GRANT', { expiresAt: at(30) });
  const s1 = allocate([trial, row(5, -300, 'SESSION_USAGE')]);
  expect(spendable(s1, at(31))).toBe(0);
  const due = dueExpiries(s1, at(31));
  expect(due.map((b) => [b.creditId, b.remaining])).toEqual([[trial.id, 900]]);
  const s2 = allocate([trial, row(5, -300, 'SESSION_USAGE'), row(30, -900, 'EXPIRY', { refId: trial.id })]);
  expect(s2.sum).toBe(0);
  expect(spendable(s2, at(31))).toBe(0);
});

test('usage beyond the balance is an overdraft, settled by the next purchase', () => {
  const s1 = allocate([row(0, 600, 'TRIAL_GRANT', { expiresAt: at(30) }), row(1, -900, 'SESSION_USAGE'), row(1, -300, 'GRACE_USAGE')]);
  expect(s1.overdraft).toBe(600);
  expect(spendable(s1, at(2))).toBe(-600);
  const s2 = allocate([row(0, 600, 'TRIAL_GRANT', { expiresAt: at(30) }), row(1, -1_200, 'SESSION_USAGE'), row(3, 10_800, 'PACK_PURCHASE', { expiresAt: at(400) })]);
  expect(s2.overdraft).toBe(0);
  expect(spendable(s2, at(4))).toBe(10_200);
  expect(spendable(s2, at(4))).toBe(s2.sum);
});

test('a refund reversal empties only the refunded grant', () => {
  const a = row(0, 18_000, 'PLAN_GRANT', { expiresAt: at(60) });
  const b = row(0, 10_800, 'PACK_PURCHASE', { expiresAt: at(365) });
  const s = allocate([a, b, row(1, -600, 'SESSION_USAGE'), row(2, -17_400, 'REFUND_REVERSAL', { refId: a.id })]);
  expect(s.buckets.find((x) => x.creditId === a.id)!.remaining).toBe(0);
  expect(s.buckets.find((x) => x.creditId === b.id)!.remaining).toBe(10_800);
  expect(s.sum).toBe(10_800);
});

test('rolled-over hours are used before the new month, because they expire first', () => {
  const jan = row(0, 54_000, 'PLAN_GRANT', { expiresAt: at(59) });   // January grant, usable until end of February
  const feb = row(31, 54_000, 'PLAN_GRANT', { expiresAt: at(90) });
  const s = allocate([jan, row(10, -50_000, 'SESSION_USAGE'), feb, row(35, -6_000, 'SESSION_USAGE')]);
  expect(s.buckets.find((x) => x.creditId === jan.id)!.remaining).toBe(0);
  expect(s.buckets.find((x) => x.creditId === feb.id)!.remaining).toBe(52_000);
});

test('billed per started minute; month arithmetic keeps month ends', () => {
  expect([0, 1, 59, 60, 61, 3_601].map(billedSeconds)).toEqual([0, 60, 60, 60, 120, 3_660]);
  expect(addMonths(new Date('2027-01-31T10:00:00Z'), 1).toISOString()).toBe('2027-02-28T10:00:00.000Z');
  expect(addMonths(new Date('2028-01-31T10:00:00Z'), 1).toISOString()).toBe('2028-02-29T10:00:00.000Z');
  expect(addMonths(new Date('2027-03-15T00:00:00Z'), 12).toISOString()).toBe('2028-03-15T00:00:00.000Z');
});
