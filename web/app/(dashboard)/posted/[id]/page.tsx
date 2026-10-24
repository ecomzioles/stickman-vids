import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Player, ReplyForm } from '@/components/Client';
import { replyToComment } from '@/app/actions';
import { loadAll } from '@/lib/db';
import { comments, duration, episodeLabel, findVideo, fmt, PLATFORM_LABEL, videoViews } from '@/lib/model';
import { dateTime, relative } from '@/lib/time';

export default async function PostedVideo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data, fetchedAt: now } = await loadAll();
  const v = findVideo(data, id);
  if (!v) redirect('/posted');
  const cs = comments(data).filter((c) => c.episodeId === id);
  return (
    <div className="stack-lg">
      <Link href="/posted" className="back">← Posted</Link>
      <div className="detail">
        <Player src={v.previewUrl} poster={v.posterUrl} title={v.title} emptyText="This video now lives on Instagram and YouTube (links below)." />
        <div className="stack">
          <div><div className="eyebrow">{episodeLabel(v)}</div><h1 className="title">{v.title}</h1><p className="muted">Posted {dateTime(v.postedAt)} · {duration(v.runtimeSec)}</p></div>
          <div className="actions"><Link className="btn btn-default" href={`/watch?tab=posted&v=${v.id}`}>Watch in player</Link>{v.finalUrl && <a className="btn btn-quiet" href={v.finalUrl} target="_blank" rel="noreferrer" download>Download video</a>}</div>
          <div className="kpis kpis-2">
            <div className="kpi"><div className="kpi-label">Total views</div><div className="kpi-value">{fmt(videoViews(v))}</div></div>
            {(['instagram', 'youtube'] as const).map((p) => {
              const s = v.platforms[p];
              return (
                <div className="kpi" key={p}>
                  <div className="kpi-label">{PLATFORM_LABEL[p]}</div>
                  <div className="kpi-value">{s?.views != null ? fmt(s.views) : '—'}</div>
                  <div className="kpi-sub">{s?.likes != null ? `${fmt(s.likes)} likes · ${fmt(s.comments ?? 0)} comments` : s?.url ? 'Stats at the next sync' : 'Not posted here'}</div>
                  {s?.url && <a className="kpi-link" href={s.url} target="_blank" rel="noreferrer">Open on {PLATFORM_LABEL[p]} ↗</a>}
                </div>
              );
            })}
          </div>
          <section>
            <h2 className="h2">Comments</h2>
            {cs.length === 0 ? <p className="muted">No comments synced for this video yet.</p> : (
              <ul className="comments">
                {cs.map((c) => (
                  <li key={c.id} className="comment">
                    <div className="comment-head"><span className="strong">{c.author ?? 'Viewer'}</span><span className="muted small">{PLATFORM_LABEL[c.platform as 'instagram'] ?? c.platform} · {relative(c.ts, now)}</span></div>
                    <p>{c.text}</p>
                    {c.reply?.text ? <p className="my-reply">You: {c.reply.text}</p> : c.pendingReply ? <p className="my-reply pending">Sending: {c.pendingReply}</p> : <ReplyForm commentId={c.id} platform={c.platform} action={replyToComment} />}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
