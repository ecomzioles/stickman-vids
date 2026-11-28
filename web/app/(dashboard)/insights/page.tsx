import Link from 'next/link';
import { VideoRow } from '@/components/Cards';
import { loadAll } from '@/lib/db';
import { insights, fmt } from '@/lib/model';

export default async function InsightsPage() {
  const { data, fetchedAt: now } = await loadAll();
  const ins = insights(data, now);
  const maxArc = Math.max(1, ...ins.byArc.map((a) => a.views));
  const maxSlot = Math.max(1, ...ins.bySlot.map((s) => s.avg));
  const bestSlot = [...ins.bySlot].sort((a, b) => b.avg - a.avg)[0];
  return (
    <div className="stack-lg">
      <div className="page-head">
        <h1>Insights</h1>
        <p className="muted">Views by series, and by UK hour, only where at least three videos were posted. Midnight batch stamps are left out.</p>
      </div>
      <section className="kpis">
        <div className="kpi"><div className="kpi-label">Best hour (UK)</div><div className="kpi-value small-value">{bestSlot ? bestSlot.slot : '—'}</div><div className="kpi-sub">{bestSlot ? `${fmt(bestSlot.avg)} views · ${bestSlot.videos} videos` : 'Need 3 posts in an hour'}</div></div>
        <div className="kpi"><div className="kpi-label">Best story</div><div className="kpi-value small-value">{ins.byArc[0]?.arc ?? '—'}</div><div className="kpi-sub">{ins.byArc[0] ? `${fmt(ins.byArc[0].views)} views` : ''}</div></div>
        <div className="kpi"><div className="kpi-label">Comments answered</div><div className="kpi-value">{fmt(ins.replies.total)}</div><div className="kpi-sub">{ins.replies.last24h} in the last day · {ins.replies.waiting} waiting</div></div>
      </section>
      <div className="grid-2">
        <section className="card">
          <div className="card-head"><h2>Views by story</h2></div>
          {ins.byArc.length ? <ul className="bars">{ins.byArc.map((a) => (
            <li key={a.arc}><div className="bar-row"><span className="bar-label">{a.arc}</span><span className="bar-track"><span className="bar ig" style={{ width: `${(a.views / maxArc) * 100}%` }} /></span><span className="tabular bar-num">{fmt(a.views)}</span></div></li>
          ))}</ul> : <p className="muted">No posts yet.</p>}
        </section>
        <section className="card">
          <div className="card-head"><h2>Average views by posting time</h2></div>
          {ins.bySlot.length ? <ul className="bars">{ins.bySlot.map((s) => (
            <li key={s.slot}><div className="bar-row"><span className="bar-label">{s.slot} UK</span><span className="bar-track"><span className="bar yt" style={{ width: `${(s.avg / maxSlot) * 100}%` }} /></span><span className="tabular bar-num">{fmt(s.avg)}</span></div></li>
          ))}</ul> : <p className="muted">No posts yet.</p>}
        </section>
      </div>
      <section className="card">
        <div className="card-head"><h2>Top videos</h2><Link href="/posted" className="muted">All posted</Link></div>
        <div className="rows">{ins.top.length ? ins.top.map((v) => <VideoRow key={v.id} v={v} now={now} href={`/posted/${v.id}`} />) : <p className="muted">No posts yet.</p>}</div>
      </section>
    </div>
  );
}
