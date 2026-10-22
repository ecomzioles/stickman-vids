import type { Metadata } from 'next';
import { Card, Empty, Badge } from '@/components/ui';
import { loadAll } from '@/lib/db';
import { compact, pct } from '@/lib/format';

export const metadata: Metadata = { title: 'Hook A/B' };

export default async function HooksPage() {
  const { data } = await loadAll();
  const vault = data.vault.map((d) => ({ id: d.id, ...d.data })).filter((v) => v.hook);
  const tests = new Map(data.abtests.map((d) => [d.id, d.data]));
  if (!vault.length) return <Card title="Hook A/B"><Empty title="No hooks yet">Every story gets five hook candidates scored by the critic; the best one is used and the other four wait here for testing.</Empty></Card>;
  return (
    <div className="stack">
      {vault.map((v) => {
        const t = tests.get(v.id);
        const min = t?.minSample ?? 500;
        return (
          <Card key={v.id} title={v.title ?? v.id} meta={<span className="mono faint">hook score {v.scores?.hook ?? '—'}</span>}>
            <div className="stack-sm">
              <div className="row"><Badge tone="accent">Used</Badge><strong>{v.hook}</strong></div>
              {(v.hookAlternatives ?? []).map((h, i) => (
                <div key={i} className="row"><Badge tone="outline">{h.pattern ?? 'alt'}</Badge><span>{h.text}</span><span className="spacer" /><span className="mono faint">{(h as { score?: number }).score ?? ''}</span></div>
              ))}
              {t?.variants?.length ? (
                <div className="table-wrap"><table className="table"><thead><tr><th>Variant</th><th>3 s hold</th><th>Views 24 h</th><th>n</th></tr></thead><tbody>
                  {t.variants.map((x, i) => (<tr key={i}><td>{x.text}</td><td className="mono">{pct(x.hold3s)}</td><td className="mono">{compact(x.views24h)}</td><td className="mono">{x.n ?? '—'}</td></tr>))}
                </tbody></table>
                <p className="faint">{t.variants.every((x) => (x.n ?? 0) >= min) ? `Winner: ${t.winner ?? '—'} (confidence ${pct(t.confidence)})` : `Not enough data yet (each variant needs n ≥ ${min}).`}</p></div>
              ) : <p className="faint">Not tested yet.</p>}
            </div>
          </Card>
        );
      })}
    </div>
  );
}
