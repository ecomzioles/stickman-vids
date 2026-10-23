'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { ActionResult } from '@/app/actions';
import { useAction } from './useAction';

/** A button that runs one server action, shows its own busy state and refreshes the page data afterwards. */
export function ActionButton<A extends unknown[]>({ action, args, children, tone = 'default', confirm, disabled, title }: {
  action: (...a: A) => Promise<ActionResult>; args: A; children: React.ReactNode; tone?: 'default' | 'primary' | 'danger' | 'quiet'; confirm?: string; disabled?: boolean; title?: string;
}) {
  const { run, pending } = useAction(action);
  const router = useRouter();
  return (
    <button type="button" className={`btn btn-${tone}`} disabled={pending || disabled} aria-busy={pending} title={title}
      onClick={async () => { if (confirm && !window.confirm(confirm)) return; if (await run(...args)) router.refresh(); }}>
      {pending ? <span className="spinner" aria-hidden /> : null}
      {children}
    </button>
  );
}

export function Player({ src, poster, title, emptyText }: { src?: string; poster?: string; title: string; emptyText?: string }) {
  const [err, setErr] = useState(false);
  return (
    <div className="player">
      {src && !err ? (
        <video src={src} poster={poster} controls playsInline preload="metadata" aria-label={`Video: ${title}`} onError={() => setErr(true)} />
      ) : (
        <div className="player-empty">{err ? 'This video file could not be loaded.' : emptyText ?? 'No video yet'}</div>
      )}
    </div>
  );
}

export function ReplyForm({ commentId, platform, action }: { commentId: string; platform: string; action: (c: string, p: string, t: string) => Promise<ActionResult> }) {
  const [value, setValue] = useState('');
  const { run, pending } = useAction(action);
  const router = useRouter();
  return (
    <form className="reply" onSubmit={async (e) => { e.preventDefault(); if (await run(commentId, platform, value)) { setValue(''); router.refresh(); } }}>
      <input value={value} onChange={(e) => setValue(e.target.value)} placeholder="Write a reply" aria-label="Reply" maxLength={2200} />
      <button className="btn btn-primary" disabled={pending || !value.trim()}>{pending ? <span className="spinner" aria-hidden /> : null}Reply</button>
    </form>
  );
}

export function SlotsForm({ initial, action }: { initial: string[]; action: (s: string[]) => Promise<ActionResult> }) {
  const [slots, setSlots] = useState(initial);
  const { run, pending } = useAction(action);
  const router = useRouter();
  const changed = slots.join() !== initial.join();
  return (
    <div className="stack">
      <div className="slots">
        {slots.map((s, i) => (
          <span key={i} className="slot">
            <input type="time" value={s} aria-label={`Posting time ${i + 1}`} onChange={(e) => setSlots(slots.map((x, k) => (k === i ? e.target.value : x)))} />
            {slots.length > 1 && <button type="button" className="x" aria-label={`Remove ${s}`} onClick={() => setSlots(slots.filter((_, k) => k !== i))}>×</button>}
          </span>
        ))}
        {slots.length < 6 && <button type="button" className="btn btn-quiet" onClick={() => setSlots([...slots, '18:00'])}>Add time</button>}
      </div>
      <div><button type="button" className="btn btn-primary" disabled={!changed || pending} onClick={async () => { if (await run(slots)) router.refresh(); }}>{pending ? <span className="spinner" aria-hidden /> : null}Save times</button></div>
    </div>
  );
}

export function Countdown({ to, now }: { to: number; now: number }) {
  // static on the server; AutoRefresh keeps it current
  const ms = Math.max(0, to - now), h = Math.floor(ms / 3.6e6), m = Math.round((ms % 3.6e6) / 6e4);
  return <span className="tabular">{ms <= 0 ? 'now' : h ? `in ${h} h ${m} min` : `in ${m} min`}</span>;
}

export function IdeaForm({ action }: { action: (t: string) => Promise<ActionResult> }) {
  const [value, setValue] = useState('');
  const { run, pending } = useAction(action);
  const router = useRouter();
  return (
    <form className="stack" onSubmit={async (e) => { e.preventDefault(); if (await run(value)) { setValue(''); router.refresh(); } }}>
      <label className="field">New idea
        <textarea className="input textarea" value={value} onChange={(e) => setValue(e.target.value)} maxLength={400} rows={3} placeholder="e.g. A night ferry where the rules are printed on the life jackets" />
      </label>
      <div className="row-between"><span className="hint">{value.length}/400</span><button className="btn btn-primary" disabled={pending || !value.trim()}>{pending ? <span className="spinner" aria-hidden /> : null}Save idea</button></div>
    </form>
  );
}
