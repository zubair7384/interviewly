'use client';
// Confirmation needs a button press, not just opening the link: email security scanners open links
// automatically and would otherwise use up the one-time token.
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { verifyEmail } from '@/app/actions';
import { ErrorAlert, Submit, useForm } from '@/components/forms';

function Verify() {
  const token = useSearchParams().get('token') ?? '';
  const [state, action] = useForm(verifyEmail);
  if (state?.ok) {
    return (
      <section className="form">
        <h1 className="title">Email confirmed</h1>
        <p className="muted">Your account is ready.</p>
        <a className="btn btn-primary btn-lg btn-block" href="/signin?verified=1">Sign in</a>
      </section>
    );
  }
  return (
    <form className="form" action={action}>
      <div><h1 className="title">Confirm your email</h1><p className="muted" style={{ marginTop: 6 }}>One click and your account is ready.</p></div>
      <ErrorAlert state={state} />
      <input type="hidden" name="token" value={token} />
      <Submit className="btn btn-primary btn-lg btn-block" pendingText="Confirming…">Confirm email</Submit>
    </form>
  );
}

export default function VerifyEmailPage() {
  return <Suspense><Verify /></Suspense>;
}
