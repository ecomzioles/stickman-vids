import type { Metadata } from 'next';
import { Card, Empty, Badge } from '@/components/ui';
import { loadAll } from '@/lib/db';
import { settingsOf } from '@/lib/derive';

export const metadata: Metadata = { title: 'Canon map' };
const list = (v: string[] | string | undefined) => (Array.isArray(v) ? v : v ? [v] : []);

export default async function CanonPage() {
  const { data } = await loadAll();
  const bible = data.bible.find((d) => d.id === 'current')?.data;
  const series = data.series.find((d) => d.id === 'current')?.data as { night?: number } | undefined;
  const warnAfter = Number((settingsOf(data) as { threadWarnAfter?: number }).threadWarnAfter ?? 4);
  if (!bible) return <Card title="Series canon"><Empty title="No story bible yet">The first V2 run writes the bible: the world, the threat and its limits, the rules and who wrote them, and every open thread.</Empty></Card>;
  const night = series?.night ?? 1;
  const rules = bible.ruleSystem ?? [], threads = bible.openThreads ?? [];
  const W = 900, rowH = 46, H = 60 + (rules.length + threads.length + 2) * rowH;
  const x = (n: number) => 160 + Math.min(n, 12) * 58;
  let y = 40;
  return (
    <div className="stack">
      <Card title="Canon map" meta={<span className="faint">set-up ● → paid off ◆, by night</span>}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Rules and threads by night">
          {Array.from({ length: Math.min(12, night + 2) }, (_, i) => <g key={i}><line x1={x(i + 1)} x2={x(i + 1)} y1={20} y2={H - 10} stroke="var(--line)" /><text x={x(i + 1)} y={14} fontSize={11} textAnchor="middle" fill="currentColor" opacity={0.6}>N{i + 1}</text></g>)}
          {rules.map((r, i) => { y += rowH; const a = r.setupIn ?? 1, b = r.paidOffIn; return <g key={`r${i}`}><text x={8} y={y + 4} fontSize={12} fill="currentColor">{(r.rule ?? '').slice(0, 22)}</text><circle cx={x(a)} cy={y} r={6} fill="var(--accent)" />{b ? <><line x1={x(a)} x2={x(b)} y1={y} y2={y} stroke="var(--accent)" /><rect x={x(b) - 6} y={y - 6} width={12} height={12} transform={`rotate(45 ${x(b)} ${y})`} fill="var(--accent)" /></> : null}</g>; })}
          {threads.map((t, i) => { y += rowH; const a = t.openedIn ?? 1, b = t.closedIn ?? t.plannedPayoffNight ?? a; const late = !t.closedIn && night - a > warnAfter; return <g key={`t${i}`}><text x={8} y={y + 4} fontSize={12} fill={late ? '#e0463c' : 'currentColor'}>{(t.thread ?? '').slice(0, 22)}</text><circle cx={x(a)} cy={y} r={5} fill="currentColor" /><line x1={x(a)} x2={x(b)} y1={y} y2={y} stroke="currentColor" strokeDasharray={t.closedIn ? undefined : '4 4'} opacity={0.7} /></g>; })}
        </svg>
      </Card>
      <div className="grid cols-2">
        <Card title="The threat">
          <p><strong>{bible.entity?.what}</strong></p><p className="faint">Wants: {bible.entity?.wants}</p>
          <div className="row-wrap">{list(bible.entity?.can).map((c) => <Badge key={c} tone="outline">can: {c}</Badge>)}{list(bible.entity?.cannot).map((c) => <Badge key={c} tone="warn">cannot: {c}</Badge>)}</div>
        </Card>
        <Card title="Open threads">
          {!threads.length ? <p className="faint">None.</p> : <ul className="stack-sm">{threads.map((t, i) => <li key={i} className="row"><span>{t.thread}</span><span className="spacer" />{!t.closedIn && night - (t.openedIn ?? night) > warnAfter ? <Badge tone="warn">open {night - (t.openedIn ?? night)} nights</Badge> : <span className="faint">payoff night {t.plannedPayoffNight ?? '—'}</span>}</li>)}</ul>}
        </Card>
      </div>
      <Card title="Canon facts"><ol className="stack-sm">{(bible.canon ?? []).map((c, i) => <li key={i}><span className="mono faint">N{c.episode} </span>{c.fact}</li>)}</ol></Card>
    </div>
  );
}
