import type { Metadata } from 'next';
import { api } from '@/lib/api';
import { when } from '@/lib/format';
import { AdminForm } from '../admin-form';

export const metadata: Metadata = { title: 'Releases' };

interface Release { id: string; platform: string; arch: string; version: string; channel: string; minSupported: string; url: string; rolloutPercent: number; createdAt: string }

export default async function AdminReleases() {
  const { items } = await api<{ items: Release[] }>('/v1/admin/releases');
  return (
    <>
      <div className="page-head"><div><h1 className="title">Releases</h1><p>Desktop builds offered by the updater. Raise the rollout in steps; set the minimum version to force an update.</p></div></div>
      <div className="two-col">
        <section className="panel" aria-labelledby="add-h">
          <div className="panel-head"><h2 className="h3" id="add-h">Add a build</h2></div>
          <div className="panel-body">
            <AdminForm op="createRelease" submit="Add build">
              <label className="field"><span>Platform</span><select className="input" name="platform"><option value="WINDOWS">Windows</option><option value="MACOS">macOS</option></select></label>
              <label className="field"><span>Architecture</span><select className="input" name="arch"><option value="x64">x64</option><option value="arm64">arm64</option></select></label>
              <label className="field"><span>Channel</span><select className="input" name="channel"><option value="BETA">Beta</option><option value="STABLE">Stable</option></select></label>
              <label className="field"><span>Version</span><input className="input" name="version" placeholder="0.2.0" pattern="\d+\.\d+\.\d+" required /></label>
              <label className="field"><span>Minimum supported version</span><input className="input" name="minSupported" placeholder="0.1.0" pattern="\d+\.\d+\.\d+" required /></label>
              <label className="field"><span>Download URL (https)</span><input className="input" name="url" type="url" required /></label>
              <label className="field"><span>SHA-256</span><input className="input" name="sha256" pattern="[0-9a-f]{64}" required /></label>
              <label className="field"><span>Rollout %</span><input className="input" name="rolloutPercent" type="number" min="0" max="100" defaultValue="10" /></label>
            </AdminForm>
          </div>
        </section>
        <section className="panel" aria-labelledby="rel-h">
          <div className="panel-head"><h2 className="h3" id="rel-h">Builds</h2></div>
          {items.length ? <ul className="doc-list">{items.map((r) => (
            <li key={r.id}>
              <div><b>{r.version}</b> <span className="tag tag-plain">{r.platform.toLowerCase()} {r.arch} {r.channel.toLowerCase()}</span><div className="small muted">{r.rolloutPercent}% of installs · minimum {r.minSupported} · {when(r.createdAt)}</div></div>
              <span />
              <AdminForm op="rollout" hidden={{ releaseId: r.id }} submit="Set rollout"><label className="field"><span>Rollout %</span><input className="input" name="rolloutPercent" type="number" min="0" max="100" defaultValue={r.rolloutPercent} /></label></AdminForm>
            </li>
          ))}</ul> : <p className="panel-body muted">No builds yet. Signed builds arrive with the beta (milestone 17).</p>}
        </section>
      </div>
    </>
  );
}
