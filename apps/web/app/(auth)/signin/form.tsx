'use client';
import { useState } from 'react';
import { signIn } from '@/app/actions';
import { ErrorAlert, Field, Submit, useForm } from '@/components/forms';

export function SignInForm({ next, notice }: { next: string; notice?: string }) {
  const [state, action] = useForm(signIn);
  // Controlled fields, so the email and password survive the second step when a two-factor code is needed.
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const needsCode = state?.code === 'MFA_REQUIRED' || state?.code === 'MFA_INVALID';
  return (
    <form className="form" action={action}>
      <div><h1 className="title">Sign in</h1><p className="muted" style={{ marginTop: 6 }}>Welcome back. Your sessions and resumes are where you left them.</p></div>
      {notice && !state?.error ? <div className="alert alert-ok" role="status">{notice}</div> : null}
      {state?.code !== 'MFA_REQUIRED' ? <ErrorAlert state={state} /> : null}
      <input type="hidden" name="next" value={next} />
      <Field label="Email" name="email" type="email" autoComplete="email" required state={state} value={email} onChange={(e) => setEmail(e.target.value)} />
      <Field label="Password" name="password" type="password" autoComplete="current-password" required state={state} value={password} onChange={(e) => setPassword(e.target.value)} />
      {needsCode ? <Field label="Code from your authenticator app" name="mfaCode" inputMode="numeric" pattern="\d{6}" maxLength={6} autoComplete="one-time-code" required autoFocus state={state} hint="6 digits. The code changes every 30 seconds." /> : null}
      <div className="row between"><span /><a href="/forgot-password" className="small">Forgot password?</a></div>
      <Submit className="btn btn-primary btn-lg btn-block" pendingText="Signing in…">Sign in</Submit>
      <p className="small muted">New here? <a href={`/signup${next !== '/app' ? `?next=${encodeURIComponent(next)}` : ''}`}>Create an account</a></p>
    </form>
  );
}
