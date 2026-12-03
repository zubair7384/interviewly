// Approves a sign-in started by the desktop app (milestone 6, PKCE). The app opens this page in the
// browser with its challenge, state and device details; the user confirms, and the browser hands a
// one-time code back to the app through the interviewly:// link.
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/api';
import { Brand } from '@/components/icons';
import { ApproveForm } from './form';

export const metadata: Metadata = { title: 'Sign in to the desktop app' };

export default async function DesktopAuthorizePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const user = await currentUser();
  if (!user) redirect(`/signin?next=${encodeURIComponent(`/desktop/authorize?${new URLSearchParams(q as Record<string, string>)}`)}`);
  const valid = q.challenge && q.method === 'S256' && q.state && q.fingerprint && (q.platform === 'WINDOWS' || q.platform === 'MACOS');
  return (
    <main className="center-page">
      <section className="panel approve-card">
        <Brand />
        {valid ? (
          <ApproveForm
            email={user.email}
            emailVerified={user.emailVerified}
            params={{ challenge: q.challenge!, method: q.method!, state: q.state!, fingerprint: q.fingerprint!, platform: q.platform!, appVersion: q.appVersion ?? '', label: q.label ?? '' }}
          />
        ) : (
          <>
            <h1 className="title">This link is incomplete</h1>
            <p className="muted">Open Interviewly on your computer and click Sign in again.</p>
          </>
        )}
      </section>
    </main>
  );
}
