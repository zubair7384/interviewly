import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { api, ApiError, currentUser } from '@/lib/api';
import { duration, hours, rupees, when } from '@/lib/format';
import { AdminForm } from '../../admin-form';
import { TranscriptViewer } from './transcript';

export const metadata: Metadata = { title: 'User' };

interface Detail {
  user: { id: string; email: string; name: string | null; role: string; status: string; emailVerified: boolean; mfaEnabled: boolean; createdAt: string };
  balanceSeconds: number;
  ledger: { id: string; deltaSeconds: number; reason: string; expiresAt: string | null; createdAt: string }[];
  subscriptions: { id: string; plan: { name: string }; status: string; currentPeriodEnd: string; cancelAtPeriodEnd: boolean }[];
  payments: { id: string; plan: string | null; status: string; amountMinor: number; currency: string; createdAt: string }[];
  devices: { id: string; label: string | null; platform: string; appVersion: string | null; lastSeenAt: string | null; revokedAt: string | null }[];
  sessions: { id: string; mode: string; status: string; company: string | null; role: string | null; billableSeconds: number; createdAt: string; utterances: number; answers: number; live: boolean }[];
}

export default async function AdminUser({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await currentUser();
  let d: Detail;
  try { d = await api<Detail>(`/v1/admin/users/${id}`); } catch (e) { if (e instanceof ApiError && (e.status === 404 || e.status === 400)) notFound(); throw e; }
  const u = d.user, admin = me?.role === 'ADMIN';
  const activeSub = d.subscriptions.find((s) => s.status === 'ACTIVE' || s.status === 'PAST_DUE');
  return (
    <>
      <div className="page-head">
        <div>
          <p className="small"><a href="/admin/users">Users</a></p>
          <h1 className="title">{u.email}</h1>
          <p>{u.name ?? 'No name'} · joined {when(u.createdAt)} · <span className={u.status === 'ACTIVE' ? 'tag tag-leaf' : 'tag tag-madder'}>{u.status.toLowerCase()}</span> {u.emailVerified ? '' : <span className="tag tag-marigold">email not confirmed</span>}</p>
        </div>
      </div>
      <div className="figures">
        <div><small>Live time left</small><div className="num">{hours(d.balanceSeconds)}</div><small>{d.ledger.length} ledger entries</small></div>
        <div><small>Plan</small><div className="num">{activeSub?.plan.name ?? 'None'}</div><small>{activeSub ? `${activeSub.status.toLowerCase()}, ${activeSub.cancelAtPeriodEnd ? 'ends' : 'renews'} ${when(activeSub.currentPeriodEnd)}` : ' '}</small></div>
      </div>

      <section className="panel" aria-labelledby="act-h">
        <div className="panel-head"><h2 className="h3" id="act-h">Support actions</h2><span className="small muted">Every action needs a reason and is logged</span></div>
        <div className="action-grid">
          <AdminForm op="credit" hidden={{ userId: u.id }} submit="Adjust time">
            <label className="field"><span>Minutes to add (negative to remove)</span><input className="input" name="minutes" type="number" step="1" required defaultValue="30" /></label>
          </AdminForm>
          <AdminForm op="email" hidden={{ userId: u.id, kind: u.emailVerified ? 'reset' : 'verify' }} submit={u.emailVerified ? 'Send password reset email' : 'Resend confirmation email'} />
          {u.status === 'SUSPENDED'
            ? <AdminForm op="unsuspend" hidden={{ userId: u.id }} submit="Lift suspension" />
            : <AdminForm op="suspend" hidden={{ userId: u.id }} submit="Suspend account" danger />}
          {activeSub && !activeSub.cancelAtPeriodEnd ? <AdminForm op="cancelSubscription" hidden={{ userId: u.id }} submit="Cancel plan at period end" /> : null}
          {admin && u.status !== 'DELETED' ? <AdminForm op="deleteUser" hidden={{ userId: u.id }} submit="Delete account" danger /> : null}
        </div>
      </section>

      <section className="panel" aria-labelledby="dev-h">
        <div className="panel-head"><h2 className="h3" id="dev-h">Devices</h2></div>
        {d.devices.length ? <ul className="doc-list">{d.devices.map((x) => (
          <li key={x.id}>
            <div><b>{x.label ?? x.platform}</b><div className="small muted">{x.platform} · app {x.appVersion ?? '–'} · last used {x.lastSeenAt ? when(x.lastSeenAt) : 'never'}{x.revokedAt ? ' · signed out' : ''}</div></div>
            <span />
            {x.revokedAt ? <span className="small muted">Signed out</span> : <AdminForm op="revokeDevice" hidden={{ userId: u.id, deviceId: x.id }} submit="Sign out device" />}
          </li>
        ))}</ul> : <p className="panel-body muted">No devices.</p>}
      </section>

      <section className="panel" aria-labelledby="ses-h">
        <div className="panel-head"><h2 className="h3" id="ses-h">Sessions</h2><span className="small muted">Metadata only. Opening a transcript needs a reason.</span></div>
        {d.sessions.length ? <ul className="doc-list">{d.sessions.map((s) => (
          <li key={s.id}>
            <div><b>{[s.company, s.role].filter(Boolean).join(', ') || 'Untitled'}</b>{s.live ? <span className="tag tag-leaf" style={{ marginLeft: 8 }}>live now</span> : null}<div className="small muted">{s.mode.toLowerCase()} · {s.status.toLowerCase()} · {duration(s.billableSeconds)} · {s.utterances} lines, {s.answers} answers · {when(s.createdAt)}</div></div>
            <span />
            <TranscriptViewer sessionId={s.id} />
          </li>
        ))}</ul> : <p className="panel-body muted">No sessions.</p>}
      </section>

      <div className="two-col">
        <section className="panel" aria-labelledby="pay-h">
          <div className="panel-head"><h2 className="h3" id="pay-h">Payments</h2></div>
          <div className="table-wrap"><table><thead><tr><th>What</th><th>When</th><th>Amount</th><th>Status</th></tr></thead>
            <tbody>{d.payments.map((p) => <tr key={p.id}><td>{p.plan ?? '–'}</td><td>{when(p.createdAt)}</td><td>{rupees(p.amountMinor, p.currency)}</td><td>{p.status.toLowerCase()}</td></tr>)}</tbody></table></div>
          {admin ? <p className="panel-body small"><a href="/admin/payments">Refunds and webhooks</a></p> : null}
        </section>
        <section className="panel" aria-labelledby="led-h">
          <div className="panel-head"><h2 className="h3" id="led-h">Hour ledger</h2></div>
          <div className="table-wrap"><table><thead><tr><th>When</th><th>Change</th><th>Reason</th></tr></thead>
            <tbody>{d.ledger.map((l) => <tr key={l.id}><td>{when(l.createdAt)}</td><td>{l.deltaSeconds > 0 ? '+' : ''}{hours(l.deltaSeconds)}</td><td>{l.reason.toLowerCase().replace(/_/g, ' ')}</td></tr>)}</tbody></table></div>
        </section>
      </div>
    </>
  );
}
