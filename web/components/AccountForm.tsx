'use client';

import { useState } from 'react';
import { setAccount } from '@/app/actions';
import type { Platform } from '@/lib/types';
import { useAction } from './useAction';

export const HANDLE_CANDIDATES = ['@hushfloor', '@hushfloorhq', '@thehushfloor'];

export function AccountForm({ platform, handle, verified }: { platform: Platform; handle: string; verified: boolean }) {
  const [value, setValue] = useState(handle);
  const [checked, setChecked] = useState(verified);
  const { run, pending } = useAction(setAccount);
  const dirty = value !== handle || checked !== verified;
  const id = `acct-${platform}`;
  return (
    <form
      className="stack-sm"
      style={{ gap: 8 }}
      onSubmit={async (e) => {
        e.preventDefault();
        await run(platform, value, checked);
      }}
    >
      <label htmlFor={id} className="label">
        Chosen handle
      </label>
      <div className="row-wrap" style={{ gap: 8 }}>
        <input id={id} className="input mono" style={{ width: 180 }} value={value} onChange={(e) => setValue(e.target.value)} list={`${id}-list`} placeholder="@hushfloor" />
        <datalist id={`${id}-list`}>
          {HANDLE_CANDIDATES.map((h) => (
            <option key={h} value={h} />
          ))}
        </datalist>
        <div className="row-wrap" style={{ gap: 4 }} aria-label="Candidates">
          {HANDLE_CANDIDATES.map((h) => (
            <button key={h} type="button" className="btn btn-sm btn-ghost mono" aria-pressed={value === h} onClick={() => setValue(h)}>
              {h}
            </button>
          ))}
        </div>
      </div>
      <label className="row small" style={{ gap: 8, cursor: 'pointer' }}>
        <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
        I checked on {platform === 'youtube' ? 'YouTube' : platform === 'instagram' ? 'Instagram' : 'TikTok'} that this handle is ours and the studio is connected to it
      </label>
      <div className="row" style={{ gap: 8 }}>
        <button type="submit" className="btn btn-sm" disabled={!dirty || pending}>
          {pending ? 'Saving…' : 'Save'}
        </button>
        <span className="hint">Availability is not checked here. Verify manually before relying on a handle.</span>
      </div>
    </form>
  );
}
