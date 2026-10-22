'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Icon, type IconName } from './Icon';

interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  key: string;
}

export const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: 'Studio',
    items: [
      { href: '/', label: 'Overview', icon: 'overview', key: 'o' },
      { href: '/watch', label: 'Watch', icon: 'play', key: 'y' },
      { href: '/vault', label: 'Story Vault', icon: 'vault', key: 'v' },
      { href: '/schedule', label: 'Schedule', icon: 'schedule', key: 't' },
      { href: '/posts', label: 'Posts', icon: 'posts', key: 'p' },
      { href: '/stories', label: 'Stories', icon: 'stories', key: 's' },
    ],
  },
  {
    label: 'Audience',
    items: [
      { href: '/comments', label: 'Comments', icon: 'comment', key: 'm' },
      { href: '/retention', label: 'Retention', icon: 'retention', key: 'r' },
      { href: '/hooks', label: 'Hook A/B', icon: 'hook', key: 'b' },
      { href: '/timing', label: 'Best time', icon: 'clock', key: 'w' },
    ],
  },
  {
    label: 'Series',
    items: [
      { href: '/canon', label: 'Canon map', icon: 'canon', key: 'k' },
      { href: '/sound', label: 'Sound Lab', icon: 'music', key: 'n' },
    ],
  },
  {
    label: 'System',
    items: [
      { href: '/health', label: 'Health', icon: 'pulse', key: 'h' },
      { href: '/guard', label: 'Originality', icon: 'shield', key: 'q' },
      { href: '/costs', label: 'Costs', icon: 'gauge', key: 'x' },
      { href: '/platforms', label: 'Platforms', icon: 'connections', key: 'c' },
      { href: '/activity', label: 'Activity', icon: 'activity', key: 'a' },
      { href: '/design', label: 'Design system', icon: 'grid', key: 'd' },
    ],
  },
];

export const NAV: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);
const TABS = ['/', '/watch', '/vault', '/schedule'];

function isActive(path: string, href: string) {
  return href === '/' ? path === '/' : path === href || path.startsWith(href + '/');
}

export function SidebarNav({ counts }: { counts?: Partial<Record<string, number>> }) {
  const path = usePathname();
  const router = useRouter();
  const [showKeys, setShowKeys] = useState(false);
  const gAt = useRef(0);

  // "g" then a letter jumps to a page.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (document.querySelector('dialog[open]')) return;
      const k = e.key.toLowerCase();
      if (k === 'g' && Date.now() - gAt.current > 1200) {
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
      {NAV_GROUPS.map((g) => (
        <div key={g.label} className="nav-group">
          <div className="nav-label">{g.label}</div>
          {g.items.map((n) => {
            const active = isActive(path, n.href);
            const count = counts?.[n.href];
            return (
              <Link key={n.href} href={n.href} aria-current={active ? 'page' : undefined} aria-keyshortcuts={`g ${n.key}`}>
                <Icon name={n.icon} />
                <span className="ellipsis">{n.label}</span>
                {count ? <span className="count">{count}</span> : null}
                <span className="kbd-hint" aria-hidden="true">
                  <kbd>g</kbd>
                  <kbd>{n.key}</kbd>
                </span>
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

export function TabBar({ counts }: { counts?: Partial<Record<string, number>> }) {
  const path = usePathname();
  const sheet = useRef<HTMLDialogElement>(null);
  const tabs = TABS.map((h) => NAV.find((n) => n.href === h)!);
  const moreActive = !TABS.some((h) => isActive(path, h));
  useEffect(() => {
    sheet.current?.close();
  }, [path]);
  return (
    <>
      <nav className="tabbar" aria-label="Main">
        {tabs.map((n) => (
          <Link key={n.href} href={n.href} aria-current={isActive(path, n.href) ? 'page' : undefined}>
            <Icon name={n.icon} />
            <span>{n.href === '/vault' ? 'Vault' : n.label}</span>
            {counts?.[n.href] ? <span className="tab-count">{counts[n.href]}</span> : null}
          </Link>
        ))}
        <button type="button" onClick={() => sheet.current?.showModal()} aria-current={moreActive ? 'page' : undefined} aria-haspopup="dialog">
          <Icon name="menu" />
          <span>More</span>
        </button>
      </nav>
      <dialog ref={sheet} className="sheet" aria-label="All pages" onClick={(e) => e.target === sheet.current && sheet.current?.close()}>
        <div className="sheet-h">
          <span className="brand-word">HUSHFLOOR</span>
          <button type="button" className="icon-btn" onClick={() => sheet.current?.close()} aria-label="Close menu">
            <Icon name="close" />
          </button>
        </div>
        <div className="sheet-b">
          {NAV_GROUPS.map((g) => (
            <div key={g.label}>
              <div className="nav-label">{g.label}</div>
              <div className="sheet-grid">
                {g.items.map((n) => (
                  <Link key={n.href} href={n.href} aria-current={isActive(path, n.href) ? 'page' : undefined}>
                    <Icon name={n.icon} />
                    {n.label}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      </dialog>
    </>
  );
}

export function PageTitle() {
  const path = usePathname();
  const item = [...NAV].sort((a, b) => b.href.length - a.href.length).find((n) => isActive(path, n.href));
  let label = item?.label ?? 'HUSHFLOOR';
  if (path.startsWith('/vault/digest')) label = 'Two-week arc map';
  else if (path.startsWith('/vault/')) label = 'Preview Room';
  return <h1 className="ellipsis">{label}</h1>;
}
