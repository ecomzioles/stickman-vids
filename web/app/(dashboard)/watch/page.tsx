import type { Metadata } from 'next';
import Link from 'next/link';
import { Card, Empty, StyleChip } from '@/components/ui';
import { PreviewPlayer } from '@/components/PreviewPlayer';
import { loadAll } from '@/lib/db';
import { dateTime } from '@/lib/time';

export const metadata: Metadata = { title: 'Watch' };

export default async function WatchPage() {
  const { data } = await loadAll();
  const posts = data.posts.map((d) => ({ id: d.id, ...d.data })).sort((a, b) => (b.publishedAt ?? b.createdAt ?? 0) - (a.publishedAt ?? a.createdAt ?? 0));
  const upcoming = data.vault.map((d) => ({ id: d.id, ...d.data })).filter((v) => v.previewUrl && v.status !== 'published').sort((a, b) => (a.slotAt ?? 9e15) - (b.slotAt ?? 9e15));
  const when = (ms?: number | null) => (ms ? new Date(ms).toLocaleString('en-GB', { timeZone: 'Europe/London', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'unscheduled');
  const withVideo = posts.filter((p) => p.videoUrl);
  return (
    <div className="stack">
      {upcoming.length > 0 && (
        <Card title="Coming up" meta={<span className="faint">made ahead, not posted yet</span>}>
          <div className="grid cols-4">{upcoming.map((v) => (
            <div key={v.id} className="stack-sm"><PreviewPlayer src={v.previewUrl ?? null} srcNoCaps={v.previewNoCapsUrl ?? null} poster={v.stills?.[0]?.url ?? (v as { posterUrl?: string }).posterUrl ?? null} title={v.title ?? v.id} /><Link href={`/vault/${v.id}`}>{v.title ?? v.id}</Link><span className="muted">{v.status === 'scheduled' ? `Posts ${when(v.slotAt)}` : v.status} · {v.runtimeSec ? `${Math.round(v.runtimeSec)} s` : ''}</span></div>
          ))}</div>
        </Card>
      )}
      <Card title="Posted videos" meta={<span className="mono faint">{withVideo.length}</span>}>
        {!withVideo.length ? <Empty title="No videos uploaded yet">Every run uploads a 720p copy of the finished video here so you can watch it, even before the platforms finish processing.</Empty> : (
          <div className="grid cols-4">{withVideo.map((p) => (
            <div key={p.id} className="stack-sm">
              <PreviewPlayer src={p.videoUrl ?? null} srcNoCaps={null} poster={p.posterUrl ?? null} title={p.title ?? p.id} />
              <div className="row"><StyleChip style={(p as { style?: string }).style} /><span className="faint">{dateTime(p.publishedAt ?? p.createdAt)}</span></div>
              <span>{p.title}</span>
            </div>
          ))}</div>
        )}
      </Card>
    </div>
  );
}
