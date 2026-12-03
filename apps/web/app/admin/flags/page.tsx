import type { Metadata } from 'next';
import { api } from '@/lib/api';
import { AdminForm } from '../admin-form';

export const metadata: Metadata = { title: 'Feature flags' };

const HELP: Record<string, string> = {
  'ai.answers_enabled': 'Kill switch: turns off every suggested answer in live sessions.',
  'ai.auto_answer': 'Answer automatically when a question is detected. Manual "answer now" still works when off.',
  'signup.open': 'New accounts can sign up.',
  'notice.banner': 'A notice shown in the web and desktop apps. Leave empty for none.',
};

export default async function AdminFlags() {
  const { items } = await api<{ items: { key: string; value: unknown; default: unknown }[] }>('/v1/admin/flags');
  return (
    <>
      <div className="page-head"><div><h1 className="title">Feature flags</h1><p>Take effect within 10 seconds, without a release.</p></div></div>
      <section className="panel">
        <ul className="doc-list">{items.map((f) => {
          const kind = typeof f.default;
          return (
            <li key={f.key}>
              <div><b>{f.key}</b><div className="small muted">{HELP[f.key] ?? ''} Now: {String(f.value) || '(empty)'}{f.value !== f.default ? ' (changed)' : ''}</div></div>
              <span />
              <AdminForm op="flag" hidden={{ key: f.key, kind }} submit="Save">
                {kind === 'boolean'
                  ? <label className="field"><span>Value</span><select className="input" name="value" defaultValue={String(f.value)}><option value="true">On</option><option value="false">Off</option></select></label>
                  : <label className="field"><span>Value</span><input className="input" name="value" defaultValue={String(f.value)} /></label>}
              </AdminForm>
            </li>
          );
        })}</ul>
      </section>
    </>
  );
}
