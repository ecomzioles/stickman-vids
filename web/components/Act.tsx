'use client';

import { useState } from 'react';
import * as actions from '@/app/actions';
import type { ActionResult } from '@/app/actions';
import { useAction } from './useAction';

type ActionName = 'sendCommentReply' | 'overridePoll' | 'undoAction' | 'setAutoReply' | 'setReplyLimits' | 'rerunStage' | 'setSoundChoice' | 'saveSlots' | 'requestSync';
const fn = (n: ActionName) => (actions as unknown as Record<string, (...a: unknown[]) => Promise<ActionResult>>)[n];

/** One button that runs a server action with fixed arguments. */
export function Act({ name, args, label, kind = 'ghost', disabled }: { name: ActionName; args: unknown[]; label: string; kind?: 'primary' | 'ghost'; disabled?: boolean }) {
  const { run, pending } = useAction(fn(name));
  return (
    <button type="button" className={`btn btn-sm btn-${kind}`} disabled={pending || disabled} onClick={() => run(...args)}>
      {pending ? 'Working…' : label}
    </button>
  );
}

/** Reply composer for the Needs-me inbox: pick a suggestion or write your own, then send. */
export function ReplyBox({ commentId, platform, suggestions }: { commentId: string; platform: string; suggestions: string[] }) {
  const [text, setText] = useState(suggestions[0] ?? '');
  const { run, pending } = useAction(fn('sendCommentReply'));
  return (
    <div className="stack-sm">
      <div className="row-wrap">
        {suggestions.slice(0, 3).map((s, i) => (
          <button key={i} type="button" className="btn btn-sm btn-ghost" onClick={() => setText(s)} title={s}>Suggestion {i + 1}</button>
        ))}
      </div>
      <textarea className="input" rows={2} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} aria-label="Reply text" />
      <div className="row"><span className="spacer" /><button type="button" className="btn btn-sm btn-primary" disabled={pending || !text.trim()} onClick={() => run(commentId, platform, text)}>{pending ? 'Sending…' : 'Send reply'}</button></div>
    </div>
  );
}

/** Reply rate-limit editor. */
export function LimitsForm({ perHour, perDay }: { perHour: number; perDay: number }) {
  const [h, setH] = useState(String(perHour));
  const [d, setD] = useState(String(perDay));
  const { run, pending } = useAction(fn('setReplyLimits'));
  return (
    <form className="row-wrap" onSubmit={(e) => { e.preventDefault(); run(Number(h), Number(d)); }}>
      <label className="row">Per hour <input className="input" style={{ width: 72 }} inputMode="numeric" value={h} onChange={(e) => setH(e.target.value)} /></label>
      <label className="row">Per day <input className="input" style={{ width: 80 }} inputMode="numeric" value={d} onChange={(e) => setD(e.target.value)} /></label>
      <button className="btn btn-sm btn-ghost" disabled={pending}>Save limits</button>
    </form>
  );
}
