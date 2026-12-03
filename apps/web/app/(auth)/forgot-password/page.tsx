'use client';
import { forgotPassword } from '@/app/actions';
import { ErrorAlert, Field, Submit, useForm } from '@/components/forms';

export default function ForgotPasswordPage() {
  const [state, action] = useForm(forgotPassword);
  if (state?.ok) {
    return (
      <section className="form">
        <h1 className="title">Check your email</h1>
        <p className="muted">If <b>{state.message}</b> has an account, a reset link is on its way. It works for 30 minutes.</p>
        <a className="btn btn-quiet" href="/signin">Back to sign in</a>
      </section>
    );
  }
  return (
    <form className="form" action={action}>
      <div><h1 className="title">Reset your password</h1><p className="muted" style={{ marginTop: 6 }}>We will email you a link that works for 30 minutes.</p></div>
      <ErrorAlert state={state} />
      <Field label="Email" name="email" type="email" autoComplete="email" required state={state} />
      <Submit className="btn btn-primary btn-lg btn-block" pendingText="Sending…">Send reset link</Submit>
      <p className="small muted"><a href="/signin">Back to sign in</a></p>
    </form>
  );
}
