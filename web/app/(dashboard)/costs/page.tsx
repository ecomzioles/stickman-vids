import type { Metadata } from 'next';
import { Card, Empty, Meter } from '@/components/ui';
import { loadAll } from '@/lib/db';
import { compact } from '@/lib/format';

export const metadata: Metadata = { title: 'Costs' };

export default async function CostsPage() {
  const { data } = await loadAll();
  const months = data.costs.map((d) => ({ id: d.id, ...d.data })).sort((a, b) => b.id.localeCompare(a.id));
  const m = months[0];
  if (!m) return <Card title="Cost and capacity"><Empty title="No usage recorded yet">Each run records voice characters (about 2,000 per 2-minute episode, roughly $0.20 on the managed voice account), render minutes, platform quota use and disk.</Empty></Card>;
  const eps = Object.entries(m.byEpisode ?? {});
  return (
    <div className="stack">
      <div className="kpis">
        <div className="kpi"><div className="kpi-label">Voice characters</div><div className="kpi-value">{compact(m.voiceChars)}</div></div>
        <div className="kpi"><div className="kpi-label">Render minutes</div><div className="kpi-value">{compact(m.renderMinutes)}</div></div>
        <div className="kpi"><div className="kpi-label">API calls</div><div className="kpi-value">{compact(m.apiCalls)}</div></div>
        <div className="kpi"><div className="kpi-label">Estimated spend</div><div className="kpi-value">${(m.estSpend ?? 0).toFixed(2)}</div><div className="kpi-sub">{m.id}</div></div>
      </div>
      <div className="grid cols-2">
        <Card title="Quotas">{Object.entries(m.quotas ?? {}).map(([p, q]) => <div key={p} className="stack-sm" style={{ marginBottom: 10 }}><span>{p}</span><Meter value={q?.used ?? null} max={q?.limit ?? 1} tone={(q?.used ?? 0) / (q?.limit ?? 1) > 0.8 ? 'warn' : 'good'} label={`${q?.used ?? 0} / ${q?.limit ?? '—'} per ${q?.period ?? 'day'}`} /></div>)}</Card>
        <Card title="Disk">{m.diskMB != null ? <Meter value={m.diskMB} max={m.diskLimitMB ?? 10000} label={`${compact(m.diskMB)} MB`} /> : <p className="faint">Not reported.</p>}</Card>
      </div>
      <Card title="Per episode" bodyClass="flush">
        <div className="table-wrap"><table className="table"><thead><tr><th>Episode</th><th>Voice chars</th><th>Render min</th><th>Est.</th></tr></thead><tbody>
          {eps.map(([id, e]) => <tr key={id}><td className="mono">{id}</td><td className="mono">{compact(e.voiceChars)}</td><td className="mono">{e.renderMinutes?.toFixed(1) ?? '—'}</td><td className="mono">${(e.est ?? 0).toFixed(2)}</td></tr>)}
        </tbody></table></div>
      </Card>
    </div>
  );
}
