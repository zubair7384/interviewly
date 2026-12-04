'use client';
import { startMock } from '@/app/actions';
import { ErrorAlert, Submit, useForm } from '@/components/forms';

export function StartMock({ resumes, jobs, disabled }: { resumes: { id: string; title: string }[]; jobs: { id: string; title: string }[]; disabled: boolean }) {
  const [state, action] = useForm(startMock);
  return (
    <section className="panel" aria-labelledby="start-h">
      <div className="panel-head"><h2 className="h3" id="start-h">Start a mock interview</h2></div>
      <form className="form panel-body" action={action}>
        <label className="field"><span>Focus</span>
          <select className="input" name="focus" defaultValue="mixed">
            <option value="mixed">Mixed</option><option value="behavioral">Behavioural</option><option value="technical">Technical</option><option value="system_design">System design</option>
          </select>
        </label>
        <label className="field"><span>Questions</span>
          <select className="input" name="count" defaultValue="5">{[3, 4, 5, 6, 8].map((n) => <option key={n} value={n}>{n}</option>)}</select>
        </label>
        <label className="field"><span>Resume</span>
          <select className="input" name="resumeId" defaultValue={resumes[0]?.id ?? ''}><option value="">None</option>{resumes.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}</select>
        </label>
        <label className="field"><span>Job description</span>
          <select className="input" name="jobId" defaultValue={jobs[0]?.id ?? ''}><option value="">None</option>{jobs.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}</select>
        </label>
        <label className="field"><span>Role</span><input className="input" name="role" placeholder="Optional, for example Backend engineer" maxLength={120} /></label>
        <ErrorAlert state={state} />
        {disabled ? <p className="small muted">No mock interviews left. <a href="/app/billing">Plans and hour packs include more.</a></p> : null}
        <Submit pendingText="Writing your questions…">Start mock interview</Submit>
      </form>
    </section>
  );
}
