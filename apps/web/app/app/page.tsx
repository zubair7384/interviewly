import type { Metadata } from 'next';
import { api, currentUser } from '@/lib/api';
import { duration, hours, STATUS_LABEL, when } from '@/lib/format';
import { Icon } from '@/components/icons';

export const metadata: Metadata = { title: 'Home' };

interface Session { id: string; mode: string; company: string | null; role: string | null; status: string; billableSeconds: number; createdAt: string }
interface Doc { id: string; kind: string; status: string }
interface Device { id: string }

export default async function Dashboard() {
  const [user, sessions, docs, devices, billing] = await Promise.all([
    currentUser(),
    api<{ items: Session[] }>('/v1/sessions?limit=5'),
    api<{ items: Doc[] }>('/v1/documents'),
    api<Device[]>('/v1/me/devices').catch(() => [] as Device[]),
    api<{ balanceSeconds: number }>('/v1/billing/summary').catch(() => null),
  ]);
  const hasResume = docs.items.some((d) => d.kind === 'RESUME' && d.status === 'READY');
  const hasJob = docs.items.some((d) => d.kind === 'JOB_DESCRIPTION' && d.status === 'READY');
  const hasDevice = devices.length > 0;
  const hasSession = sessions.items.length > 0;
  const steps = [
    { done: hasResume, title: 'Add your resume', sub: 'Answers use your real experience', href: '/app/resumes' },
    { done: hasJob, title: 'Add the job description', sub: 'Answers match what the role asks for', href: '/app/resumes' },
    { done: hasDevice, title: 'Install the desktop app and sign in', sub: 'Windows 10 or 11, or macOS', href: '/download' },
    { done: hasSession, title: 'Run a test session', sub: 'Check audio and the screen-share test before the real call', href: '/download' },
  ];
  const first = user?.name?.split(' ')[0];
  const remaining = steps.filter((s) => !s.done).length;
  return (
    <>
      <div className="page-head">
        <div><h1 className="title">{first ? `Welcome, ${first}` : 'Welcome'}</h1><p>{remaining ? `${remaining} of 4 setup steps left before your interview.` : 'You are ready. Good luck in the interview.'}</p></div>
        <a className="btn btn-quiet" href="/download"><Icon name="download" />Desktop app</a>
      </div>
      {billing ? <p className="small"><a href="/app/billing">{hours(billing.balanceSeconds)} of live time left</a></p> : null}

      <section className="panel" style={{ marginBottom: 20 }} aria-labelledby="setup-h">
        <div className="panel-head"><h2 className="h3" id="setup-h">Get ready</h2></div>
        <ul className="checklist">
          {steps.map((s) => (
            <li key={s.title} data-done={s.done}>
              <span className={s.done ? 'tick on' : 'tick'}>{s.done ? <Icon name="check" small /> : null}</span>
              <div><b>{s.done ? s.title : <a href={s.href}>{s.title}</a>}</b><div className="small muted">{s.sub}</div></div>
              <span className="sr-only">{s.done ? 'Done' : 'Not done yet'}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel">
        <div className="panel-head"><h2 className="h3">Recent sessions</h2><a href="/app/sessions" className="small">See all history</a></div>
        {sessions.items.length ? (
          <div className="table-wrap"><table>
            <thead><tr><th>Session</th><th>Type</th><th>When</th><th>Length</th><th>Status</th></tr></thead>
            <tbody>{sessions.items.map((s) => (
              <tr key={s.id}>
                <td><div className="strong"><a href={`/app/sessions/${s.id}`}>{[s.company, s.role].filter(Boolean).join(', ') || 'Untitled session'}</a></div></td>
                <td><span className={s.mode === 'LIVE' ? 'tag tag-indigo' : 'tag tag-plain'}>{s.mode === 'LIVE' ? 'Live' : 'Mock'}</span></td>
                <td>{when(s.createdAt)}</td><td>{duration(s.billableSeconds)}</td><td>{STATUS_LABEL[s.status] ?? s.status}</td>
              </tr>
            ))}</tbody>
          </table></div>
        ) : <p className="panel-body muted">No sessions yet. Start one from the desktop app; it will show up here with its transcript.</p>}
      </section>
    </>
  );
}
