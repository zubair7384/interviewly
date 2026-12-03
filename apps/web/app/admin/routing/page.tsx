import type { Metadata } from 'next';
import { api } from '@/lib/api';
import { AdminForm } from '../admin-form';

export const metadata: Metadata = { title: 'AI routing' };

interface Route { id: string; purpose: string; tier: string; priority: number; provider: string; model: string; enabled: boolean; configured: boolean; inputUsdPerM: string | null; outputUsdPerM: string | null; last24h: { requests: number; errorRate: number | null; avgTtftMs: number | null } }

export default async function AdminRouting() {
  const { items } = await api<{ items: Route[] }>('/v1/admin/ai-routes');
  return (
    <>
      <div className="page-head"><div><h1 className="title">AI routing</h1><p>Routes are tried in priority order; a route is skipped while its provider has no key. Changes apply within seconds.</p></div></div>
      <section className="panel">
        <ul className="doc-list">{items.map((r) => (
          <li key={r.id}>
            <div>
              <b>{r.purpose.toLowerCase().replace('_', ' ')} · {r.tier.toLowerCase()} · {r.provider}/{r.model}</b>
              {!r.configured ? <span className="tag tag-plain" style={{ marginLeft: 8 }}>no API key</span> : null}
              <div className="small muted">Price {r.inputUsdPerM ?? '?'} / {r.outputUsdPerM ?? '?'} USD per million tokens · last 24 h: {r.last24h.requests} requests{r.last24h.errorRate !== null ? `, ${(r.last24h.errorRate * 100).toFixed(0)}% errors` : ''}{r.last24h.avgTtftMs ? `, first token ${r.last24h.avgTtftMs} ms` : ''}</div>
            </div>
            <span />
            <AdminForm op="route" hidden={{ routeId: r.id }} submit="Save">
              <label className="check-native"><input type="checkbox" name="enabled" defaultChecked={r.enabled} /> <span>Enabled</span></label>
              <label className="field"><span>Priority</span><input className="input" name="priority" type="number" min="0" max="99" defaultValue={r.priority} /></label>
            </AdminForm>
          </li>
        ))}</ul>
      </section>
    </>
  );
}
