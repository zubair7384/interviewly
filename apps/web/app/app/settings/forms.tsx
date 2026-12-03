'use client';
import { deleteAccount, updateProfile } from '@/app/actions';
import { ErrorAlert, Field, Submit, useForm } from '@/components/forms';

export function ProfileForm({ name, email, settings }: { name: string; email: string; settings: { answerStyle: string; customInstructions: string; retentionDays: number } }) {
  const [state, action] = useForm(updateProfile);
  return (
    <section className="panel" aria-labelledby="prof-h">
      <div className="panel-head"><h2 className="h3" id="prof-h">Profile and answers</h2></div>
      <form className="form panel-body" action={action}>
        <Field label="Name" name="name" defaultValue={name} state={state} maxLength={100} />
        <label className="field"><span>Email</span><input className="input" value={email} disabled readOnly /></label>
        <label className="field"><span>Answer style</span>
          <select className="input" name="answerStyle" defaultValue={settings.answerStyle}>
            <option value="concise">Concise, under 90 words</option>
            <option value="detailed">Detailed, under 160 words</option>
            <option value="star">STAR for behavioural questions</option>
          </select>
        </label>
        <label className="field"><span>Your instructions for answers</span>
          <textarea className="input textarea" name="customInstructions" rows={4} maxLength={2000} defaultValue={settings.customInstructions} placeholder="For example: I prefer simple words. Mention my AWS certification when relevant." />
          <small>Encrypted. Used in every live answer.</small>
        </label>
        <label className="field"><span>Keep transcripts for</span>
          <select className="input" name="retentionDays" defaultValue={String(settings.retentionDays)}>
            <option value="0">Do not keep</option><option value="7">7 days</option><option value="30">30 days</option><option value="90">90 days</option>
          </select>
        </label>
        <ErrorAlert state={state} />
        {state?.ok ? <div className="alert alert-ok" role="status">{state.message}</div> : null}
        <Submit pendingText="Saving…">Save changes</Submit>
      </form>
    </section>
  );
}

export function DeleteAccount() {
  const [state, action] = useForm(deleteAccount);
  return (
    <section className="panel danger-zone" aria-labelledby="del-h">
      <div className="panel-head"><h2 className="h3" id="del-h">Delete account</h2></div>
      <form className="form panel-body" action={action}>
        <p className="muted">Deletes your account, resumes, transcripts and answers. This cannot be undone.</p>
        <Field label='Type DELETE to confirm' name="confirm" state={state} autoComplete="off" />
        <ErrorAlert state={state} />
        <Submit className="btn btn-danger" pendingText="Deleting…">Delete my account</Submit>
      </form>
    </section>
  );
}
