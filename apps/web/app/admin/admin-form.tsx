'use client';
// A small form for one admin action: hidden fields, optional inputs, a required reason, and the result.
import type { ReactNode } from 'react';
import { adminDo } from './actions';
import { ErrorAlert, Submit, useForm } from '@/components/forms';

export function AdminForm({ op, hidden = {}, children, submit, danger, render }: {
  op: string; hidden?: Record<string, string>; children?: ReactNode; submit: string; danger?: boolean;
  render?: (data: any) => ReactNode;
}) {
  const [state, action] = useForm(adminDo);
  return (
    <form className="admin-form" action={action}>
      <input type="hidden" name="op" value={op} />
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <label className="field reason"><span>Reason</span><input className="input" name="reason" placeholder="Ticket number or short note" minLength={5} maxLength={500} required /></label>
      <ErrorAlert state={state} />
      {state?.ok ? <div className="alert alert-ok" role="status">{state.message}</div> : null}
      <Submit className={danger ? 'btn btn-danger btn-sm' : 'btn btn-quiet btn-sm'} pendingText="Working…">{submit}</Submit>
      {state?.ok && render && state.data ? render(state.data) : null}
    </form>
  );
}
