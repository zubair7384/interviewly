'use client';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { resetPassword } from '@/app/actions';
import { ErrorAlert, Field, Submit, useForm } from '@/components/forms';

function Reset() {
  const token = useSearchParams().get('token') ?? '';
  const [state, action] = useForm(resetPassword);
  if (state?.ok) {
    return (
      <section className="form">
        <h1 className="title">Password changed</h1>
        <p className="muted">You were signed out on all devices. Sign in with the new password.</p>
        <a className="btn btn-primary btn-lg btn-block" href="/signin?reset=1">Sign in</a>
      </section>
    );
  }
  return (
    <form className="form" action={action}>
      <div><h1 className="title">Choose a new password</h1></div>
      <ErrorAlert state={state} />
      <input type="hidden" name="token" value={token} />
      <Field label="New password" name="password" type="password" autoComplete="new-password" minLength={10} required state={state} hint="At least 10 characters." />
      <Submit className="btn btn-primary btn-lg btn-block" pendingText="Saving…">Save password</Submit>
    </form>
  );
}

export default function ResetPasswordPage() {
  return <Suspense><Reset /></Suspense>;
}
