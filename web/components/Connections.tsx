'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { ActionResult } from '@/app/actions';
import { useAction } from './useAction';

export function KeyForm({ action, placeholder = 'Paste your Composio API key', label = 'Composio API key' }: { action: (k: string) => Promise<ActionResult>; placeholder?: string; label?: string }) {
  const [value, setValue] = useState('');
  const { run, pending } = useAction(action);
  const router = useRouter();
  return (
    <form className="reply" onSubmit={async (e) => { e.preventDefault(); if (await run(value)) { setValue(''); router.refresh(); } }}>
      <input type="password" value={value} onChange={(e) => setValue(e.target.value)} placeholder={placeholder} aria-label={label} autoComplete="off" />
      <button className="btn btn-primary" disabled={pending || value.trim().length < 12}>{pending ? <span className="spinner" aria-hidden /> : null}Save key</button>
    </form>
  );
}

/** Asks the server for a Composio sign-in link and opens it. */
export function ConnectButton({ platform, action, children }: { platform: string; action: (p: string) => Promise<ActionResult>; children: React.ReactNode }) {
  const [pending, setPending] = useState(false);
  return (
    <button type="button" className="btn btn-default" disabled={pending} onClick={async () => {
      setPending(true);
      try { const r = await action(platform); if (r.ok && r.message?.startsWith('https://')) window.location.href = r.message; else if (!r.ok) alert(r.error); } finally { setPending(false); }
    }}>{pending ? <span className="spinner" aria-hidden /> : null}{children}</button>
  );
}

export function ChooseAccount({ platform, accountId, label, action, needsIgId }: { platform: string; accountId: string; label: string; needsIgId?: boolean; action: (p: string, a: string, l: string, ig: string) => Promise<ActionResult> }) {
  const [ig, setIg] = useState('');
  const { run, pending } = useAction(action);
  const router = useRouter();
  return (
    <span className="slots">
      {needsIgId && <input value={ig} onChange={(e) => setIg(e.target.value)} placeholder="IG user id (optional)" aria-label="Instagram user id" style={{ maxWidth: 190 }} />}
      <button type="button" className="btn btn-primary" disabled={pending} onClick={async () => { if (await run(platform, accountId, label, ig)) router.refresh(); }}>
        {pending ? <span className="spinner" aria-hidden /> : null}Use this account
      </button>
    </span>
  );
}
