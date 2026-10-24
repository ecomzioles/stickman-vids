import Link from 'next/link';
import { loadAll } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Viewer votes' };

export default async function VotesPage() {
  const { data } = await loadAll();
  const vault = new Map(data.vault.map((d) => [d.id, d.data as any] as const));
  const polls = data.polls.map((d) => ({ id: d.id, ...(d.data as any) }))
    .map((p) => {
      const v = vault.get(p.id) ?? {};
      const m = String(v.seedComment ?? '').match(/^(.+?) or (.+?)\?/);
      const a = p.a?.label ?? p.options?.a ?? m?.[1] ?? 'A', b = p.b?.label ?? p.options?.b ?? m?.[2] ?? 'B';
      const va = Number(p.votes?.a ?? 0), vb = Number(p.votes?.b ?? 0);
      return { id: p.id, title: v.title ?? p.question ?? p.id, arc: v.arcTag, a, b, va, vb, total: va + vb, slotAt: v.slotAt ?? 0 };
    })
    .filter((p) => p.total > 0)
    .sort((x, y) => y.slotAt - x.slotAt);
  const all = polls.reduce((n, p) => n + p.total, 0);
  return (
    <div className="stack-lg">
      <div className="page-head"><h1>Viewer votes</h1><p className="muted">Every video ends on a choice. These are the picks viewers made in the comments, counted automatically (one vote per person, latest wins).</p></div>
      <section className="kpis kpis-2">
        <div className="kpi"><div className="kpi-label">Votes counted</div><div className="kpi-value">{all}</div></div>
        <div className="kpi"><div className="kpi-label">Polls with votes</div><div className="kpi-value">{polls.length}</div></div>
        <div className="kpi"><div className="kpi-label">Closest race</div><div className="kpi-value small-value">{[...polls].filter((p) => p.total >= 2).sort((x, y) => Math.abs(x.va - x.vb) / x.total - Math.abs(y.va - y.vb) / y.total)[0]?.arc ?? '—'}</div></div>
      </section>
      <section className="card">
        <div className="card-head"><h2>Results</h2></div>
        {polls.length ? polls.map((p) => {
          const pa = Math.round((p.va / p.total) * 100);
          return (
            <div className="vote" key={p.id}>
              <div className="row-between"><Link href={`/posted/${p.id}`} className="strong">{p.title}</Link><span className="faint small">{p.arc} · {p.total} vote{p.total === 1 ? '' : 's'}</span></div>
              <div className="vote-bar">
                {p.va > 0 && <span className="va" style={{ width: `${pa}%` }}>{p.a} {pa}%</span>}
                {p.vb > 0 && <span className="vb" style={{ width: `${100 - pa}%` }}>{100 - pa}% {p.b}</span>}
              </div>
            </div>
          );
        }) : <p className="muted">No votes counted yet. They appear here as viewers pick an option in the comments.</p>}
      </section>
    </div>
  );
}
