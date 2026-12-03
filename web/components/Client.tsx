'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion, useReducedMotion } from 'motion/react';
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
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      className="player"
      whileHover={reduceMotion ? undefined : { scale: 1.012, y: -2 }}
      transition={{ type: 'spring', stiffness: 280, damping: 24 }}
    >
      {src && !err ? (
        <video src={src} poster={poster} controls playsInline preload="metadata" aria-label={`Video: ${title}`} onError={() => setErr(true)} />
      ) : (
        <div className="player-empty">{err ? 'This video file could not be loaded.' : emptyText ?? 'No video yet'}</div>
      )}
    </motion.div>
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

const LOOK_OPTIONS: [string, string][] = [['auto', 'Let the studio choose'], ['pine', 'Pine night (forest)'], ['midnight', 'Midnight blue'], ['crimson', 'Crimson'], ['sodium', 'Sodium orange'], ['ice', 'Ice and snow'], ['toxic', 'Toxic green'], ['vhs', 'Old VHS tape'], ['noir', 'Black and white'], ['dawn', 'Grey dawn'], ['storm', 'Storm at sea']];

export function GenerateForm({ action }: { action: (idea: string, look: string, characters: string) => Promise<ActionResult> }) {
  const [idea, setIdea] = useState('');
  const [chars, setChars] = useState('');
  const [look, setLook] = useState('auto');
  const { run, pending } = useAction(action);
  const router = useRouter();
  return (
    <form className="stack" onSubmit={async (e) => { e.preventDefault(); if (await run(idea, look, chars)) { setIdea(''); setChars(''); router.refresh(); } }}>
      <label className="field">Your story
        <textarea className="input textarea" value={idea} onChange={(e) => setIdea(e.target.value)} maxLength={600} rows={4}
          placeholder="e.g. A night guard at a petrol station. Something ten feet tall keeps filling up an empty car at pump six." />
      </label>
      <label className="field">Characters (optional)
        <input className="input" value={chars} onChange={(e) => setChars(e.target.value)} maxLength={300}
          placeholder="e.g. Maya, a nurse on her first night shift · Mr Hale, an old man in bed 4 · a pale woman with long black hair" />
      </label>
      <div className="gen-opts">
        <label className="field">Look
          <select className="input" value={look} onChange={(e) => setLook(e.target.value)}>{LOOK_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </label>
      </div>
      <div className="row-between"><span className="hint">{idea.length}/600 · Part 1 posts itself the moment it is ready; Part 2 takes the next free slot</span>
        <button className="btn btn-primary" disabled={pending || idea.trim().length < 10}>{pending ? <span className="spinner" aria-hidden /> : null}Generate and post</button></div>
    </form>
  );
}

export function RewriteForm({ vaultId, action }: { vaultId: string; action: (id: string, note: string) => Promise<ActionResult> }) {
  const [note, setNote] = useState('');
  const { run, pending } = useAction(action);
  const router = useRouter();
  return (
    <form className="reply" onSubmit={async (e) => { e.preventDefault(); if (await run(vaultId, note)) { setNote(''); router.refresh(); } }}>
      <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="What should change? e.g. make the ending scarier" aria-label="What to change" maxLength={500} />
      <button className="btn btn-default" disabled={pending || !note.trim()}>{pending ? <span className="spinner" aria-hidden /> : null}Request rewrite</button>
    </form>
  );
}
