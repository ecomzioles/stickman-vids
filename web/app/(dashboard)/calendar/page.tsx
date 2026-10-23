import Link from 'next/link';
import { StatusChip } from '@/components/Cards';
import { loadAll } from '@/lib/db';
import { autopilot, episodeLabel, posted, settings, upcoming, type Video } from '@/lib/model';
import { dayLabel, dayKey, londonParts, londonToUtc, time } from '@/lib/time';

export default async function Calendar() {
  const { data, fetchedAt: now } = await loadAll();
  const s = settings(data);
  const ap = autopilot(data);
  const all: Video[] = [...upcoming(data), ...posted(data)];
  const today = londonParts(now);
  const days: { key: string; label: string; slots: { at: number; v?: Video }[] }[] = [];
  const end = Math.max(ap.lastSlot ?? 0, now + 7 * 864e5);
  for (let d = 0; d < 40; d++) {
    const base = londonToUtc(today.year, today.month, today.day, 12, 0) + d * 864e5;
    if (base > end + 864e5) break;
    const p = londonParts(base);
    const slots = s.slots.map((t) => { const [h, m] = t.split(':').map(Number); const at = londonToUtc(p.year, p.month, p.day, h, m); return { at, v: all.find((v) => Math.abs((v.slotAt ?? v.postedAt ?? 0) - at) < 30 * 60_000) }; })
      .filter((x) => x.at > now - 864e5);
    days.push({ key: dayKey(base), label: dayLabel(base, now), slots });
  }
  return (
    <div className="stack-lg">
      <div className="page-head">
        <h1>Calendar</h1>
        <p className="muted">Every posting slot, three a day. Videos post on their own at their time. {ap.ready} ready, {ap.rendering} rendering, {ap.needsVoice} waiting for a voice.</p>
      </div>
      <div className="cal">
        {days.map((d) => (
          <section key={d.key} className="card cal-day">
            <div className="card-head"><h2>{d.label}</h2><span className="muted">{d.slots.filter((x) => x.v).length}/{d.slots.length}</span></div>
            <ul className="cal-list">
              {d.slots.map((x) => (
                <li key={x.at} className={x.at < now ? 'past' : ''}>
                  <span className="tabular cal-time">{time(x.at)}</span>
                  {x.v ? (
                    <Link href={x.v.status === 'posted' ? `/posted/${x.v.id}` : `/upcoming/${x.v.id}`} className="cal-item">
                      <span className="cal-title">{x.v.title}</span>
                      <span className="muted small">{episodeLabel(x.v)}</span>
                      <StatusChip status={x.v.status === 'scheduled' && !x.v.previewUrl ? 'rendering' : x.v.status} />
                    </Link>
                  ) : <span className="faint small">Free slot</span>}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
