'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import { Ago } from './Clock';
import { Icon } from './Icon';

/** Refreshes server data every 60 s while the tab is visible, and shows how fresh it is. */
export function AutoRefresh({ fetchedAt, interval = 60_000 }: { fetchedAt: number; interval?: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [, force] = useState(0);
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === 'visible') start(() => router.refresh());
    };
    const id = window.setInterval(tick, interval);
    const onVis = () => {
      if (document.visibilityState === 'visible' && Date.now() - fetchedAt > interval) tick();
      force((n) => n + 1);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [router, interval, fetchedAt]);
  return (
    <span className="updated" data-busy={pending} aria-live="off">
      <span className="u-text">
        <Ago at={fetchedAt} prefix="Updated " />
      </span>
      <button type="button" onClick={() => start(() => router.refresh())} aria-label="Refresh now" title="Refresh now">
        <Icon name="refresh" />
      </button>
    </span>
  );
}
