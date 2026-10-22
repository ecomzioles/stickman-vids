'use client';

import { useState } from 'react';
import { cancelRequest, requestSync, saveSlots, setPlatform } from '@/app/actions';
import { PEAKS, peakOf, slotMinutes as minutes } from '@/lib/peaks';
import { isValidSlot } from '@/lib/time';
import type { Platform } from '@/lib/types';
import { Icon } from './Icon';
import { PLATFORM_NAME } from './ui';
import { useAction } from './useAction';

export function SlotsEditor({ initial }: { initial: string[] }) {
  const [slots, setSlots] = useState<string[]>(initial);
  const [saved, setSaved] = useState<string[]>(initial);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const { run, pending } = useAction(saveSlots);
  const dirty = slots.join(',') !== saved.join(',');

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const v = draft.trim();
    if (!isValidSlot(v)) return setError('Enter a time as HH:MM, for example 13:15.');
    if (slots.includes(v)) return setError(`${v} is already in the list.`);
    const close = slots.find((s) => Math.abs(minutes(s) - minutes(v)) < 60);
    if (close) return setError(`${v} is within an hour of ${close}. Each video takes about 20 minutes to make.`);
    if (slots.length >= 8) return setError('Use at most 8 posting times a day.');
    setSlots([...slots, v].sort());
    setDraft('');
    setError(null);
  };

  const save = async () => {
    if (await run(slots)) setSaved(slots);
  };

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div>
        <div className="peak-scale" aria-hidden="true">
          {PEAKS.map((p) => (
            <span key={p.label} className="win" style={{ left: `${(p.from / 1440) * 100}%`, width: `${((p.to - p.from) / 1440) * 100}%` }} />
          ))}
          {slots.map((s) => (
            <span key={s} className="mark" style={{ left: `${(minutes(s) / 1440) * 100}%` }} />
          ))}
        </div>
        <div className="peak-axis" aria-hidden="true">
          {[0, 6, 12, 18, 24].map((h) => (
            <span key={h} style={{ left: `${(h / 24) * 100}%`, transform: h === 0 ? 'none' : h === 24 ? 'translateX(-100%)' : undefined }}>
              {String(h).padStart(2, '0')}
            </span>
          ))}
        </div>
      </div>

      <ul className="slot-chips" aria-label="Posting times">
        {slots.length === 0 && <li className="faint small">No posting times. Only Post now will make videos.</li>}
        {slots.map((s) => (
          <li key={s} className="slot-chip">
            {s}
            <span className="peak">{peakOf(s) ?? 'Off-peak'}</span>
            <button type="button" className="icon-btn sm" onClick={() => setSlots(slots.filter((x) => x !== s))} aria-label={`Remove ${s}`}>
              <Icon name="close" />
            </button>
          </li>
        ))}
      </ul>

      <form onSubmit={add} className="row" style={{ gap: 8 }} noValidate>
        <label htmlFor="slot-new" className="sr-only">
          New posting time (UK, 24-hour)
        </label>
        <input
          id="slot-new"
          className="input mono"
          style={{ width: 110 }}
          type="time"
          step={60}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            setError(null);
          }}
          aria-invalid={!!error || undefined}
          aria-describedby="slot-help"
        />
        <button type="submit" className="btn" disabled={!draft}>
          <Icon name="plus" />
          Add time
        </button>
        <span className="spacer" />
        {dirty && (
          <button type="button" className="btn btn-ghost" onClick={() => { setSlots(saved); setError(null); }}>
            Undo
          </button>
        )}
        <button type="button" className="btn" onClick={save} disabled={!dirty || pending}>
          {pending ? 'Saving…' : 'Save times'}
        </button>
      </form>
      <p id="slot-help" className={error ? 'error-text' : 'hint'} role={error ? 'alert' : undefined}>
        {error ??
          'UK time. Short-form horror does best at lunch (12:00–13:30) and in the evening (19:00–22:00). A run starts 17 minutes before each time so the post lands on the minute.'}
      </p>
    </div>
  );
}

export function PlatformToggle({ platform, enabled, note }: { platform: Platform; enabled: boolean; note: string }) {
  const [on, setOn] = useState(enabled);
  const { run, pending } = useAction(setPlatform);
  const toggle = async () => {
    const next = !on;
    setOn(next);
    if (!(await run(platform, next))) setOn(!next);
  };
  const id = `toggle-${platform}`;
  return (
    <div className="toggle-row">
      <span className={`dot ${platform}`} aria-hidden="true" />
      <div className="txt">
        <label htmlFor={id} style={{ fontWeight: 500 }}>
          {PLATFORM_NAME[platform]}
        </label>
        <span>{note}</span>
      </div>
      <button id={id} type="button" role="switch" aria-checked={on} className="switch" onClick={toggle} disabled={pending}>
        <span className="sr-only">{on ? 'On' : 'Off'}</span>
      </button>
    </div>
  );
}

export function SyncButton() {
  const { run, pending } = useAction(requestSync);
  return (
    <button type="button" className="btn" onClick={() => run()} disabled={pending}>
      <Icon name="refresh" />
      {pending ? 'Requesting…' : 'Sync view counts'}
    </button>
  );
}

export function CancelRequest({ id }: { id: string }) {
  const { run, pending } = useAction(cancelRequest);
  return (
    <button type="button" className="btn btn-ghost btn-sm" onClick={() => run(id)} disabled={pending}>
      {pending ? 'Cancelling…' : 'Cancel'}
    </button>
  );
}
