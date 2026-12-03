'use client';
import { signIn } from '@/app/actions';
import { ErrorAlert, Field, Submit, useForm } from '@/components/forms';

export function SignInForm({ next, notice }: { next: string; notice?: string }) {
  const [state, action] = useForm(signIn);
  return (
    <form className="form" action={action}>
      <div><h1 className="title">Sign in</h1><p className="muted" style={{ marginTop: 6 }}>Welcome back. Your sessions and resumes are where you left them.</p></div>
      {notice && !state?.error ? <div className="alert alert-ok" role="status">{notice}</div> : null}
      <ErrorAlert state={state} />
      <input type="hidden" name="next" value={next} />
      <Field label="Email" name="email" type="email" autoComplete="email" required state={state} />
      <Field label="Password" name="password" type="password" autoComplete="current-password" required state={state} />
      <div className="row between"><span /><a href="/forgot-password" className="small">Forgot password?</a></div>
      <Submit className="btn btn-primary btn-lg btn-block" pendingText="Signing in…">Sign in</Submit>
      <p className="small muted">New here? <a href={`/signup${next !== '/app' ? `?next=${encodeURIComponent(next)}` : ''}`}>Create an account</a></p>
    </form>
  );
}
