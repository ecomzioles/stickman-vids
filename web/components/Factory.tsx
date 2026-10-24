'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { ActionResult } from '@/app/actions';
import { useAction } from './useAction';

export function DirectionForm({ initial, action }: { initial: string; action: (t: string) => Promise<ActionResult> }) {
  const [value, setValue] = useState(initial);
  const { run, pending } = useAction(action);
  const router = useRouter();
  return (
    <form className="stack" onSubmit={async (e) => { e.preventDefault(); if (await run(value)) router.refresh(); }}>
      <textarea className="input textarea" value={value} onChange={(e) => setValue(e.target.value)} maxLength={600} rows={3} aria-label="Story direction"
        placeholder="e.g. More stories in hospitals and on night trains. A tall creature now and then. Keep the endings sad." />
      <div className="row-between"><span className="hint">{value.length}/600</span><button className="btn btn-primary" disabled={pending || value === initial}>{pending ? <span className="spinner" aria-hidden /> : null}Save direction</button></div>
    </form>
  );
}

export function BanForm({ action }: { action: (t: string, add: boolean) => Promise<ActionResult> }) {
  const [value, setValue] = useState('');
  const { run, pending } = useAction(action);
  const router = useRouter();
  return (
    <form className="reply" onSubmit={async (e) => { e.preventDefault(); if (await run(value, true)) { setValue(''); router.refresh(); } }}>
      <input value={value} onChange={(e) => setValue(e.target.value)} maxLength={60} placeholder="A theme to never use, e.g. clowns" aria-label="Theme to ban" />
      <button className="btn btn-default" disabled={pending || !value.trim()}>{pending ? <span className="spinner" aria-hidden /> : null}Ban theme</button>
    </form>
  );
}

export function Unban({ theme, action }: { theme: string; action: (t: string, add: boolean) => Promise<ActionResult> }) {
  const { run, pending } = useAction(action);
  const router = useRouter();
  return <span className="tagx">{theme}<button type="button" aria-label={`Allow ${theme} again`} disabled={pending} onClick={async () => { if (await run(theme, false)) router.refresh(); }}>×</button></span>;
}
