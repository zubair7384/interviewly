import type { Metadata } from 'next';
import { api } from '@/lib/api';
import { hours, rupees, when } from '@/lib/format';
import { startCheckout } from '@/app/actions';
import { CancelPlan, RefundButton } from './forms';

export const metadata: Metadata = { title: 'Hours and billing' };

interface Plan { code: string; name: string; currency: string; priceMinor: number; interval: 'MONTH' | 'YEAR' | 'ONE_TIME'; liveSeconds: number; mockLimit: number; validityDays: number | null }
interface Summary {
  balanceSeconds: number; graceSeconds: number;
  credits: { reason: string; remainingSeconds: number; expiresAt: string | null }[];
  subscription: { plan: Plan; status: string; currentPeriodEnd: string; cancelAtPeriodEnd: boolean } | null;
  payments: { id: string; plan: string | null; kind: string; status: string; amountMinor: number; currency: string; createdAt: string; refundable: boolean }[];
}

const CREDIT_LABEL: Record<string, string> = { PLAN_GRANT: 'Plan hours', PACK_PURCHASE: 'Hour pack', EXTRA_PURCHASE: 'Extra hours', TRIAL_GRANT: 'Free trial' };
const PAY_STATUS: Record<string, [string, string]> = { SUCCEEDED: ['Paid', 'tag-leaf'], PENDING: ['Not completed', 'tag-plain'], FAILED: ['Failed', 'tag-madder'], REFUNDED: ['Refunded', 'tag-plain'], DISPUTED: ['Disputed', 'tag-madder'] };

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ checkout?: string; payment?: string }> }) {
  const q = await searchParams;
  const [s, plans] = await Promise.all([api<Summary>('/v1/billing/summary'), api<Plan[]>('/v1/plans', { auth: false })]);
  const pending = q.checkout === 'done' && q.payment && s.payments.find((p) => p.id === q.payment)?.status === 'PENDING';
  const monthly = plans.filter((p) => p.interval === 'MONTH');
  const packs = plans.filter((p) => p.interval === 'ONE_TIME' && p.code.startsWith('pack_'));
  const extra = plans.find((p) => p.code === 'extra_1h');
  return (
    <>
      {pending ? <meta httpEquiv="refresh" content="2" /> : null}
      <div className="page-head"><div><h1 className="title">Hours and billing</h1><p>Live time is counted per started minute. You get warnings at 10 and 2 minutes, and a session can finish on up to 10 extra minutes.</p></div></div>
      {pending ? <div className="alert alert-warn" role="status">Confirming your payment with the payment provider…</div> : null}
      {q.checkout === 'done' && !pending ? <div className="alert alert-ok" role="status">Payment confirmed. Your hours are ready.</div> : null}
      {q.checkout === 'canceled' ? <div className="alert alert-warn" role="status">The payment was not completed. Nothing was charged.</div> : null}

      <div className="figures">
        <div><small>Live time left</small><div className="num" data-testid="balance">{hours(s.balanceSeconds)}</div><small>{s.credits[0]?.expiresAt ? `Next expiry ${when(s.credits[0].expiresAt)}` : ' '}</small></div>
        <div><small>Plan</small><div className="num">{s.subscription ? s.subscription.plan.name : 'None'}</div><small>{s.subscription ? (s.subscription.cancelAtPeriodEnd ? `Ends ${when(s.subscription.currentPeriodEnd)}` : s.subscription.status === 'PAST_DUE' ? 'Payment failed, retrying' : `Renews ${when(s.subscription.currentPeriodEnd)}`) : 'Hour packs need no plan'}</small></div>
      </div>

      {s.credits.length ? (
        <section className="panel" aria-labelledby="credits-h">
          <div className="panel-head"><h2 className="h3" id="credits-h">Where your hours come from</h2></div>
          <ul className="doc-list">{s.credits.map((c, i) => (
            <li key={i}><div><b>{CREDIT_LABEL[c.reason] ?? c.reason}</b><div className="small muted">{c.expiresAt ? `Use by ${when(c.expiresAt)}` : 'Does not expire'}</div></div><span className="num">{hours(c.remainingSeconds)}</span><span /></li>
          ))}</ul>
        </section>
      ) : null}

      {s.subscription ? (
        <section className="panel" aria-labelledby="plan-h">
          <div className="panel-head"><h2 className="h3" id="plan-h">Your plan</h2></div>
          <div className="panel-body form">
            <p>{s.subscription.plan.name}: {hours(s.subscription.plan.liveSeconds)} a month, {rupees(s.subscription.plan.priceMinor, s.subscription.plan.currency)} {s.subscription.plan.interval === 'YEAR' ? 'a year' : 'a month'}. Unused hours roll over for one month.</p>
            {s.subscription.cancelAtPeriodEnd ? <p className="muted">Canceled. Your hours stay usable until they expire.</p> : <CancelPlan />}
            {extra && s.subscription.status === 'ACTIVE' ? <form action={startCheckout}><input type="hidden" name="plan" value={extra.code} /><button className="btn btn-quiet" type="submit">Add an extra hour, {rupees(extra.priceMinor)}</button></form> : null}
          </div>
        </section>
      ) : (
        <section className="panel" aria-labelledby="buy-h">
          <div className="panel-head"><h2 className="h3" id="buy-h">Choose a plan</h2></div>
          <div className="plans-grid">
            {monthly.map((p) => (
              <form key={p.code} action={startCheckout} className="plan-card">
                <input type="hidden" name="plan" value={p.code} />
                <h3 className="h3">{p.name}</h3>
                <p className="price"><span className="num">{rupees(p.priceMinor, p.currency)}</span> a month</p>
                <p className="small muted">{hours(p.liveSeconds)} of live time a month</p>
                <button className={p.code === 'pro_monthly' ? 'btn btn-primary btn-block' : 'btn btn-quiet btn-block'} type="submit" aria-label={`Choose ${p.name}`}>Choose {p.name}</button>
              </form>
            ))}
          </div>
        </section>
      )}

      <section className="panel" aria-labelledby="packs-h">
        <div className="panel-head"><h2 className="h3" id="packs-h">Hour packs</h2><span className="small muted">No subscription. Valid for 12 months.</span></div>
        <div className="plans-grid">
          {packs.map((p) => (
            <form key={p.code} action={startCheckout} className="plan-card">
              <input type="hidden" name="plan" value={p.code} />
              <h3 className="h3">{hours(p.liveSeconds)}</h3>
              <p className="price"><span className="num">{rupees(p.priceMinor, p.currency)}</span></p>
              <button className="btn btn-quiet btn-block" type="submit" aria-label={`Buy ${p.name}`}>Buy</button>
            </form>
          ))}
        </div>
      </section>

      <section className="panel" aria-labelledby="pay-h">
        <div className="panel-head"><h2 className="h3" id="pay-h">Payments</h2><span className="small muted">Full refund within 7 days if you used less than 30 minutes</span></div>
        {s.payments.length ? (
          <div className="table-wrap"><table>
            <thead><tr><th>What</th><th>When</th><th>Amount</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>{s.payments.map((p) => {
              const [label, cls] = PAY_STATUS[p.status] ?? [p.status, 'tag-plain'];
              return (
                <tr key={p.id}>
                  <td>{p.plan ?? p.kind}</td><td>{when(p.createdAt)}</td><td>{rupees(p.amountMinor, p.currency)}</td>
                  <td><span className={`tag ${cls}`}>{label}</span></td>
                  <td>{p.refundable ? <RefundButton paymentId={p.id} /> : null}</td>
                </tr>
              );
            })}</tbody>
          </table></div>
        ) : <p className="panel-body muted">No payments yet. You are using the free 20 minutes.</p>}
      </section>
    </>
  );
}
