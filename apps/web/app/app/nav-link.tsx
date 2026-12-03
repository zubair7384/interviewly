'use client';
import { usePathname } from 'next/navigation';
import { Icon, type IconName } from '@/components/icons';

export function NavLink({ href, icon, children }: { href: string; icon: IconName; children: React.ReactNode }) {
  const path = usePathname();
  // Section roots (/app, /admin) only match themselves; other links match their sub-pages too.
  const current = href === '/app' || href === '/admin' ? path === href : path.startsWith(href);
  return <a className="nav" href={href} aria-current={current ? 'page' : undefined}><Icon name={icon} />{children}</a>;
}
