import Link from 'next/link';
import { Player } from '@/components/Client';
import { FormatChip, StatusChip, Thumb } from '@/components/Cards';
import { loadAll } from '@/lib/db';
import { duration, episodeLabel, fmt, posted, upcoming, videoViews, type Video } from '@/lib/model';
import { when } from '@/lib/time';

const TABS = [
  { key: 'upcoming', label: 'Coming up' },
  { key: 'posted', label: 'Posted' },
] as const;

export default async function Watch({ searchParams }: { searchParams: Promise<{ tab?: string; v?: string }> }) {
  const sp = await searchParams;
  const { data, fetchedAt: now } = await loadAll();
  const tab = sp.tab === 'posted' ? 'posted' : 'upcoming';
  const list: Video[] = tab === 'posted' ? posted(data) : upcoming(data, { playable: true });
  const current = list.find((v) => v.id === sp.v) ?? list[0];
  const idx = current ? list.indexOf(current) : -1;
  const prev = idx > 0 ? list[idx - 1] : null, next = idx >= 0 && idx < list.length - 1 ? list[idx + 1] : null;
  const href = (v: Video) => `/watch?tab=${tab}&v=${v.id}`;
  return (
    <div className="stack-lg">
      <div className="page-head">
        <h1>Watch</h1>
        <p className="muted">Pick a video from the list to play it here.</p>
      </div>
      <div className="tabs" role="tablist">
        {TABS.map((t) => <Link key={t.key} href={`/watch?tab=${t.key}`} role="tab" aria-selected={tab === t.key} className="tab">{t.label} <span className="muted">{t.key === 'posted' ? posted(data).length : upcoming(data, { playable: true }).length}</span></Link>)}
      </div>
      {!current ? <div className="card"><p className="muted">No videos here yet.</p></div> : (
        <div className="watch">
          <section className="watch-stage">
            <Player key={current.id} src={current.previewUrl} poster={current.posterUrl} title={current.title} />
            <div className="watch-info">
              <div className="eyebrow">{episodeLabel(current)}</div>
              <h2 className="title">{current.title}</h2>
              <p className="muted">{tab === 'posted' ? `${fmt(videoViews(current))} views · posted ${when(current.postedAt, now)}` : current.slotAt ? `Posts ${when(current.slotAt, now)}` : current.status === 'review' ? 'Test video for review: it never posts on its own' : 'Not scheduled'}{current.runtimeSec ? ` · ${duration(current.runtimeSec)}` : ''}</p>
              {current.synopsis && <p className="watch-synopsis">{current.synopsis}</p>}
              <div className="actions">
                {prev && <Link className="btn btn-default" href={href(prev)}>← Previous</Link>}
                {next && <Link className="btn btn-default" href={href(next)}>Next →</Link>}
                <Link className="btn btn-quiet" href={tab === 'posted' ? `/posted/${current.id}` : `/upcoming/${current.id}`}>{tab === 'posted' ? 'Stats and comments' : 'Schedule and controls'}</Link>
                {current.finalUrl && <a className="btn btn-quiet" href={current.finalUrl} target="_blank" rel="noreferrer" download>Download</a>}
              </div>
            </div>
          </section>
          <aside className="playlist" aria-label="Videos">
            <ol>
              {list.map((v, i) => (
                <li key={v.id}>
                  <Link href={href(v)} className="pl-item" aria-current={v.id === current.id ? 'true' : undefined}>
                    <span className="pl-num tabular">{i + 1}</span>
                    <Thumb v={v} />
                    <span className="pl-text">
                      <span className="pl-title">{v.title} <FormatChip v={v} /></span>
                      <span className="pl-meta">{tab === 'posted' ? `${fmt(videoViews(v))} views` : v.slotAt ? when(v.slotAt, now) : 'No slot'}{v.runtimeSec ? ` · ${duration(v.runtimeSec)}` : ''}</span>
                      {tab === 'upcoming' && v.status !== 'scheduled' && <StatusChip status={v.status} />}
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </aside>
        </div>
      )}
    </div>
  );
}
