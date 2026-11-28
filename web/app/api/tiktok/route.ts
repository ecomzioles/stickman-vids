// Box poster. Header auth. GET the next due TikTok item, POST to mark it posted.
import { NextResponse, type NextRequest } from 'next/server';
import { cronAuthorised } from '@/lib/cronauth';
import { callRpc } from '@/lib/db';
import { tiktokCaption } from '@/lib/tiktok';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

type Doc = { id: string; data: any };

export async function GET(req: NextRequest) {
  if (!(await cronAuthorised(req))) return NextResponse.json({ ok: false, error: 'not authorised' }, { status: 401 });
  const raw = await callRpc<Record<string, Doc[]>>('night_read', { p_collections: ['vault'], p_limit: 2000 });
  const now = Date.now();
  const due = (raw.vault ?? [])
    .filter((d) => d.data && !d.data.hold && d.data.finalUrl && !d.data.autopost?.ttDone && d.data.platforms?.tiktok?.status !== 'published')
    .filter((d) => ['scheduled', 'published'].includes(d.data.status) && Number(d.data.slotAt) <= now)
    .sort((a, b) => Number(a.data.slotAt) - Number(b.data.slotAt));
  const next = due[0];
  if (!next) return NextResponse.json({ ok: true, item: null });
  const d = next.data;
  return NextResponse.json({
    ok: true,
    item: {
      episodeId: next.id,
      fileUrl: d.finalUrl,
      caption: d.tiktok?.caption || tiktokCaption({ title: d.title, hook: d.hook, part: d.part, series: d.arcTag }),
      title: d.title ?? next.id,
      part: d.part ?? null,
      series: d.arcTag ?? null,
      slotAt: d.slotAt ?? null,
    },
  });
}

export async function POST(req: NextRequest) {
  if (!(await cronAuthorised(req))) return NextResponse.json({ ok: false, error: 'not authorised' }, { status: 401 });
  const body = await req.json().catch(() => null) as { episodeId?: string; url?: string; id?: string } | null;
  const id = String(body?.episodeId ?? '').slice(0, 40);
  if (!/^hf-[\w-]+$/.test(id) && !/^example-n\d+$/.test(id)) return NextResponse.json({ ok: false, error: 'episodeId required' }, { status: 400 });
  const now = Date.now();
  const rec = { id: body?.id ?? null, url: body?.url ?? null, status: 'published', postedAt: now };
  const raw = await callRpc<Record<string, Doc[]>>('night_read', { p_collections: ['vault', 'posts'], p_limit: 2000 });
  const vault = raw.vault?.find((d) => d.id === id)?.data ?? {};
  const post = raw.posts?.find((d) => d.id === id)?.data ?? {};
  await callRpc('night_bot_write', { p_collection: 'vault', p_id: id, p_data: { platforms: { ...(vault.platforms ?? {}), tiktok: rec }, autopost: { ...(vault.autopost ?? {}), ttDone: true, ttPostedAt: now } }, p_merge: true });
  await callRpc('night_bot_write', { p_collection: 'posts', p_id: id, p_data: { platforms: { ...(post.platforms ?? {}), tiktok: rec } }, p_merge: true }).catch(() => undefined);
  return NextResponse.json({ ok: true, episodeId: id });
}
