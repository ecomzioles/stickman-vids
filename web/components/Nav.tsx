'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Icon, type IconName } from './Icon';

export const NAV: { href: string; label: string; short: string; icon: IconName; key: string }[] = [
  { href: '/', label: 'Overview', short: 'Overview', icon: 'overview', key: 'o' },
  { href: '/posts', label: 'Posts', short: 'Posts', icon: 'posts', key: 'p' },
  { href: '/stories', label: 'Stories', short: 'Stories', icon: 'stories', key: 's' },
  { href: '/schedule', label: 'Schedule', short: 'Schedule', icon: 'schedule', key: 't' },
  { href: '/activity', label: 'Activity', short: 'Activity', icon: 'activity', key: 'a' },
  { href: '/connections', label: 'Connections', short: 'Accounts', icon: 'connections', key: 'c' },
];

function isActive(path: string, href: string) {
  return href === '/' ? path === '/' : path === href || path.startsWith(href + '/');
}

export function SidebarNav({ counts }: { counts?: Partial<Record<string, number>> }) {
  const path = usePathname();
  const router = useRouter();
  const [showKeys, setShowKeys] = useState(false);
  const gAt = useRef(0);

  // "g" then a letter jumps to a page, like Linear and GitHub.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (document.querySelector('dialog[open]')) return;
      const k = e.key.toLowerCase();
      if (k === 'g') {
        gAt.current = Date.now();
        setShowKeys(true);
        window.setTimeout(() => setShowKeys(false), 1200);
        return;
      }
      if (Date.now() - gAt.current < 1200) {
        const item = NAV.find((n) => n.key === k);
        if (item) {
          e.preventDefault();
          gAt.current = 0;
          setShowKeys(false);
          router.push(item.href);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [router]);

  return (
    <nav className={`nav${showKeys ? ' show-keys' : ''}`} aria-label="Main">
      {NAV.map((n) => {
        const active = isActive(path, n.href);
        const count = counts?.[n.href];
        return (
          <Link key={n.href} href={n.href} aria-current={active ? 'page' : undefined} aria-keyshortcuts={`g ${n.key}`}>
            <Icon name={n.icon} />
            {n.label}
            {count ? <span className="count">{count}</span> : null}
            <span className="kbd-hint" aria-hidden="true" style={showKeys ? { opacity: 1 } : undefined}>
              <kbd>g</kbd>
              <kbd>{n.key}</kbd>
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

export function TabBar() {
  const path = usePathname();
  return (
    <nav className="tabbar" aria-label="Main">
      {NAV.map((n) => (
        <Link key={n.href} href={n.href} aria-current={isActive(path, n.href) ? 'page' : undefined}>
          <Icon name={n.icon} />
          <span>{n.short}</span>
        </Link>
      ))}
    </nav>
  );
}

export function PageTitle() {
  const path = usePathname();
  const item = NAV.find((n) => isActive(path, n.href));
  return <h1>{item?.label ?? 'Night Ledger'}</h1>;
}
