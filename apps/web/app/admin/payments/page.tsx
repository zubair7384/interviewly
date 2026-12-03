import type { Metadata } from 'next';
import { api } from '@/lib/api';
import { rupees, when } from '@/lib/format';
import { AdminForm } from '../admin-form';

export const metadata: Metadata = { title: 'Payments' };

interface Payment { id: string; userId: string; email: string; plan: string | null; status: string; amountMinor: number; currency: string; createdAt: string }
interface Hook { id: string; provider: string; eventId: string; type: string; receivedAt: string; processedAt: string | null; error: string | null }

export default async function AdminPayments({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const [payments, hooks] = await Promise.all([api<{ items: Payment[] }>(`/v1/admin/payments${status ? `?status=${status}` : ''}`), api<{ items: Hook[] }>('/v1/admin/webhooks?failed=1')]);
  return (
    <>
      <div className="page-head"><div><h1 className="title">Payments</h1><p>Staff refunds are not limited to the 7-day window; give the reason.</p></div></div>
      <section className="panel" aria-labelledby="hooks-h">
        <div className="panel-head"><h2 className="h3" id="hooks-h">Webhooks that did not apply</h2><span className="small muted">Replaying is safe: each event applies once</span></div>
        {hooks.items.length ? <ul className="doc-list">{hooks.items.map((h) => (
          <li key={h.id}><div><b>{h.type}</b><div className="small muted">{h.provider} · {h.eventId} · {when(h.receivedAt)}</div><div className="small field-error">{h.error ?? 'Not processed'}</div></div><span /><AdminForm op="replay" hidden={{ webhookId: h.id }} submit="Replay" /></li>
        ))}</ul> : <p className="panel-body muted">None. Every webhook was applied.</p>}
      </section>
      <section className="panel" aria-labelledby="pays-h">
        <div className="panel-head"><h2 className="h3" id="pays-h">Recent payments</h2>
          <nav className="small" aria-label="Filter">{['', 'SUCCEEDED', 'FAILED', 'PENDING', 'REFUNDED', 'DISPUTED'].map((s) => <a key={s} href={`/admin/payments${s ? `?status=${s}` : ''}`} style={{ marginLeft: 10 }} aria-current={(status ?? '') === s ? 'page' : undefined}>{s ? s.toLowerCase() : 'all'}</a>)}</nav>
        </div>
        <ul className="doc-list">{payments.items.map((p) => (
          <li key={p.id}>
            <div><b><a href={`/admin/users/${p.userId}`}>{p.email}</a></b><div className="small muted">{p.plan ?? '–'} · {rupees(p.amountMinor, p.currency)} · {when(p.createdAt)} · {p.status.toLowerCase()}</div></div>
            <span />
            {p.status === 'SUCCEEDED' ? <AdminForm op="refund" hidden={{ paymentId: p.id }} submit="Refund" danger /> : <span />}
          </li>
        ))}</ul>
      </section>
    </>
  );
}
