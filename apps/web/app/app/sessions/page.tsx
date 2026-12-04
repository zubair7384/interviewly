import type { Metadata } from 'next';
import { api } from '@/lib/api';
import { duration, STATUS_LABEL, when } from '@/lib/format';

export const metadata: Metadata = { title: 'History' };

interface Session { id: string; mode: string; company: string | null; role: string | null; status: string; billableSeconds: number; createdAt: string }

export default async function SessionsPage({ searchParams }: { searchParams: Promise<{ cursor?: string }> }) {
  const { cursor } = await searchParams;
  const page = await api<{ items: Session[]; nextCursor: string | null }>(`/v1/sessions?limit=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
  return (
    <>
      <div className="page-head"><div><h1 className="title">History</h1><p>Transcripts and answers are kept for 30 days unless you change it in settings.</p></div></div>
      <section className="panel">
        {page.items.length ? (
          <div className="table-wrap"><table>
            <thead><tr><th>Session</th><th>Type</th><th>When</th><th>Length</th><th>Status</th></tr></thead>
            <tbody>{page.items.map((s) => (
              <tr key={s.id}>
                <td><div className="strong"><a href={s.mode === 'MOCK' ? `/app/mock/${s.id}/report` : `/app/sessions/${s.id}`}>{[s.company, s.role].filter(Boolean).join(', ') || 'Untitled session'}</a></div></td>
                <td><span className={s.mode === 'LIVE' ? 'tag tag-indigo' : 'tag tag-plain'}>{s.mode === 'LIVE' ? 'Live' : 'Mock'}</span></td>
                <td>{when(s.createdAt)}</td><td>{duration(s.billableSeconds)}</td><td>{STATUS_LABEL[s.status] ?? s.status}</td>
              </tr>
            ))}</tbody>
          </table></div>
        ) : <p className="panel-body muted">No sessions yet.</p>}
        {page.nextCursor ? <div className="panel-body"><a className="btn btn-quiet" href={`/app/sessions?cursor=${page.nextCursor}`}>Older sessions</a></div> : null}
      </section>
    </>
  );
}
