import { VideoRow } from '@/components/Cards';
import { loadAll } from '@/lib/db';
import { requestFor, upcoming } from '@/lib/model';
import { dayLabel } from '@/lib/time';

export default async function Upcoming() {
  const { data, fetchedAt: now } = await loadAll();
  const list = upcoming(data);
  const groups = new Map<string, typeof list>();
  for (const v of list) { const k = v.slotAt ? dayLabel(v.slotAt, now) : 'Unscheduled'; groups.set(k, [...(groups.get(k) ?? []), v]); }
  return (
    <div className="stack-lg">
      <div className="page-head"><h1>Upcoming</h1><p className="muted">Every finished video waiting to post. Open one to watch it, post it now, move it or put it on hold.</p></div>
      {list.length === 0 && <div className="card"><p className="muted">Nothing waiting. The next slot run makes a new story.</p></div>}
      {[...groups].map(([day, vs]) => (
        <section key={day} className="card">
          <div className="card-head"><h2>{day}</h2><span className="muted">{vs.length} video{vs.length > 1 ? 's' : ''}</span></div>
          <div className="rows">{vs.map((v) => <VideoRow key={v.id} v={v} now={now} href={`/upcoming/${v.id}`} queued={!!requestFor(data, v.id)} />)}</div>
        </section>
      ))}
    </div>
  );
}
