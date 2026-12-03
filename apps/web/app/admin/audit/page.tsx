import type { Metadata } from 'next';
import { api } from '@/lib/api';
import { when } from '@/lib/format';

export const metadata: Metadata = { title: 'Audit log' };

interface Entry { id: string; action: string; actor: string | null; targetType: string; targetId: string | null; reason: string | null; meta: unknown; createdAt: string }

export default async function AdminAudit({ searchParams }: { searchParams: Promise<{ action?: string; cursor?: string }> }) {
  const p = await searchParams;
  const q = new URLSearchParams({ action: p.action ?? 'admin.', ...(p.cursor ? { cursor: p.cursor } : {}) });
  const page = await api<{ items: Entry[]; nextCursor: string | null }>(`/v1/admin/audit-logs?${q}`);
  return (
    <>
      <div className="page-head"><div><h1 className="title">Audit log</h1><p>Every staff action, with who did it and why.</p></div></div>
      <form className="search-row" role="search">
        <label className="sr-only" htmlFor="action">Action starts with</label>
        <input className="input" id="action" name="action" defaultValue={p.action ?? 'admin.'} />
        <button className="btn btn-primary" type="submit">Filter</button>
      </form>
      <section className="panel">
        <div className="table-wrap"><table>
          <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Target</th><th>Reason</th></tr></thead>
          <tbody>{page.items.map((e) => (
            <tr key={e.id}><td>{when(e.createdAt)}</td><td>{e.actor ?? '–'}</td><td>{e.action}</td><td>{e.targetType}{e.targetId ? <> <a href={e.targetType === 'user' ? `/admin/users/${e.targetId}` : '#'} className="small">{e.targetId.slice(0, 8)}</a></> : null}</td><td>{e.reason ?? '–'}</td></tr>
          ))}</tbody>
        </table></div>
        {page.nextCursor ? <div className="panel-body"><a className="btn btn-quiet" href={`/admin/audit?${new URLSearchParams({ action: p.action ?? 'admin.', cursor: page.nextCursor })}`}>Older</a></div> : null}
      </section>
    </>
  );
}
