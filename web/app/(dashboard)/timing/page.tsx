import type { Metadata } from 'next';
import { Card, Empty } from '@/components/ui';
import { Act } from '@/components/Act';
import { loadAll } from '@/lib/db';
import { postRows, settingsOf, slotsOf } from '@/lib/derive';
import { londonParts, weekdayName } from '@/lib/time';
import { compact } from '@/lib/format';

export const metadata: Metadata = { title: 'Best time' };

export default async function TimingPage() {
  const { data } = await loadAll();
  const rows = postRows(data).filter((r) => r.post.publishedAt && r.total != null);
  const cell = new Map<string, { sum: number; n: number }>();
  for (const r of rows) { const p = londonParts(r.post.publishedAt!); const k = `${p.weekday}-${p.hour}`; const c = cell.get(k) ?? { sum: 0, n: 0 }; c.sum += r.total!; c.n++; cell.set(k, c); }
  const max = Math.max(1, ...[...cell.values()].map((c) => c.sum / c.n));
  const byHour = Array.from({ length: 24 }, (_, h) => { let s = 0, n = 0; for (let d = 0; d < 7; d++) { const c = cell.get(`${d}-${h}`); if (c) { s += c.sum; n += c.n; } } return { h, avg: n ? s / n : 0, n }; });
  const best = byHour.filter((x) => x.n).sort((a, b) => b.avg - a.avg).slice(0, 3).map((x) => `${String(x.h).padStart(2, '0')}:15`);
  const current = slotsOf(settingsOf(data));
  return (
    <div className="stack">
      <Card title="Views by posting hour (UK)" meta={<span className="faint">average views per post</span>}>
        {!rows.length ? <Empty title="Not enough posts yet">After a week of posting this shows which London hours perform. Until then the studio uses UK peaks: lunch 12:00 to 13:30 and evening 19:00 to 22:00.</Empty> : (
          <div style={{ overflowX: 'auto' }}><table className="table"><thead><tr><th />{Array.from({ length: 24 }, (_, h) => <th key={h} className="mono">{h}</th>)}</tr></thead><tbody>
            {Array.from({ length: 7 }, (_, d) => (<tr key={d}><td>{weekdayName(d)}</td>{Array.from({ length: 24 }, (_, h) => { const c = cell.get(`${d}-${h}`); const v = c ? c.sum / c.n : 0; return <td key={h} title={c ? `${compact(v)} avg, ${c.n} posts` : ''} style={{ background: c ? `color-mix(in srgb, var(--accent) ${Math.round((v / max) * 80)}%, transparent)` : undefined, minWidth: 18 }} />; })}</tr>))}
          </tbody></table></div>
        )}
      </Card>
      <div className="grid cols-2">
        <Card title="Suggested slots">
          <p>Now: <span className="mono">{current.join(', ')}</span></p>
          {best.length >= 2 ? <div className="row"><span className="mono">{best.slice(0, 2).join(', ')}</span><span className="spacer" /><Act name="saveSlots" args={[best.slice(0, 2)]} label="Apply" kind="primary" /></div> : <p className="faint">Needs posts in at least two different hours.</p>}
        </Card>
        <Card title="2 or 3 posts a day?">
          <p className="faint">Three a day needs a third production run (about 60 minutes of studio time and one voice request each) and raises repetitiveness risk on YouTube. With {rows.length} posts measured, two a day stays the recommendation until average views per post hold steady for two weeks.</p>
          <Act name="saveSlots" args={[['13:15', '18:15', '21:15']]} label="Switch to 3 a day (13:15, 18:15, 21:15)" />
        </Card>
      </div>
    </div>
  );
}
