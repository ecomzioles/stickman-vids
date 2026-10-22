import type { Metadata } from 'next';
import { Card, Badge, StatusDot, Meter, Scores, StyleChip, Empty, Delta } from '@/components/ui';
import { STYLE_IDS } from '@/lib/styles';

export const metadata: Metadata = { title: 'Design system' };
const SPACE = [4, 8, 12, 16, 24, 32, 48, 64];
const TYPE = [{ n: 'Display', s: 32 }, { n: 'Title', s: 22 }, { n: 'Heading', s: 16 }, { n: 'Body', s: 14 }, { n: 'Small', s: 12 }];
const COLORS = ['--bg', '--surface', '--line', '--text', '--muted', '--accent'];

export default function DesignPage() {
  return (
    <div className="stack">
      <Card title="Colour tokens"><div className="row-wrap">{COLORS.map((c) => <div key={c} className="stack-sm" style={{ width: 120 }}><div style={{ height: 48, borderRadius: 8, background: `var(${c})`, border: '1px solid var(--line)' }} /><span className="mono faint">{c}</span></div>)}</div></Card>
      <div className="grid cols-2">
        <Card title="Type scale">{TYPE.map((t) => <div key={t.n} style={{ fontSize: t.s, marginBottom: 8 }}>{t.n} · {t.s}px <span className="mono faint">12,480</span></div>)}</Card>
        <Card title="Spacing (4 px grid)">{SPACE.map((s) => <div key={s} className="row" style={{ marginBottom: 6 }}><span className="mono faint" style={{ width: 40 }}>{s}</span><div style={{ width: s * 3, height: 10, background: 'var(--accent)', borderRadius: 2 }} /></div>)}</Card>
      </div>
      <Card title="Components">
        <div className="stack">
          <div className="row-wrap"><button className="btn btn-primary">Primary</button><button className="btn btn-ghost">Ghost</button><button className="btn btn-danger">Danger</button><button className="btn btn-sm btn-ghost">Small</button><button className="btn" disabled>Disabled</button></div>
          <div className="row-wrap"><Badge tone="good">good</Badge><Badge tone="warn">warn</Badge><Badge tone="bad">bad</Badge><Badge tone="accent">accent</Badge><Badge tone="outline">outline</Badge></div>
          <div className="row-wrap"><StatusDot tone="good" /><StatusDot tone="warn" /><StatusDot tone="bad" /><StatusDot tone="off" /><StatusDot tone="live" /><Delta value={12} /><Delta value={-4} /></div>
          <div className="row-wrap">{STYLE_IDS.map((s) => <StyleChip key={s} style={s} />)}</div>
          <Meter value={62} max={100} label="Meter 62 / 100" />
          <Scores scores={{ hook: 8, clarity: 7, payoff: 9, pacing: 6 }} />
          <Empty title="Empty state">Explains what will appear here and what to do next.</Empty>
        </div>
      </Card>
      <Card title="Motion tokens"><p className="faint">Fast 120 ms (hover, toggles) · Base 200 ms (panels, toasts) · Slow 320 ms (drawers). Ease out for entrances, ease in for exits; all motion is disabled under prefers-reduced-motion.</p></Card>
    </div>
  );
}
