'use client';

import { useOptimistic, useState, startTransition } from 'react';
import { addIdea, removeIdea, saveDirection, saveNextStyle } from '@/app/actions';
import { STYLES, STYLE_IDS } from '@/lib/styles';
import type { CSSProperties } from 'react';
import { Icon } from './Icon';
import { useAction } from './useAction';

const MAX = 2000;

export function DirectionForm({ initial, savedLabel }: { initial: string; savedLabel: string | null }) {
  const [text, setText] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const { run, pending } = useAction(saveDirection);
  const dirty = text.trim() !== saved.trim();
  const over = text.length > MAX;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (over) return;
    if (await run(text)) setSaved(text.trim());
  };
  return (
    <form onSubmit={submit} className="stack-sm" style={{ gap: 12 }}>
      <label htmlFor="direction" className="sr-only">
        Direction for the next video
      </label>
      <textarea
        id="direction"
        className="textarea"
        rows={5}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="e.g. End the hospital story with a twist, then start something set outdoors. Keep the narration calm."
        aria-invalid={over || undefined}
        aria-describedby="direction-hint"
      />
      <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
        <span id="direction-hint" className={over ? 'error-text' : 'hint'}>
          {over ? `${text.length - MAX} characters over the limit` : dirty ? 'Unsaved changes' : savedLabel ?? 'Read by the studio before it writes the next video.'}
        </span>
        <div className="row" style={{ gap: 6 }}>
          {saved && !dirty && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={pending}
              onClick={async () => {
                if (await run('')) {
                  setText('');
                  setSaved('');
                }
              }}
            >
              Clear
            </button>
          )}
          <button type="submit" className="btn btn-sm" disabled={!dirty || over || pending}>
            {pending ? 'Saving…' : 'Save note'}
          </button>
        </div>
      </div>
    </form>
  );
}

export function NextStyleForm({ initial }: { initial: string }) {
  const [value, setValue] = useState(initial);
  const { run, pending } = useAction(saveNextStyle);
  const choose = async (v: string) => {
    const prev = value;
    setValue(v);
    if (!(await run(v))) setValue(prev);
  };
  return (
    <div className="stack-sm" style={{ gap: 12 }}>
      <div role="radiogroup" aria-label="Style for the next video" className="style-grid">
        <StyleOption id="auto" label="Auto" sub="Rotates" checked={value === 'auto'} onSelect={choose} disabled={pending} />
        {STYLE_IDS.map((s) => (
          <StyleOption key={s} id={s} label={STYLES[s].name} checked={value === s} onSelect={choose} disabled={pending} swatch={STYLES[s]} />
        ))}
      </div>
      <span className="hint">A continuing story keeps its own style unless you pick one here.</span>
    </div>
  );
}

function StyleOption({
  id,
  label,
  sub,
  checked,
  onSelect,
  disabled,
  swatch,
}: {
  id: string;
  label: string;
  sub?: string;
  checked: boolean;
  onSelect: (v: string) => void;
  disabled: boolean;
  swatch?: { bg: string; fg: string; extra?: string };
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      className="style-opt"
      onClick={() => !checked && onSelect(id)}
      disabled={disabled && !checked}
    >
      <span
        className="sw"
        aria-hidden="true"
        style={
          swatch
            ? ({ background: swatch.bg, ['--sw-fg' as string]: swatch.extra ?? swatch.fg } as CSSProperties)
            : ({ background: 'conic-gradient(#141B3A 0 25%, #1A0608 0 50%, #0B1A24 0 75%, #170C22 0)', ['--sw-fg' as string]: 'transparent' } as CSSProperties)
        }
      />
      <span className="lbl">{label}</span>
      {sub && <span className="faint" style={{ fontSize: 11 }}>{sub}</span>}
    </button>
  );
}

export interface IdeaItem {
  id: string;
  text: string;
  status: 'new' | 'used';
  createdAt: string;
  usedBy?: string;
}

export function IdeasPanel({ ideas }: { ideas: IdeaItem[] }) {
  const [text, setText] = useState('');
  const [optimistic, apply] = useOptimistic(ideas, (state: IdeaItem[], change: { add?: IdeaItem; remove?: string }) =>
    change.add ? [change.add, ...state] : state.filter((i) => i.id !== change.remove),
  );
  const adder = useAction(addIdea);
  const remover = useAction(removeIdea);
  const fresh = optimistic.filter((i) => i.status !== 'used');
  const used = optimistic.filter((i) => i.status === 'used');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    startTransition(async () => {
      apply({ add: { id: `tmp-${Date.now()}`, text: t, status: 'new', createdAt: 'just now' } });
      if (await adder.run(t)) setText('');
    });
  };
  const del = (id: string) =>
    startTransition(async () => {
      apply({ remove: id });
      await remover.run(id);
    });

  return (
    <>
      {optimistic.length ? (
        <ul className="list">
          {[...fresh, ...used].map((i) => (
            <li key={i.id} className={`idea-row${i.status === 'used' ? ' used' : ''}`} style={{ alignItems: 'flex-start' }}>
              <span className={`badge ${i.status === 'used' ? '' : 'good'}`} style={{ marginTop: 1 }}>
                {i.status === 'used' ? 'Used' : 'New'}
              </span>
              <p>
                {i.text}
                <span className="faint small" style={{ display: 'block', marginTop: 2 }}>
                  {i.status === 'used' && i.usedBy ? `Used by ${i.usedBy}` : `Added ${i.createdAt}`}
                </span>
              </p>
              <button type="button" className="icon-btn sm" onClick={() => del(i.id)} aria-label={`Delete idea: ${i.text.slice(0, 40)}`} disabled={i.id.startsWith('tmp-')}>
                <Icon name="trash" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty">
          <strong>No ideas queued</strong>
          <div>When a story ends, the studio uses the oldest new idea here, or writes its own premise.</div>
        </div>
      )}
      <form onSubmit={submit} className="card-f" style={{ flexWrap: 'nowrap' }}>
        <label htmlFor="idea" className="sr-only">
          New idea
        </label>
        <input
          id="idea"
          className="input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={500}
          placeholder="A caretaker finds a floor plan with one extra room"
          autoComplete="off"
        />
        <button type="submit" className="btn" disabled={!text.trim() || adder.pending}>
          <Icon name="plus" />
          Add
        </button>
      </form>
    </>
  );
}
