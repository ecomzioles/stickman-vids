// The Supabase "factory" gateway: the only way to delete or upload video files (anonymous storage writes are off).
// Server only. The gateway key lives in the database's private secrets and is read with the dashboard token.
import { callRpc } from './db';
import { liveConfig } from './config';

export async function factoryCall<T = any>(action: string, body: Record<string, unknown> = {}): Promise<T> {
  const cfg = liveConfig(); if (!cfg) throw new Error('Database is not configured');
  const key = await callRpc<string | null>('night_secret_get', { p_key: 'factory_key' });
  if (!key) throw new Error('factory key missing');
  const res = await fetch(`${cfg.url}/functions/v1/factory`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-factory-key': key },
    body: JSON.stringify({ action, ...body }), cache: 'no-store', signal: AbortSignal.timeout(20_000),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(String(j?.error ?? `HTTP ${res.status}`).slice(0, 200));
  return j as T;
}
