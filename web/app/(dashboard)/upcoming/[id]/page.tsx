import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ActionButton, Countdown, Player, RewriteForm } from '@/components/Client';
import scripts from '@/lib/scripts.json';
import { StatusChip } from '@/components/Cards';
import { cancelRequest, moveVideo, postNow, requestRewrite, setHold } from '@/app/actions';
import { loadAll } from '@/lib/db';
import { duration, episodeLabel, findVideo, isAutovid, nextCheckAt, requestFor, styleLabel, upcoming } from '@/lib/model';
import { dateTime, time } from '@/lib/time';

export default async function UpcomingVideo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data, fetchedAt: now } = await loadAll();
  const v = findVideo(data, id);
  if (!v) redirect('/upcoming');
  if (v.status === 'posted') redirect(`/posted/${id}`);
  const req = requestFor(data, id);
  const list = upcoming(data).filter((x) => x.status === 'scheduled');
  const i = list.findIndex((x) => x.id === id);
  const script = (scripts as Record<string, { lines: { kind: string; vo: string; rule?: number | null; payoff?: number[] | null }[]; poll?: string; teaser?: string }>)[id];
  const KIND: Record<string, string> = { 'phone.thread': 'Phone', 'phone.lock': 'Phone', 'phone.photo': 'Photo', black: 'Dark', face: 'Close-up', looming: 'Creature', tracks: 'Tracks' };
  return (
    <div className="stack-lg">
      <Link href="/upcoming" className="back">← Upcoming</Link>
      <div className="detail">
        <Player src={v.previewUrl} poster={v.posterUrl} title={v.title} emptyText={v.status === 'rendering' || v.status === 'needs_voice' ? 'Being voiced and animated on the studio machine. It appears here as soon as it is finished.' : undefined} />
        <div className="stack">
          <div><div className="eyebrow">{episodeLabel(v)}</div><h1 className="title">{v.title}</h1></div>
          <dl className="facts">
            <div><dt>Posts</dt><dd>{v.slotAt ? <>{dateTime(v.slotAt)} · <Countdown to={v.slotAt} now={now} /></> : 'No slot'}</dd></div>
            <div><dt>Status</dt><dd>{req ? <span className="chip chip-posting">Queued to post at {time(nextCheckAt(now))}</span> : <StatusChip status={v.status} />}</dd></div>
            <div><dt>Length</dt><dd>{duration(v.runtimeSec)}</dd></div>
            <div><dt>Look</dt><dd>{styleLabel(v.style)}</dd></div>
            <div><dt>YouTube</dt><dd>{v.platforms.youtube?.id ? <a href={v.platforms.youtube.url} target="_blank" rel="noreferrer">Uploaded, goes public at the slot</a> : 'Uploads in the 08:00 morning run'}</dd></div>
          </dl>
          {v.status === 'review' ? (
            <div className="actions">
              {v.finalUrl && <a className="btn btn-quiet" href={v.finalUrl} target="_blank" rel="noreferrer" download>Download video</a>}
              <Link className="btn btn-default" href="/factory">Content settings</Link>
            </div>
          ) : (
          <div className="actions">
            {req
              ? <ActionButton action={cancelRequest} args={[req.id, id]} tone="default">Cancel post now</ActionButton>
              : <ActionButton action={postNow} args={[id]} tone="primary" disabled={!v.previewUrl} title={v.previewUrl ? undefined : 'Available once it has been rendered'} confirm={`Post "${v.title}" to Instagram and YouTube right now?`}>Post now</ActionButton>}
            {v.status === 'held'
              ? <ActionButton action={setHold} args={[id, false]}>Release hold</ActionButton>
              : <ActionButton action={setHold} args={[id, true]}>Hold</ActionButton>}
            <ActionButton action={moveVideo} args={[id, -1]} disabled={i <= 0} title="Swap with the video before it">Move earlier</ActionButton>
            <ActionButton action={moveVideo} args={[id, 1]} disabled={i < 0 || i >= list.length - 1} title="Swap with the video after it">Move later</ActionButton>
            {v.finalUrl && <a className="btn btn-quiet" href={v.finalUrl} target="_blank" rel="noreferrer" download>Download video</a>}
          </div>
          )}
          {v.status === 'review' ? <p className="hint">A test animated auto vid. It has no slot and is never posted. If you like it, switch Content to Animated auto vids on the Daily videos page.</p> : <p className="hint">Post now sends it to Instagram at the next hourly check, and to YouTube too when YouTube&apos;s daily upload limit allows. Hold stops it posting until you release it.</p>}
          {v.synopsis && <section><h2 className="h2">Story</h2><p>{v.synopsis}</p></section>}
          {v.rules.length > 0 && <section><h2 className="h2">Rules</h2><ol className="rules">{v.rules.map((r) => <li key={r.n}>{r.text}</li>)}</ol></section>}
          {v.teaser && <section><h2 className="h2">Ends with</h2><p className="muted">&ldquo;{v.teaser}&rdquo;</p></section>}
        </div>
      </div>
      {!isAutovid(v) && <section className="card stack">
        <div className="card-head"><h2>Script</h2><span className="muted">{script ? `${script.lines.length} shots` : ''}</span></div>
        {script ? (
          <ol className="script">
            {script.lines.map((l, k) => (
              <li key={k}><span className="scene-tag">{KIND[l.kind] ?? l.kind}</span><span className={l.rule ? 'rule-line' : l.payoff?.length ? 'payoff-line' : ''}>{l.vo}</span></li>
            ))}
            {script.poll && <li><span className="scene-tag">Poll</span><span className="end">{script.poll}</span></li>}
            {script.teaser && <li><span className="scene-tag">Ending</span><span className="end">{script.teaser}</span></li>}
          </ol>
        ) : <p className="muted">The script appears here once the episode is written.</p>}
        <p className="hint">Orange lines set a rule, green lines pay one off. Not happy with it? Ask for a rewrite and the next check rewrites, re-voices and re-renders it before its slot.</p>
        <RewriteForm vaultId={id} action={requestRewrite} />
      </section>}
    </div>
  );
}
