'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const ITEMS = [
  { href: '/', label: 'Overview' },
  { href: '/generate', label: 'Generate' },
  { href: '/factory', label: 'Daily videos' },
  { href: '/watch', label: 'Watch' },
  { href: '/upcoming', label: 'Upcoming' },
  { href: '/calendar', label: 'Calendar' },
  { href: '/posted', label: 'Posted' },
  { href: '/comments', label: 'Comments' },
  { href: '/insights', label: 'Insights' },
  { href: '/votes', label: 'Votes' },
  { href: '/system', label: 'System' },
  { href: '/backlog', label: 'TikTok queue' },
  { href: '/ideas', label: 'Ideas' },
  { href: '/activity', label: 'Activity' },
  { href: '/connections', label: 'Posting' },
  { href: '/settings', label: 'Settings' },
];

export function TopNav({ badges }: { badges: Record<string, number> }) {
  const path = usePathname();
  return (
    <nav className="nav" aria-label="Main">
      {ITEMS.map((it) => {
        const active = it.href === '/' ? path === '/' : path.startsWith(it.href);
        return (
          <Link key={it.href} href={it.href} className="nav-item" aria-current={active ? 'page' : undefined}>
            {it.label}
            {badges[it.href] ? <span className="badge">{badges[it.href]}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}
