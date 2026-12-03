'use client';
// Small client helpers for forms backed by server actions.
import { useActionState, useEffect, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import type { FormState } from '@/app/actions';
import { Icon } from './icons';

export function Submit({ children, className = 'btn btn-primary', pendingText }: { children: ReactNode; className?: string; pendingText?: string }) {
  const { pending } = useFormStatus();
  return <button className={className} type="submit" disabled={pending} aria-disabled={pending}>{pending ? pendingText ?? 'Working…' : children}</button>;
}

export function ErrorAlert({ state }: { state: FormState }) {
  if (!state?.error) return null;
  return <div className="alert alert-error" role="alert"><Icon name="alert" /><span>{state.error}</span></div>;
}

export function Field({ label, name, type = 'text', state, hint, ...rest }: { label: string; name: string; type?: string; state: FormState; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const err = state?.fields?.[name];
  return (
    <label className="field">
      <span>{label}</span>
      <input className={err ? 'input input-error' : 'input'} name={name} type={type} aria-invalid={Boolean(err)} {...rest} />
      {err ? <small className="field-error">{err}</small> : hint ? <small>{hint}</small> : null}
    </label>
  );
}

/** Wraps useActionState for forms that only need the returned state. */
export function useForm(action: (s: FormState, f: FormData) => Promise<FormState>) {
  return useActionState(action, null);
}

/** Navigates to the interviewly:// link returned by the desktop approval action. */
export function OpenApp({ href }: { href: string }) {
  useEffect(() => { window.location.href = href; }, [href]);
  return <a className="btn btn-primary btn-lg" href={href}>Open Interviewly</a>;
}
