import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { api, ApiError } from '@/lib/api';
import { Room } from './room';

export const metadata: Metadata = { title: 'Mock interview' };

export default async function MockRoom({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let m: { session: { id: string; status: string; role: string | null; company: string | null }; questions: { text: string; type: string }[] };
  try { m = await api(`/v1/mock-sessions/${id}`); } catch (e) { if (e instanceof ApiError && (e.status === 404 || e.status === 400)) notFound(); throw e; }
  if (m.session.status === 'ENDED' || m.session.status === 'FAILED') redirect(`/app/mock/${id}/report`);
  return (
    <>
      <div className="page-head"><div><p className="small"><a href="/app/mock">Mock interviews</a></p><h1 className="title">{m.session.role || m.session.company || 'Practice interview'}</h1><p>Answer each question out loud, as you would in the real interview. Press Next when you are done.</p></div></div>
      <Room id={id} questions={m.questions} />
    </>
  );
}
