'use client';
import { cancelPlan, requestRefund } from '@/app/actions';
import { ErrorAlert, Submit, useForm } from '@/components/forms';

export function CancelPlan() {
  const [state, action] = useForm(cancelPlan);
  return (
    <form action={action} className="form">
      <ErrorAlert state={state} />
      {state?.ok ? <div className="alert alert-ok" role="status">{state.message}</div> : <Submit className="btn btn-quiet" pendingText="Canceling…">Cancel plan</Submit>}
    </form>
  );
}

export function RefundButton({ paymentId }: { paymentId: string }) {
  const [state, action] = useForm(requestRefund);
  if (state?.ok) return <span className="small">{state.message}</span>;
  return (
    <form action={action}>
      <input type="hidden" name="paymentId" value={paymentId} />
      {state?.error ? <span className="small field-error">{state.error} </span> : null}
      <Submit className="btn btn-text" pendingText="Requesting…">Request refund</Submit>
    </form>
  );
}
