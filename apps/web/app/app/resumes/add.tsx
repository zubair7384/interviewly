'use client';
import { useRef, useState, useEffect } from 'react';
import { addDocument } from '@/app/actions';
import { ErrorAlert, Submit, useForm } from '@/components/forms';

export function AddDocument() {
  const [state, action] = useForm(addDocument);
  const [mode, setMode] = useState<'file' | 'paste'>('file');
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok) form.current?.reset(); }, [state]);
  return (
    <section className="panel" aria-labelledby="add-h">
      <div className="panel-head"><h2 className="h3" id="add-h">Add a document</h2></div>
      <form ref={form} className="form panel-body" action={action}>
        <fieldset className="kind-choice">
          <legend className="sr-only">Document type</legend>
          <label><input type="radio" name="kind" value="RESUME" defaultChecked /> <span>Resume</span></label>
          <label><input type="radio" name="kind" value="JOB_DESCRIPTION" /> <span>Job description</span></label>
        </fieldset>
        <label className="field"><span>Title</span><input className="input" name="title" placeholder="For example: Resume 2026, or Acme backend role" maxLength={120} /></label>
        <div className="tabs" role="tablist" aria-label="How to add it">
          <button type="button" role="tab" aria-selected={mode === 'file'} onClick={() => setMode('file')}>Upload a file</button>
          <button type="button" role="tab" aria-selected={mode === 'paste'} onClick={() => setMode('paste')}>Paste text</button>
        </div>
        {mode === 'file' ? (
          <label className="field"><span>File</span><input className="input file" type="file" name="file" accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" /><small>PDF, Word (.docx) or text, up to 5 MB. Scanned PDFs need to be pasted as text.</small></label>
        ) : (
          <label className="field"><span>Text</span><textarea className="input textarea" name="text" rows={10} maxLength={40000} placeholder="Paste the full text here" /></label>
        )}
        <ErrorAlert state={state} />
        {state?.ok ? <div className="alert alert-ok" role="status">{state.message}</div> : null}
        <Submit pendingText="Adding…">Add document</Submit>
      </form>
    </section>
  );
}
