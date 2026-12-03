'use client';
import { approveDesktop } from '@/app/actions';
import { ErrorAlert, OpenApp, Submit, useForm } from '@/components/forms';

export function ApproveForm({ email, emailVerified, params }: { email: string; emailVerified: boolean; params: Record<string, string> }) {
  const [state, action] = useForm(approveDesktop);
  if (state?.redirectTo) {
    return (
      <>
        <h1 className="title">You are signed in</h1>
        <p className="muted">Return to the Interviewly app. If it did not open, use the button.</p>
        <OpenApp href={state.redirectTo} />
      </>
    );
  }
  const device = params.label || (params.platform === 'MACOS' ? 'a Mac' : 'a Windows computer');
  return (
    <form className="form" action={action}>
      <h1 className="title">Sign in to the desktop app?</h1>
      <p className="muted">Interviewly on <b>{device}</b>{params.appVersion ? ` (version ${params.appVersion})` : ''} wants to use your account <b>{email}</b>.</p>
      {!emailVerified ? <div className="alert alert-error" role="alert"><span>Confirm your email first. Check your inbox for the link.</span></div> : null}
      <ErrorAlert state={state} />
      {Object.entries(params).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <Submit className="btn btn-primary btn-lg btn-block" pendingText="Signing in…">Sign in on this computer</Submit>
      <p className="small muted">Did not start this? Close this page. Nothing happens unless you press the button.</p>
    </form>
  );
}
