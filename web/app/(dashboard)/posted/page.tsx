import Link from 'next/link';
import { Thumb } from '@/components/Cards';
import { loadAll } from '@/lib/db';
import { episodeLabel, fmt, posted, totals, videoViews } from '@/lib/model';
import { when } from '@/lib/time';

export default async function Posted() {
  const { data, fetchedAt: now } = await loadAll();
  const list = posted(data);
  const t = totals(data);
  return (
    <div className="stack-lg">
      <div className="page-head"><h1>Posted</h1><p className="muted">{list.length} videos · {fmt(t.views)} views in total. Open one to watch it and see its numbers.</p></div>
      <div className="tiles">
        {list.map((v) => (
          <Link key={v.id} href={`/posted/${v.id}`} className="tile">
            <Thumb v={v} />
            <div className="tile-body">
              <div className="eyebrow">{episodeLabel(v)}</div>
              <div className="row-title">{v.title}</div>
              <div className="tile-stats"><span className="tabular strong">{fmt(videoViews(v))}</span><span className="muted">views · {v.postedAt ? when(v.postedAt, now) : ''}</span></div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
