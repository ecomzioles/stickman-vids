import Link from 'next/link';
import { ReplyForm } from '@/components/Client';
import { replyToComment } from '@/app/actions';
import { loadAll } from '@/lib/db';
import { comments, findVideo, PLATFORM_LABEL } from '@/lib/model';
import { relative } from '@/lib/time';

export default async function Comments() {
  const { data, fetchedAt: now } = await loadAll();
  const cs = comments(data);
  const open = cs.filter((c) => !c.reply?.text && !c.pendingReply);
  return (
    <div className="stack-lg">
      <div className="page-head"><h1>Comments</h1><p className="muted">{open.length ? `${open.length} waiting for a reply.` : 'All caught up.'} Replies go out at the next hourly check. The studio also replies to new comments on its own every run.</p></div>
      <section className="card">
        {cs.length === 0 ? <p className="muted">No comments synced yet.</p> : (
          <ul className="comments">
            {cs.map((c) => {
              const v = c.episodeId ? findVideo(data, c.episodeId) : null;
              return (
                <li key={c.id} className="comment">
                  <div className="comment-head">
                    <span className="strong">{c.author ?? 'Viewer'}</span>
                    <span className="muted small">{PLATFORM_LABEL[c.platform as 'instagram'] ?? c.platform} · {relative(c.ts, now)}{v ? <> · on <Link href={`/posted/${v.id}`}>{v.night ? `Night ${v.night}` : v.title}</Link></> : null}</span>
                  </div>
                  <p>{c.text}</p>
                  {c.reply?.text ? <p className="my-reply">You replied: {c.reply.text}</p> : c.pendingReply ? <p className="my-reply pending">Sending at the next check: {c.pendingReply}</p> : <ReplyForm commentId={c.id} platform={c.platform} action={replyToComment} />}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
