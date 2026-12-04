'use client';
import { deleteAccount, mfaEnable, mfaSetup, updateProfile } from '@/app/actions';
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
        <p className="muted">Deletes your account, resumes, transcripts and answers now. Payment records are kept, without your name or email, because the law requires them. This cannot be undone.</p>
        <p className="small"><a href="/app/settings/export" download>Download my data first</a> (a JSON file with everything we hold about you).</p>
        <Field label='Type DELETE to confirm' name="confirm" state={state} autoComplete="off" />
        <ErrorAlert state={state} />
        <Submit className="btn btn-danger" pendingText="Deleting…">Delete my account</Submit>
      </form>
    </section>
  );
}

export function TwoFactor({ enabled }: { enabled: boolean }) {
  const [setup, start] = useForm(mfaSetup);
  const [state, enable] = useForm(mfaEnable);
  const secret: string | undefined = setup?.data?.secret ?? state?.data?.secret;
  return (
    <section className="panel" aria-labelledby="mfa-h">
      <div className="panel-head"><h2 className="h3" id="mfa-h">Two-factor sign-in</h2><span className={enabled || state?.ok ? 'tag tag-leaf' : 'tag tag-plain'}>{enabled || state?.ok ? 'On' : 'Off'}</span></div>
      <div className="panel-body form">
        {enabled || state?.ok ? <p className="muted">{state?.message ?? 'You enter a code from your authenticator app when you sign in.'}</p> : secret ? (
          <form className="form" action={enable}>
            <p>Add this key to an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password), then enter the code it shows.</p>
            <p className="mfa-secret" aria-label="Setup key">{secret.match(/.{1,4}/g)!.join(' ')}</p>
            <input type="hidden" name="secret" value={secret} />
            <label className="field"><span>Code</span><input className="input" name="code" inputMode="numeric" pattern="\d{6}" maxLength={6} autoComplete="one-time-code" required /></label>
            <ErrorAlert state={state} />
            <Submit pendingText="Checking…">Turn on</Submit>
          </form>
        ) : (
          <form action={start} className="form">
            <p className="muted">Protects your account with a code from your phone. Required for staff accounts.</p>
            <ErrorAlert state={setup} />
            <Submit className="btn btn-quiet" pendingText="Preparing…">Set up two-factor sign-in</Submit>
          </form>
        )}
      </div>
    </section>
  );
}
