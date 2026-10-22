import type { Metadata } from 'next';
import { Card, Empty, Badge } from '@/components/ui';
import { loadAll } from '@/lib/db';
import { pct } from '@/lib/format';

export const metadata: Metadata = { title: 'Retention' };

function Curve({ pts, w = 520, h = 140 }: { pts: { x?: number; y?: number }[]; w?: number; h?: number }) {
  const d = pts.filter((p) => p.x != null && p.y != null).map((p, i) => `${i ? 'L' : 'M'}${(p.x! * w).toFixed(1)},${(h - Math.min(1.2, p.y!) / 1.2 * h).toFixed(1)}`).join(' ');
  return <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} role="img" aria-label="Audience retention curve"><path d={d} fill="none" stroke="var(--accent)" strokeWidth={2} /></svg>;
}

export default async function RetentionPage() {
  const { data } = await loadAll();
  const rows = data.retention.map((d) => ({ id: d.id, ...d.data }));
  const holds = rows.map((r) => r.hold3s).filter((x): x is number => typeof x === 'number').sort((a, b) => a - b);
  const median = holds.length ? holds[Math.floor(holds.length / 2)] : null;
  if (!rows.length) return <Card title="Retention Lab"><Empty title="No retention data yet">YouTube retention arrives about two days after posting. Instagram does not expose retention curves, so only YouTube videos appear here.</Empty></Card>;
  return (
    <div className="grid cols-2">
      {rows.map((r) => (
        <Card key={r.id} title={r.id} meta={median != null && (r.hold3s ?? 1) < median ? <Badge tone="warn">3-second hold below median</Badge> : <span className="mono faint">3 s hold {pct(r.hold3s)}</span>}>
          <Curve pts={r.curve ?? []} />
          {r.biggestDrop && <p className="faint">Biggest drop at {r.biggestDrop.atSec?.toFixed(1)} s ({pct(r.biggestDrop.delta)}): “{r.biggestDrop.line}”</p>}
        </Card>
      ))}
    </div>
  );
}
