'use client';
import { signUp } from '@/app/actions';
import { ErrorAlert, Field, Submit, useForm } from '@/components/forms';
import { Icon } from '@/components/icons';

export default function SignUpPage() {
  const [state, action] = useForm(signUp);
  if (state?.ok) {
    return (
      <section className="form" aria-live="polite">
        <span className="device-ic" style={{ background: 'var(--leaf-wash)', color: 'var(--leaf)' }}><Icon name="check" /></span>
        <h1 className="title">Check your email</h1>
        <p className="muted">We sent a confirmation link to <b>{state.message}</b>. It works for 24 hours.</p>
        <p className="small muted">Wrong address? <a href="/signup">Start again</a></p>
      </section>
    );
  }
  return (
    <form className="form" action={action}>
      <div><h1 className="title">Create your account</h1><p className="muted" style={{ marginTop: 6 }}>20 free minutes, no card needed.</p></div>
      <ErrorAlert state={state} />
      <Field label="Name" name="name" autoComplete="name" state={state} hint="Optional. Used in greetings only." />
      <Field label="Email" name="email" type="email" autoComplete="email" required state={state} />
      <Field label="Password" name="password" type="password" autoComplete="new-password" minLength={10} required state={state} hint="At least 10 characters. A short phrase works well." />
      <label className="check-native">
        <input type="checkbox" name="terms" required />
        <span>I agree to the <a href="/terms">terms</a> and <a href="/privacy">privacy policy</a>.</span>
      </label>
      <Submit className="btn btn-primary btn-lg btn-block" pendingText="Creating your account…">Create account</Submit>
      <p className="small muted">Already have an account? <a href="/signin">Sign in</a></p>
    </form>
  );
}
