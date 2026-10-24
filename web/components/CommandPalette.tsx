'use client';

// ⌘K / Ctrl+K: jump to any page or run a quick action without the mouse.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { refreshStats, runPostingNow, setPaused } from '@/app/actions';
import { toast } from './Toaster';

type Item = { group: string; label: string; hint?: string; run: () => void | Promise<void> };

const PAGES: [string, string][] = [
  ['/', 'Overview'], ['/factory', 'Daily videos'], ['/watch', 'Watch'], ['/upcoming', 'Upcoming'], ['/calendar', 'Calendar'],
  ['/posted', 'Posted'], ['/comments', 'Comments'], ['/votes', 'Viewer votes'], ['/insights', 'Insights'], ['/system', 'System health'],
  ['/studio', 'Studio'], ['/ideas', 'Ideas'], ['/activity', 'Activity'], ['/connections', 'Website posting'], ['/settings', 'Settings'], ['/generate', 'Generate'],
];

export function CommandPalette({ paused }: { paused: boolean }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [i, setI] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const act = (label: string, fn: () => Promise<{ ok: boolean; message?: string; error?: string }>) => async () => {
    toast(`${label}…`);
    const r = await fn().catch(() => ({ ok: false, error: 'Could not reach the server' }));
    toast(r.ok ? (('message' in r && r.message) || 'Done') : (('error' in r && r.error) || 'Failed'), r.ok ? 'ok' : 'err');
    router.refresh();
  };
  const items: Item[] = useMemo(() => [
    ...PAGES.map(([href, label]) => ({ group: 'Go to', label, hint: href, run: () => router.push(href) })),
    { group: 'Do', label: paused ? 'Resume posting' : 'Pause all posting', run: act(paused ? 'Resuming' : 'Pausing', () => setPaused(!paused) as any) },
    { group: 'Do', label: 'Post anything due now', run: act('Checking', () => runPostingNow() as any) },
    { group: 'Do', label: 'Refresh stats', run: act('Refreshing stats', () => refreshStats() as any) },
    { group: 'Do', label: 'Make videos now (GitHub)', run: () => { window.open('https://github.com/ecomzioles/stickman-vids/actions/workflows/factory.yml', '_blank', 'noopener'); } },
  ], [paused]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = items.filter((x) => (x.label + ' ' + (x.hint ?? '')).toLowerCase().includes(q.trim().toLowerCase()));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen((o) => !o); }
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => { if (open) { setQ(''); setI(0); setTimeout(() => input.current?.focus(), 10); } }, [open]);

  const choose = (x?: Item) => { if (!x) return; setOpen(false); void x.run(); };
  let lastGroup = '';
  return (
    <>
      <button type="button" className="cmdk-open" onClick={() => setOpen(true)} aria-label="Open the command menu">Search <span className="kbd">⌘K</span></button>
      {open && (
        <div className="cmdk" role="dialog" aria-modal="true" aria-label="Command menu" onClick={() => setOpen(false)}>
          <div className="cmdk-box" onClick={(e) => e.stopPropagation()}>
            <input ref={input} value={q} placeholder="Jump to a page or run an action…" aria-label="Search"
              onChange={(e) => { setQ(e.target.value); setI(0); }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') { e.preventDefault(); setI((n) => Math.min(shown.length - 1, n + 1)); }
                if (e.key === 'ArrowUp') { e.preventDefault(); setI((n) => Math.max(0, n - 1)); }
                if (e.key === 'Enter') { e.preventDefault(); choose(shown[i]); }
              }} />
            <ul className="cmdk-list">
              {shown.map((x, n) => {
                const head = x.group !== lastGroup ? <li className="grp" key={`g-${x.group}`}>{x.group}</li> : null; lastGroup = x.group;
                return [head, <li key={x.label}><button type="button" data-active={n === i} onMouseEnter={() => setI(n)} onClick={() => choose(x)}><span>{x.label}</span><span className="faint small">{x.hint ?? ''}</span></button></li>];
              })}
              {!shown.length && <li className="grp">Nothing matches</li>}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
