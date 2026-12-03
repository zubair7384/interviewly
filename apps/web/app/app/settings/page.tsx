import type { Metadata } from 'next';
import { api, currentUser } from '@/lib/api';
import { when } from '@/lib/format';
import { revokeDevice } from '@/app/actions';
import { DeleteAccount, ProfileForm, TwoFactor } from './forms';

export const metadata: Metadata = { title: 'Settings' };

interface Settings { answerStyle: string; customInstructions: string | null; retentionDays: number }
interface Device { id: string; label: string | null; platform: string; appVersion: string | null; lastSeenAt: string | null; current: boolean }

export default async function SettingsPage() {
  const [user, settings, devices] = await Promise.all([currentUser(), api<Settings>('/v1/me/settings'), api<Device[]>('/v1/me/devices')]);
  const active = devices;
  return (
    <>
      <div className="page-head"><div><h1 className="title">Settings</h1></div></div>
      <div className="stack">
        <ProfileForm name={user?.name ?? ''} email={user?.email ?? ''} settings={{ answerStyle: settings.answerStyle, customInstructions: settings.customInstructions ?? '', retentionDays: settings.retentionDays }} />
        <section className="panel" aria-labelledby="dev-h">
          <div className="panel-head"><h2 className="h3" id="dev-h">Signed-in computers</h2><span className="small muted">Up to 2 at a time</span></div>
          {active.length ? (
            <ul className="doc-list">
              {active.map((d) => (
                <li key={d.id}>
                  <div><b>{d.label || (d.platform === 'MACOS' ? 'Mac' : 'Windows computer')}</b><div className="small muted">{d.platform === 'MACOS' ? 'macOS' : 'Windows'}{d.appVersion ? ` · app ${d.appVersion}` : ''} · last used {d.lastSeenAt ? when(d.lastSeenAt) : 'never'}</div></div>
                  <form action={revokeDevice}><input type="hidden" name="id" value={d.id} /><button className="btn btn-quiet btn-sm" type="submit">Sign out</button></form>
                </li>
              ))}
            </ul>
          ) : <p className="panel-body muted">No computers yet. Sign in from the desktop app to add one.</p>}
        </section>
        <TwoFactor enabled={Boolean(user?.mfaEnabled)} />
        <DeleteAccount />
      </div>
    </>
  );
}
