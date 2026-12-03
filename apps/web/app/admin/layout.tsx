import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { api, ApiError, currentUser } from '@/lib/api';
import { Brand } from '@/components/icons';
import { signOut } from '@/app/actions';
import { NavLink } from '../app/nav-link';

export const metadata: Metadata = { title: { default: 'Admin', template: '%s · Admin · Interviewly' } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  if (!user) redirect('/signin?next=/admin');
  if (user.role !== 'ADMIN' && user.role !== 'SUPPORT') notFound();
  // The API requires a token from a two-factor sign-in for staff areas.
  let mfaProblem = '';
  try { await api('/v1/admin/audit-logs?action=none'); } catch (e) { if (e instanceof ApiError && e.code === 'MFA_REQUIRED') mfaProblem = e.message; else throw e; }
  const admin = user.role === 'ADMIN';
  return (
    <div className="app admin">
      <aside className="side">
        <Brand href="/admin" />
        <span className="tag tag-marigold" style={{ alignSelf: 'flex-start', marginBottom: 8 }}>{admin ? 'Admin' : 'Support'}</span>
        <NavLink href="/admin" icon="home">Overview</NavLink>
        <NavLink href="/admin/users" icon="doc">Users</NavLink>
        {admin ? <NavLink href="/admin/payments" icon="card">Payments</NavLink> : null}
        {admin ? <NavLink href="/admin/coupons" icon="flag">Coupons</NavLink> : null}
        {admin ? <NavLink href="/admin/routing" icon="gear">AI routing</NavLink> : null}
        {admin ? <NavLink href="/admin/flags" icon="flag">Feature flags</NavLink> : null}
        {admin ? <NavLink href="/admin/releases" icon="download">Releases</NavLink> : null}
        <NavLink href="/admin/audit" icon="clock">Audit log</NavLink>
        <div className="side-foot">
          <div className="small muted" title={user.email}>{user.email}</div>
          <a className="small" href="/app">Back to the app</a>
          <form action={signOut}><button className="btn btn-text" type="submit">Sign out</button></form>
        </div>
      </aside>
      <main className="main">
        {mfaProblem ? (
          <section className="panel approve-card">
            <h1 className="title">Two-factor sign-in needed</h1>
            <p className="muted">{mfaProblem} Turn it on in <a href="/app/settings">Settings</a> if you have not, then sign out and sign in again with a code.</p>
          </section>
        ) : children}
      </main>
    </div>
  );
}
