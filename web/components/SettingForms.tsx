'use client';

import { useState } from 'react';
import { setNumberSetting } from '@/app/actions';
import { useAction } from './useAction';

/** A small inline number setting (e.g. "days ahead") saved to settings/main. */
export function NumberSetting({
  setting,
  label,
  initial,
  min,
  max,
  suffix,
}: {
  setting: 'aheadDays' | 'threadWarnAfter';
  label: string;
  initial: number;
  min: number;
  max: number;
  suffix: string;
}) {
  const [value, setValue] = useState(String(initial));
  const [saved, setSaved] = useState(initial);
  const { run, pending } = useAction(setNumberSetting);
  const n = Number(value);
  const valid = Number.isInteger(n) && n >= min && n <= max;
  const id = `num-${setting}`;
  return (
    <form
      className="row"
      style={{ gap: 8 }}
      onSubmit={async (e) => {
        e.preventDefault();
        if (valid && (await run(setting, n))) setSaved(n);
      }}
    >
      <label htmlFor={id} className="label">
        {label}
      </label>
      <input
        id={id}
        className="input mono"
        style={{ width: 64, height: 28 }}
        inputMode="numeric"
        value={value}
        onChange={(e) => setValue(e.target.value.replace(/[^\d]/g, '').slice(0, 2))}
        aria-invalid={!valid || undefined}
      />
      <span className="small faint">{suffix}</span>
      <button type="submit" className="btn btn-sm" disabled={!valid || n === saved || pending}>
        {pending ? 'Saving…' : 'Save'}
      </button>
    </form>
  );
}
