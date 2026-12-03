import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { api, ApiError } from '@/lib/api';
import { duration, STATUS_LABEL, when } from '@/lib/format';

export const metadata: Metadata = { title: 'Session' };

interface Session { id: string; company: string | null; role: string | null; status: string; billableSeconds: number; createdAt: string; mode: string }
interface Utterance { seq: number; speaker: 'INTERVIEWER' | 'CANDIDATE'; text: string; startedMs: number; isQuestion: boolean }
interface Answer { id: string; utteranceSeq: number | null; status: string; text: string; ttftMs: number | null }

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const clock = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let session: Session, t: { items: Utterance[]; answers: Answer[] };
  try {
    [session, t] = await Promise.all([api<Session>(`/v1/sessions/${id}`), api(`/v1/sessions/${id}/transcript`)]);
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) notFound();
    throw e;
  }
  const answersBySeq = new Map<number, Answer[]>();
  for (const a of t.answers) if (a.utteranceSeq !== null && a.status === 'DONE') answersBySeq.set(a.utteranceSeq, [...(answersBySeq.get(a.utteranceSeq) ?? []), a]);
  const typed = t.answers.filter((a) => a.utteranceSeq === null && a.status === 'DONE');
  return (
    <>
      <div className="page-head">
        <div>
          <p className="small"><a href="/app/sessions">History</a></p>
          <h1 className="title">{[session.company, session.role].filter(Boolean).join(', ') || 'Untitled session'}</h1>
          <p>{when(session.createdAt)} · {duration(session.billableSeconds)} · {STATUS_LABEL[session.status] ?? session.status}</p>
        </div>
      </div>
      <section className="panel">
        <div className="panel-head"><h2 className="h3">Transcript</h2><span className="small muted">{plural(t.items.length, 'line')}, {plural(t.answers.filter((a) => a.status === 'DONE').length, 'suggested answer')}</span></div>
        {t.items.length ? (
          <ol className="transcript">
            {t.items.map((u) => (
              <li key={u.seq} data-speaker={u.speaker}>
                <span className="t-time">{clock(u.startedMs)}</span>
                <div>
                  <span className="t-who">{u.speaker === 'INTERVIEWER' ? 'Interviewer' : 'You'}{u.isQuestion ? <span className="tag tag-indigo" style={{ marginLeft: 8 }}>Question</span> : null}</span>
                  <p>{u.text}</p>
                  {(answersBySeq.get(u.seq) ?? []).map((a) => <div key={a.id} className="t-answer"><span className="small muted">Suggested answer</span><p>{a.text}</p></div>)}
                </div>
              </li>
            ))}
          </ol>
        ) : <p className="panel-body muted">No speech was transcribed in this session.</p>}
        {typed.length ? <div className="panel-body">{typed.map((a) => <div key={a.id} className="t-answer"><span className="small muted">Answer to a typed question</span><p>{a.text}</p></div>)}</div> : null}
      </section>
    </>
  );
}
