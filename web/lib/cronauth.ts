// The database timer authenticates with a header, not a query string, so the key
// does not land in request logs.
import { timingSafeEqual } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { callRpc } from './db';

export async function cronAuthorised(req: NextRequest): Promise<boolean> {
  const given = req.headers.get('x-autopost-key') ?? '';
  let expected = '';
  try { expected = (await callRpc<string | null>('night_secret_get', { p_key: 'autopost_key' })) ?? ''; } catch { /* database down */ }
  const a = Buffer.from(given), b = Buffer.from(expected);
  return !!expected && a.length === b.length && timingSafeEqual(a, b);
}
