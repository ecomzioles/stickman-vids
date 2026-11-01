import Link from 'next/link';
import type { Video } from '@/lib/model';
import { duration, episodeLabel, fmt, videoViews } from '@/lib/model';
import { when } from '@/lib/time';

export function Thumb({ v }: { v: Video }) {
  // eslint-disable-next-line @next/next/no-img-element
  return v.posterUrl ? <img className="thumb" src={v.posterUrl} alt="" loading="lazy" /> : <div className="thumb thumb-empty" />;
}

export function StatusChip({ status }: { status: string }) {
  const label: Record<string, string> = { scheduled: 'Scheduled', held: 'On hold', posted: 'Posted', published: 'Posted', posting: 'Posting', draft: 'Draft', failed: 'Failed', rendering: 'Rendering', needs_voice: 'Needs voice', review: 'For review' };
  return <span className={`chip chip-${status}`}>{label[status] ?? status}</span>;
}

/** a small tag for videos that are not stickman horror (today: Animated auto vids) */
export function FormatChip({ v }: { v: Pick<Video, 'format'> }) {
  return v.format === 'autovid' ? <span className="chip chip-autovid" title="Animated auto vid">Autovid</span> : null;
}

export function VideoRow({ v, now, href, queued }: { v: Video; now: number; href: string; queued?: boolean }) {
  const views = videoViews(v);
  return (
    <Link href={href} className="row-link">
      <Thumb v={v} />
      <div className="row-main">
        <div className="row-title">{v.title} <FormatChip v={v} /></div>
        <div className="row-meta">{[episodeLabel(v), duration(v.runtimeSec)].filter(Boolean).join(' · ')}</div>
      </div>
      <div className="row-side">
        {v.status === 'posted' ? (
          <><div className="tabular strong">{fmt(views)}</div><div className="muted small">views</div></>
        ) : (
          <><div className="tabular strong">{v.slotAt ? when(v.slotAt, now) : 'No slot'}</div>{queued ? <span className="chip chip-posting">Posting next check</span> : <StatusChip status={v.status} />}</>
        )}
      </div>
    </Link>
  );
}
