'use client';
import { usePathname } from 'next/navigation';
import { Icon, type IconName } from '@/components/icons';

export function NavLink({ href, icon, children }: { href: string; icon: IconName; children: React.ReactNode }) {
  const path = usePathname();
  const current = href === '/app' ? path === '/app' : path.startsWith(href);
  return <a className="nav" href={href} aria-current={current ? 'page' : undefined}><Icon name={icon} />{children}</a>;
}
