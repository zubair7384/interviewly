import type { Metadata } from 'next';
import { api } from '@/lib/api';
import { when } from '@/lib/format';

export const metadata: Metadata = { title: 'Users' };

interface Row { id: string; email: string; name: string | null; role: string; status: string; emailVerifiedAt: string | null; createdAt: string }

export default async function AdminUsers({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; cursor?: string }> }) {
  const p = await searchParams;
  const q = new URLSearchParams({ ...(p.q ? { q: p.q } : {}), ...(p.status ? { status: p.status } : {}), ...(p.cursor ? { cursor: p.cursor } : {}) });
  const page = await api<{ items: Row[]; nextCursor: string | null }>(`/v1/admin/users?${q}`);
  return (
    <>
      <div className="page-head"><div><h1 className="title">Users</h1><p>Search by email, name or user id.</p></div></div>
      <form className="search-row" role="search">
        <label className="sr-only" htmlFor="q">Search users</label>
        <input className="input" id="q" name="q" defaultValue={p.q} placeholder="Email, name or id" />
        <select className="input" name="status" defaultValue={p.status ?? ''} aria-label="Status"><option value="">Any status</option><option value="ACTIVE">Active</option><option value="SUSPENDED">Suspended</option><option value="DELETED">Deleted</option></select>
        <button className="btn btn-primary" type="submit">Search</button>
      </form>
      <section className="panel">
        <div className="table-wrap"><table>
          <thead><tr><th>Email</th><th>Name</th><th>Status</th><th>Email confirmed</th><th>Joined</th></tr></thead>
          <tbody>{page.items.map((u) => (
            <tr key={u.id}>
              <td><a href={`/admin/users/${u.id}`}>{u.email}</a>{u.role !== 'USER' ? <span className="tag tag-marigold" style={{ marginLeft: 8 }}>{u.role.toLowerCase()}</span> : null}</td>
              <td>{u.name ?? '–'}</td>
              <td><span className={u.status === 'ACTIVE' ? 'tag tag-leaf' : u.status === 'SUSPENDED' ? 'tag tag-madder' : 'tag tag-plain'}>{u.status.toLowerCase()}</span></td>
              <td>{u.emailVerifiedAt ? 'Yes' : 'No'}</td><td>{when(u.createdAt)}</td>
            </tr>
          ))}</tbody>
        </table></div>
        {page.items.length === 0 ? <p className="panel-body muted">No users match.</p> : null}
        {page.nextCursor ? <div className="panel-body"><a className="btn btn-quiet" href={`/admin/users?${new URLSearchParams({ ...(p.q ? { q: p.q } : {}), cursor: page.nextCursor })}`}>More</a></div> : null}
      </section>
    </>
  );
}
