import type { Metadata } from 'next';
import { Brand, Icon } from '@/components/icons';

export const metadata: Metadata = { title: 'Download' };

// Signed installers are published in milestone 17 (beta). Until then this page explains what is coming.
export default function DownloadPage() {
  return (
    <main className="center-page">
      <section className="panel approve-card">
        <Brand />
        <h1 className="title">Get the desktop app</h1>
        <p className="muted">The desktop app listens to the interview and shows answers in a small window that stays on top of your meeting.</p>
        <ul className="plain-list">
          <li><Icon name="check" />Windows 10 (version 2004 or later) or Windows 11</li>
          <li><Icon name="check" />macOS 13 or later</li>
        </ul>
        <div className="alert alert-warn" role="status"><Icon name="alert" /><span>Installers are being prepared for the beta. You will get an email when they are ready.</span></div>
        <a className="btn btn-quiet" href="/app">Back to your account</a>
      </section>
    </main>
  );
}
