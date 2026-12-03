import type { Metadata } from 'next';
import { SignInForm } from './form';

export const metadata: Metadata = { title: 'Sign in' };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string; reset?: string; verified?: string }> }) {
  const q = await searchParams;
  return <SignInForm next={q.next ?? '/app'} notice={q.reset ? 'Password changed. Sign in with the new one.' : q.verified ? 'Email confirmed. Sign in to continue.' : undefined} />;
}
