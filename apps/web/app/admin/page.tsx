import { api } from '@/lib/api';
import { rupees } from '@/lib/format';

interface Overview { desktopSessions7d: number; crashedSessions7d: number; crashFreeRate7d: number | null; mrrMinor: number; activeSubscribers: number; pastDue: number; trialUsers: number; conversion: number; liveSessionsNow: number; aiCostTodayUsd: number; aiRequestsToday: number; medianAnswerTtftMs: number | null }
interface Costs { daily: { date: string; aiCostUsd: number; interviewHours: number; costPerHourUsd: number | null }[]; byModel: { provider: string; model: string; requests: number; costUsd: number; avgTtftMs: number | null }[]; topUsers: { userId: string; email: string | null; costUsd: number }[]; note: string }

const usd = (n: number) => `$${n.toFixed(n < 1 ? 4 : 2)}`;

export default async function AdminOverview() {
  const [o, c] = await Promise.all([api<Overview>('/v1/admin/metrics/overview'), api<Costs>('/v1/admin/metrics/costs?days=14')]);
  return (
    <>
      <div className="page-head"><div><h1 className="title">Overview</h1><p>Today, in Pakistan rupees and US dollars.</p></div></div>
      <div className="figures">
        <div><small>Monthly recurring revenue</small><div className="num">{rupees(o.mrrMinor)}</div><small>{o.activeSubscribers} active, {o.pastDue} past due</small></div>
        <div><small>Trial accounts</small><div className="num">{o.trialUsers}</div><small>{(o.conversion * 100).toFixed(1)}% have paid</small></div>
        <div><small>Live sessions now</small><div className="num">{o.liveSessionsNow}</div><small>on this API instance</small></div>
        <div><small>Crash-free sessions, 7 days</small><div className="num">{o.crashFreeRate7d === null ? '–' : `${(o.crashFreeRate7d * 100).toFixed(1)}%`}</div><small>{o.crashedSessions7d} of {o.desktopSessions7d} desktop sessions had a crash; target 99%</small></div>
        <div><small>AI cost today</small><div className="num">{usd(o.aiCostTodayUsd)}</div><small>{o.aiRequestsToday} requests; median first token {o.medianAnswerTtftMs ?? '–'} ms</small></div>
      </div>
      <section className="panel" aria-labelledby="cost-h">
        <div className="panel-head"><h2 className="h3" id="cost-h">Cost per interview hour, last 14 days</h2><span className="small muted">{c.note}</span></div>
        <div className="table-wrap"><table>
          <thead><tr><th>Day</th><th>AI cost</th><th>Interview hours</th><th>Cost per hour</th></tr></thead>
          <tbody>{c.daily.map((d) => <tr key={d.date}><td>{d.date}</td><td>{usd(d.aiCostUsd)}</td><td>{d.interviewHours}</td><td>{d.costPerHourUsd === null ? '–' : usd(d.costPerHourUsd)}</td></tr>)}</tbody>
        </table></div>
      </section>
      <div className="two-col">
        <section className="panel" aria-labelledby="model-h">
          <div className="panel-head"><h2 className="h3" id="model-h">By model</h2></div>
          <div className="table-wrap"><table><thead><tr><th>Model</th><th>Requests</th><th>Cost</th><th>Avg first token</th></tr></thead>
            <tbody>{c.byModel.map((m) => <tr key={`${m.provider}/${m.model}`}><td>{m.provider}/{m.model}</td><td>{m.requests}</td><td>{usd(m.costUsd)}</td><td>{m.avgTtftMs ?? '–'} ms</td></tr>)}</tbody></table></div>
        </section>
        <section className="panel" aria-labelledby="top-h">
          <div className="panel-head"><h2 className="h3" id="top-h">Top users by AI cost</h2></div>
          <div className="table-wrap"><table><thead><tr><th>User</th><th>Cost</th></tr></thead>
            <tbody>{c.topUsers.map((u) => <tr key={u.userId}><td><a href={`/admin/users/${u.userId}`}>{u.email ?? u.userId}</a></td><td>{usd(u.costUsd)}</td></tr>)}</tbody></table></div>
        </section>
      </div>
    </>
  );
}
