import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { api, ApiError } from '@/lib/api';
import { when } from '@/lib/format';

export const metadata: Metadata = { title: 'Mock interview report' };

interface Report {
  status: 'READY' | 'PENDING' | 'IN_PROGRESS';
  createdAt?: string; company?: string | null; role?: string | null;
  scores?: { overall: number | null; answered: number; total: number; perQuestion: { index: number; type: string; overall: number | null; scores: Record<string, number> | null }[] };
  strengths?: string[]; gaps?: string[];
  questions?: { index: number; question: string; answer: string; strengths: string[]; gaps: string[]; improvedAnswer: string; error?: string }[];
}
const LABEL: Record<string, string> = { relevance: 'Relevance', structure: 'Structure', specificity: 'Specific examples', clarity: 'Clarity' };

export default async function MockReport({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let r: Report;
  try { r = await api<Report>(`/v1/mock-sessions/${id}/report`); } catch (e) { if (e instanceof ApiError && (e.status === 404 || e.status === 400)) notFound(); throw e; }
  if (r.status !== 'READY') {
    return (
      <>
        <meta httpEquiv="refresh" content="2" />
        <div className="page-head"><div><p className="small"><a href="/app/mock">Mock interviews</a></p><h1 className="title">Scoring your answers</h1><p>{r.status === 'IN_PROGRESS' ? <>This interview is still open. <a href={`/app/mock/${id}`}>Go back to it</a>.</> : 'This takes a few seconds. The page updates by itself.'}</p></div></div>
      </>
    );
  }
  const s = r.scores!;
  return (
    <>
      <div className="page-head"><div><p className="small"><a href="/app/mock">Mock interviews</a></p><h1 className="title">{r.role || r.company || 'Practice interview'}: report</h1><p>{when(r.createdAt!)} · {s.answered} of {s.total} questions answered</p></div></div>
      <div className="figures">
        <div><small>Overall score</small><div className="num" data-testid="overall">{s.overall ?? '–'}</div><small>out of 100</small></div>
        <div><small>Strengths</small><ul className="plain-list small">{(r.strengths ?? []).slice(0, 3).map((x) => <li key={x}>{x}</li>)}</ul></div>
        <div><small>To work on</small><ul className="plain-list small">{(r.gaps ?? []).slice(0, 3).map((x) => <li key={x}>{x}</li>)}</ul></div>
      </div>
      {r.questions!.map((q) => {
        const p = s.perQuestion.find((x) => x.index === q.index);
        return (
          <section key={q.index} className="panel" aria-labelledby={`q${q.index}`}>
            <div className="panel-head"><h2 className="h3" id={`q${q.index}`}>{q.index + 1}. {q.question}</h2><span className="num">{p?.overall ?? '–'}</span></div>
            <div className="panel-body form">
              {p?.scores ? <div className="score-row">{Object.entries(p.scores).map(([k, v]) => <span key={k} className="tag tag-plain">{LABEL[k] ?? k}: {v} of 5</span>)}</div> : null}
              <div><b className="small">Your answer</b><p className={q.answer ? '' : 'muted'}>{q.answer || 'No answer was recorded.'}</p></div>
              {q.error ? <p className="muted">{q.error}</p> : null}
              {q.strengths.length ? <div><b className="small">What worked</b><ul className="bullets">{q.strengths.map((x) => <li key={x}>{x}</li>)}</ul></div> : null}
              {q.gaps.length ? <div><b className="small">To improve</b><ul className="bullets">{q.gaps.map((x) => <li key={x}>{x}</li>)}</ul></div> : null}
              {q.improvedAnswer ? <div className="t-answer"><span className="small muted">A stronger answer</span><p>{q.improvedAnswer}</p></div> : null}
            </div>
          </section>
        );
      })}
      <p><a className="btn btn-primary" href="/app/mock">Practise again</a></p>
    </>
  );
}
