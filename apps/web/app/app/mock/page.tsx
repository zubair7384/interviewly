import type { Metadata } from 'next';
import { api } from '@/lib/api';
import { when } from '@/lib/format';
import { StartMock } from './start';

export const metadata: Metadata = { title: 'Mock interviews' };

interface Doc { id: string; kind: string; title: string; status: string }
interface Session { id: string; mode: string; company: string | null; role: string | null; status: string; createdAt: string }

export default async function MockPage() {
  const [allowance, docs, sessions] = await Promise.all([
    api<{ limit: number; used: number; remaining: number }>('/v1/mock-sessions/allowance'),
    api<{ items: Doc[] }>('/v1/documents'),
    api<{ items: Session[] }>('/v1/sessions?limit=50'),
  ]);
  const ready = docs.items.filter((d) => d.status === 'READY');
  const mocks = sessions.items.filter((s) => s.mode === 'MOCK');
  return (
    <>
      <div className="page-head"><div><h1 className="title">Mock interviews</h1><p>Answer out loud. You get a score and a stronger version of each answer.</p></div></div>
      <div className="figures"><div><small>Mock interviews left</small><div className="num">{allowance.remaining}</div><small>{allowance.used} of {allowance.limit} used</small></div></div>
      <div className="two-col">
        <StartMock resumes={ready.filter((d) => d.kind === 'RESUME')} jobs={ready.filter((d) => d.kind === 'JOB_DESCRIPTION')} disabled={allowance.remaining <= 0} />
        <section className="panel" aria-labelledby="past-h">
          <div className="panel-head"><h2 className="h3" id="past-h">Past mock interviews</h2></div>
          {mocks.length ? <ul className="doc-list">{mocks.map((s) => (
            <li key={s.id}><div><b><a href={`/app/mock/${s.id}/report`}>{s.role || s.company || 'Practice interview'}</a></b><div className="small muted">{when(s.createdAt)}</div></div><span /><a className="btn btn-text" href={`/app/mock/${s.id}/report`}>Report</a></li>
          ))}</ul> : <p className="panel-body muted">None yet.</p>}
        </section>
      </div>
    </>
  );
}
