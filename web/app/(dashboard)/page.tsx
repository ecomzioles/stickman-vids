import Link from 'next/link';
import { Player, ActionButton, Countdown } from '@/components/Client';
import { VideoRow } from '@/components/Cards';
import { Growth } from '@/components/Growth';
import { postNow, refreshStats } from '@/app/actions';
import { loadAll } from '@/lib/db';
import { overdue, autopilot, settings, fmt, logLines, nextCheckAt, posted, requestFor, totals, upcoming, videoViews, episodeLabel, PLATFORM_LABEL } from '@/lib/model';
import { relative, when, time } from '@/lib/time';

export default async function Overview() {
  const { data, fetchedAt: now } = await loadAll();
  const t = totals(data);
  const next = upcoming(data, { playable: true }).find((v) => v.status === 'scheduled');
  const ap = autopilot(data);
  const s = settings(data);
  const queue = upcoming(data).slice(0, 4);
  const done = posted(data);
  const best = Math.max(1, ...done.map(videoViews));
  const nextReq = next ? requestFor(data, next.id) : null;
  const late = overdue(data, now);
  const growth = data.metrics.map((d) => d.data as any).filter((m) => m?.ts && m?.totals?.views != null).sort((a, b) => a.ts - b.ts).map((m) => ({ t: m.ts, v: Number(m.totals.views) }));
  const gained = growth.length > 1 ? growth[growth.length - 1].v - (growth.find((g) => g.t >= now - 86_400_000)?.v ?? growth[0].v) : 0;
  return (
    <div className="stack-lg">
      <section className="kpis" aria-label="Totals">
        <div className="kpi"><div className="kpi-label">Total views</div><div className="kpi-value">{fmt(t.views)}</div><div className="kpi-sub">{t.videos} videos posted</div></div>
        {(['instagram', 'youtube'] as const).map((p) => (
          <div className="kpi" key={p}><div className="kpi-label">{PLATFORM_LABEL[p]}</div><div className="kpi-value">{fmt(t.byPlatform[p].views)}</div><div className="kpi-sub">{fmt(t.byPlatform[p].likes)} likes · {fmt(t.byPlatform[p].comments)} comments</div></div>
        ))}
        <div className="kpi"><div className="kpi-label">Stats updated</div><div className="kpi-value small-value">{t.syncedAt ? relative(t.syncedAt, now) : 'Never'}</div><div className="kpi-sub"><ActionButton action={refreshStats} args={[]} tone="quiet">Refresh stats</ActionButton></div></div>
      </section>

      <section className="card">
        <div className="card-head"><h2>Views over time</h2><span className="chip chip-scheduled">{gained > 0 ? `+${fmt(gained)} in 24 h` : 'tracking'}</span></div>
        <Growth points={growth.slice(-200)} />
      </section>

      <section className="card autopilot">
        <div className="card-head"><h2>Autopilot</h2><span className={`chip ${s.paused ? 'chip-held' : 'chip-scheduled'}`}>{s.paused ? 'Paused' : 'On'}</span></div>
        <div className="ap-grid">
          <div><div className="ap-num tabular">{ap.ready}</div><div className="muted small">ready and scheduled</div></div>
          <div><div className="ap-num tabular">{ap.rendering}</div><div className="muted small">rendering now</div></div>
          <div><div className="ap-num tabular">{ap.total}</div><div className="muted small">videos in the queue</div></div>
          <div><div className="ap-num tabular small-value">{ap.lastSlot ? when(ap.lastSlot, now) : '—'}</div><div className="muted small">queue runs until</div></div>
        </div>
        <p className="muted">{s.paused ? 'Nothing posts while paused.' : `Every video posts on its own at ${s.slots.join(', ')} UK. No approval needed. Hold any video you want to skip.`}</p>
        {late.length > 0 && <p className="ap-warn">{late.length} video{late.length > 1 ? 's' : ''} missed {late.length > 1 ? 'their slots' : 'its slot'}. The next check posts {late.length > 1 ? 'them' : 'it'} automatically. <Link href="/studio">See missed posts</Link></p>}
        <div className="actions"><Link className="btn btn-default" href="/calendar">Open calendar</Link><Link className="btn btn-default" href="/studio">Studio status</Link><Link className="btn btn-primary" href="/generate">Generate a video</Link><Link className="btn btn-quiet" href="/settings">Posting times</Link></div>
      </section>

      <div className="grid-2">
        <section className="card">
          <div className="card-head"><h2>Next post</h2>{next?.slotAt && <span className="muted">{when(next.slotAt, now)} · <Countdown to={next.slotAt} now={now} /></span>}</div>
          {next ? (
            <div className="next">
              <Player src={next.previewUrl} poster={next.posterUrl} title={next.title} />
              <div className="stack">
                <div><div className="eyebrow">{episodeLabel(next)}</div><h3 className="title">{next.title}</h3></div>
                {next.synopsis && <p className="muted">{next.synopsis}</p>}
                <div className="actions">
                  {nextReq ? <span className="chip chip-posting">Queued, posts at {time(nextCheckAt(now))}</span> : <ActionButton action={postNow} args={[next.id]} tone="primary" confirm={`Post "${next.title}" at the next check instead of waiting for its slot?`}>Post now</ActionButton>}
                  <Link className="btn btn-default" href={`/upcoming/${next.id}`}>Open</Link>
                </div>
              </div>
            </div>
          ) : <p className="muted">Nothing scheduled. The studio makes a new story when the queue runs low.</p>}
        </section>

        <section className="card">
          <div className="card-head"><h2>Views by video</h2><Link href="/posted" className="muted">All posted</Link></div>
          {done.length ? (
            <ul className="bars">
              {done.slice(0, 8).map((v) => {
                const ig = v.platforms.instagram?.views ?? 0, yt = v.platforms.youtube?.views ?? 0;
                return (
                  <li key={v.id}>
                    <Link href={`/posted/${v.id}`} className="bar-row">
                      <span className="bar-label">{v.night ? `Night ${v.night}` : v.title}</span>
                      <span className="bar-track"><span className="bar ig" style={{ width: `${(ig / best) * 100}%` }} /><span className="bar yt" style={{ width: `${(yt / best) * 100}%` }} /></span>
                      <span className="tabular bar-num">{fmt(ig + yt)}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : <p className="muted">No posts yet.</p>}
          <div className="legend"><span><i className="sw ig" />Instagram</span><span><i className="sw yt" />YouTube</span></div>
        </section>
      </div>

      <div className="grid-2">
        <section className="card">
          <div className="card-head"><h2>Coming up</h2><Link href="/upcoming" className="muted">See all {upcoming(data).length}</Link></div>
          <div className="rows">{queue.map((v) => <VideoRow key={v.id} v={v} now={now} href={`/upcoming/${v.id}`} queued={!!requestFor(data, v.id)} />)}</div>
        </section>
        <section className="card">
          <div className="card-head"><h2>Activity</h2><Link href="/activity" className="muted">All activity</Link></div>
          <ul className="log">{logLines(data, 6).map((l) => <li key={l.id} className={`log-${l.level}`}><span className="muted tabular">{relative(l.ts, now)}</span><span>{l.msg}</span></li>)}</ul>
        </section>
      </div>
    </div>
  );
}
