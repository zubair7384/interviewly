'use client';
import { useState } from 'react';
import { AdminForm } from '../../admin-form';

export function TranscriptViewer({ sessionId }: { sessionId: string }) {
  const [open, setOpen] = useState(false);
  if (!open) return <button className="btn btn-text" type="button" onClick={() => setOpen(true)}>Open transcript…</button>;
  return (
    <AdminForm op="transcript" hidden={{ sessionId }} submit="Open transcript" render={(data: { items: { seq: number; speaker: string; text: string }[]; answers: { id: string; text: string; status: string }[] }) => (
      <div className="admin-transcript">
        <ol>{data.items.map((u) => <li key={u.seq}><b>{u.speaker === 'INTERVIEWER' ? 'Interviewer' : 'Candidate'}:</b> {u.text}</li>)}</ol>
        {data.answers.length ? <><h3 className="h3">Suggested answers</h3><ol>{data.answers.map((a) => <li key={a.id}>{a.status.toLowerCase()}: {a.text}</li>)}</ol></> : null}
      </div>
    )} />
  );
}
