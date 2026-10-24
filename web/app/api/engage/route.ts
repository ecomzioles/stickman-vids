// Comments + stats. Called every 10 minutes by the database timer (pg_cron + pg_net). The key must match the one the database holds.
import { NextResponse, type NextRequest } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { callRpc } from '@/lib/db';
import { runEngage } from '@/lib/engage';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const given = req.nextUrl.searchParams.get('key') ?? '';
  let expected = '';
  try { expected = (await callRpc<string | null>('night_secret_get', { p_key: 'autopost_key' })) ?? ''; } catch { /* database down */ }
  const a = Buffer.from(given), b = Buffer.from(expected);
  if (!expected || a.length !== b.length || !timingSafeEqual(a, b)) return NextResponse.json({ ok: false, error: 'not authorised' }, { status: 401 });
  try {
    return NextResponse.json(await runEngage());
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message.slice(0, 300) : 'failed' }, { status: 500 });
  }
}
