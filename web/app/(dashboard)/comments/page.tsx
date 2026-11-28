import Link from 'next/link';
import { ActionButton, ReplyForm } from '@/components/Client';
import { replyToComment, setAutoReply } from '@/app/actions';
import { loadAll } from '@/lib/db';
import { autoReplyOn, comments, findVideo, PLATFORM_LABEL } from '@/lib/model';
import { relative } from '@/lib/time';

const FILTERS = [['all', 'All'], ['open', 'Waiting'], ['replied', 'Answered'], ['instagram', 'Instagram'], ['youtube', 'YouTube']] as const;

export default async function Comments({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const { f = 'all' } = await searchParams;
  const { data, fetchedAt: now } = await loadAll();
  const all = comments(data);
  const auto = autoReplyOn(data);
  const isOpen = (c: (typeof all)[number]) => !c.reply?.text && !c.pendingReply;
  const viewers = all.filter((c) => !c.self);
  const cs = viewers.filter((c) => f === 'open' ? isOpen(c) : f === 'replied' ? !!c.reply?.text : f === 'instagram' || f === 'youtube' ? c.platform === f : true);
  const open = viewers.filter(isOpen).length;
  return (
    <div className="stack-lg">
      <div className="page-head">
        <h1>Comments</h1>
        <p className="muted">{open ? `${open} viewer comments waiting.` : 'All caught up.'} {all.filter((c) => c.self).length} of our own comments are hidden. Replies run every 10 minutes and never answer @hush_floor.</p>
      </div>
      <section className="card row-between">
        <div><h2 className="h2">Auto-reply</h2><p className="muted small">{all.filter((c) => c.reply?.text).length} answered so far · {all.filter((c) => c.reply?.at && now - c.reply.at < 864e5).length} in the last 24 hours</p></div>
        <ActionButton action={setAutoReply} args={[!auto]} tone={auto ? 'default' : 'primary'}>{auto ? 'Turn off' : 'Turn on'}</ActionButton>
      </section>
      <nav className="filters" aria-label="Filter comments">
        {FILTERS.map(([k, label]) => <Link key={k} href={k === 'all' ? '/comments' : `/comments?f=${k}`} aria-current={f === k ? 'true' : undefined}>{label}</Link>)}
      </nav>
      <section className="card">
        {cs.length === 0 ? <p className="muted">{all.length ? 'Nothing matches this filter.' : 'No comments synced yet.'}</p> : (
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
                  {c.reply?.text ? <p className="my-reply">Replied: {c.reply.text}</p> : c.pendingReply ? <p className="my-reply pending">Sending at the next check: {c.pendingReply}</p> : <ReplyForm commentId={c.id} platform={c.platform} action={replyToComment} />}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
