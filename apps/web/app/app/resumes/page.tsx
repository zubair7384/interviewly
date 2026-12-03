import type { Metadata } from 'next';
import { api } from '@/lib/api';
import { DOC_STATUS, when } from '@/lib/format';
import { deleteDocument } from '@/app/actions';
import { AddDocument } from './add';

export const metadata: Metadata = { title: 'Resume and jobs' };

interface Doc { id: string; kind: 'RESUME' | 'JOB_DESCRIPTION'; title: string; status: string; createdAt: string }

export default async function ResumesPage() {
  const docs = (await api<{ items: Doc[] }>('/v1/documents')).items;
  const processing = docs.some((d) => d.status === 'PROCESSING');
  return (
    <>
      {processing ? <meta httpEquiv="refresh" content="3" /> : null}
      <div className="page-head"><div><h1 className="title">Resume and jobs</h1><p>Answers in the interview use these. Text is encrypted, and deleting removes it.</p></div></div>
      <div className="two-col">
        <AddDocument />
        <section className="panel" aria-labelledby="docs-h">
          <div className="panel-head"><h2 className="h3" id="docs-h">Your documents</h2></div>
          {docs.length ? (
            <ul className="doc-list">
              {docs.map((d) => {
                const [label, cls] = DOC_STATUS[d.status] ?? [d.status, 'tag-plain'];
                return (
                  <li key={d.id}>
                    <div><b>{d.title}</b><div className="small muted">{d.kind === 'RESUME' ? 'Resume' : 'Job description'} · added {when(d.createdAt)}</div></div>
                    <span className={`tag ${cls}`}>{label}</span>
                    <form action={deleteDocument}><input type="hidden" name="id" value={d.id} /><button className="btn btn-text" type="submit" aria-label={`Delete ${d.title}`}>Delete</button></form>
                  </li>
                );
              })}
            </ul>
          ) : <p className="panel-body muted">Nothing here yet. Add your resume first; the job description helps answers match the role.</p>}
        </section>
      </div>
    </>
  );
}
