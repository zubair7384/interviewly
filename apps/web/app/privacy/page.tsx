import type { Metadata } from 'next';
import { Brand } from '@/components/icons';

export const metadata: Metadata = { title: 'Privacy policy' };

// Placeholder until the lawyer-reviewed text is ready (plan section 13, milestone 16).
export default function Page() {
  return (
    <main className="center-page">
      <section className="panel approve-card">
        <Brand />
        <h1 className="title">Privacy policy</h1>
        <p className="muted">The final text is with our lawyer for review and will be published before the paid launch. Version 2026-12 applies to accounts created now; we will email you when it changes.</p>
      </section>
    </main>
  );
}
