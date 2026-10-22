'use client';

import { useEffect, useState } from 'react';
import { countdown, time, tzAbbr } from '@/lib/time';

function useNow(interval = 1000): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), interval);
    return () => window.clearInterval(id);
  }, [interval]);
  return now;
}

/** Live UK clock. Renders a placeholder until mounted so server and client markup match. */
export function LiveClock() {
  const now = useNow(1000 * 15);
  return (
    <span className="clock" suppressHydrationWarning>
      {now ? `${time(now)} ${tzAbbr(now)}` : '--:--'} <span className="faint">UK</span>
    </span>
  );
}

export function Countdown({ to, prefix = 'in ' }: { to: number; prefix?: string }) {
  const now = useNow(1000);
  if (now === null) return <span className="countdown">&nbsp;</span>;
  const left = to - now;
  return (
    <span className="countdown" aria-live="off">
      {left > 0 ? `${prefix}${countdown(left)}` : 'starting now'}
    </span>
  );
}

export function Ago({ at, prefix = '' }: { at: number; prefix?: string }) {
  const now = useNow(1000);
  const s = now === null ? 0 : Math.max(0, Math.round((now - at) / 1000));
  const text = s < 5 ? 'just now' : s < 60 ? `${s} s ago` : s < 3600 ? `${Math.floor(s / 60)} min ago` : `${Math.floor(s / 3600)} h ago`;
  return <span suppressHydrationWarning>{prefix}{now === null ? 'just now' : text}</span>;
}
