// Comments + stats. Called every 10 minutes by the database timer.
// The key is the x-autopost-key header, never a query parameter.
import { NextResponse, type NextRequest } from 'next/server';
import { cronAuthorised } from '@/lib/cronauth';
import { runEngage } from '@/lib/engage';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  if (!(await cronAuthorised(req))) return NextResponse.json({ ok: false, error: 'not authorised' }, { status: 401 });
  try {
    return NextResponse.json(await runEngage());
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message.slice(0, 300) : 'failed' }, { status: 500 });
  }
}

export const POST = GET;
