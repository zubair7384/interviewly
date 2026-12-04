import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/api';
import { Brand, Icon } from '@/components/icons';
import { signOut } from '@/app/actions';
import { NavLink } from './nav-link';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  if (!user) redirect('/signin?next=/app');
  return (
    <div className="app">
      <aside className="side">
        <Brand href="/app" />
        <NavLink href="/app" icon="home">Home</NavLink>
        <NavLink href="/app/resumes" icon="doc">Resume and jobs</NavLink>
        <NavLink href="/app/mock" icon="mic">Mock interviews</NavLink>
        <NavLink href="/app/sessions" icon="clock">History</NavLink>
        <NavLink href="/app/billing" icon="card">Hours and billing</NavLink>
        <NavLink href="/app/settings" icon="gear">Settings</NavLink>
        <div className="side-foot">
          <div className="small muted" title={user.email}>{user.email}</div>
          <form action={signOut}><button className="btn btn-text" type="submit">Sign out</button></form>
        </div>
      </aside>
      <main className="main">
        {!user.emailVerified ? <div className="alert alert-warn" role="status"><Icon name="alert" /><span>Confirm your email to use the desktop app. The link is in your inbox.</span></div> : null}
        {children}
      </main>
    </div>
  );
}
