'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { compact, full } from '@/lib/format';
import { DURATION, dateTime, shortDate, startOfLondonDay } from '@/lib/time';
import type { Platform } from '@/lib/types';

export interface ChartPoint {
  ts: number;
  total: number | null;
  by: Record<Platform, number | null>;
}
export interface ChartDay {
  day: string;
  ts: number;
  total: number;
  by: Record<Platform, number>;
}

const NAME: Record<Platform, string> = { instagram: 'Instagram', youtube: 'YouTube', tiktok: 'TikTok' };
const COLOR: Record<Platform, string> = { instagram: 'var(--ig)', youtube: 'var(--yt)', tiktok: 'var(--tt)' };
const H = 240;
const PAD = { l: 44, r: 10, t: 12, b: 26 };

function niceMax(v: number): number {
  if (v <= 0) return 10;
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / exp;
  const step = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((x) => f <= x) ?? 10;
  return step * exp;
}

export function ViewsChart({ points, days, platforms }: { points: ChartPoint[]; days: ChartDay[]; platforms: Platform[] }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [mode, setMode] = useState<'total' | 'daily'>('total');
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => setW(Math.floor(entries[0].contentRect.width)));
    ro.observe(el);
    setW(Math.floor(el.getBoundingClientRect().width));
    return () => ro.disconnect();
  }, []);

  const pl = platforms.length ? platforms : (['instagram', 'youtube'] as Platform[]);
  const innerW = Math.max(10, w - PAD.l - PAD.r);
  const innerH = H - PAD.t - PAD.b;

  const model = useMemo(() => {
    if (mode === 'total') {
      const xs = points.map((p) => p.ts);
      const t0 = xs[0] ?? 0;
      const t1 = xs.at(-1) ?? 1;
      const span = Math.max(1, t1 - t0);
      const max = niceMax(Math.max(...points.map((p) => p.total ?? pl.reduce((s, k) => s + (p.by[k] ?? 0), 0)), 1));
      const x = (t: number) => PAD.l + ((t - t0) / span) * innerW;
      const y = (v: number) => PAD.t + innerH - (v / max) * innerH;
      // Stacked areas: each platform sits on top of the ones before it.
      const layers = pl.map((k, i) => {
        const top = points.map((p) => pl.slice(0, i + 1).reduce((s, kk) => s + (p.by[kk] ?? 0), 0));
        const base = points.map((p) => pl.slice(0, i).reduce((s, kk) => s + (p.by[kk] ?? 0), 0));
        const line = top.map((v, j) => `${j ? 'L' : 'M'}${x(points[j].ts).toFixed(1)},${y(v).toFixed(1)}`).join('');
        const area =
          line +
          base
            .map((v, j) => [x(points[j].ts), y(v)] as const)
            .reverse()
            .map(([a, b]) => `L${a.toFixed(1)},${b.toFixed(1)}`)
            .join('') +
          'Z';
        return { k, line, area };
      });
      // Day ticks at London midnight.
      const ticks: { x: number; label: string }[] = [];
      if (points.length) {
        let d = startOfLondonDay(t0) + DURATION.DAY;
        const every = Math.max(1, Math.ceil((span / DURATION.DAY) / Math.max(1, innerW / 64)));
        let i = 0;
        while (d <= t1) {
          if (i % every === 0) ticks.push({ x: x(d), label: shortDate(d) });
          d = startOfLondonDay(d + DURATION.DAY + 2 * DURATION.HOUR);
          i++;
        }
      }
      return { kind: 'total' as const, x, y, max, layers, ticks, xs: points.map((p) => x(p.ts)) };
    }
    const n = days.length;
    const band = innerW / Math.max(1, n);
    const max = niceMax(Math.max(...days.map((d) => d.total), 1));
    const y = (v: number) => PAD.t + innerH - (v / max) * innerH;
    const barW = Math.max(4, Math.min(28, band * 0.62));
    const bars = days.map((d, i) => {
      const cx = PAD.l + band * i + band / 2;
      let acc = 0;
      const segs = pl.map((k) => {
        const v = d.by[k] ?? 0;
        const y0 = y(acc);
        acc += v;
        return { k, y: y(acc), h: Math.max(0, y0 - y(acc)) };
      });
      return { cx, segs };
    });
    const every = Math.max(1, Math.ceil(n / Math.max(1, innerW / 56)));
    const ticks = days.map((d, i) => ({ x: bars[i].cx, label: shortDate(d.ts), show: (n - 1 - i) % every === 0 })).filter((t) => t.show);
    return { kind: 'daily' as const, y, max, bars, barW, ticks, xs: bars.map((b) => b.cx) };
  }, [mode, points, days, pl, innerW, innerH]);

  const count = mode === 'total' ? points.length : days.length;
  const enough = mode === 'total' ? points.length >= 2 : days.length >= 1;

  const pick = (clientX: number) => {
    const el = wrap.current;
    if (!el || !model.xs.length) return;
    const px = clientX - el.getBoundingClientRect().left;
    let best = 0;
    for (let i = 1; i < model.xs.length; i++) if (Math.abs(model.xs[i] - px) < Math.abs(model.xs[best] - px)) best = i;
    setHover(best);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (!count) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      setHover((h) => {
        const cur = h ?? (e.key === 'ArrowRight' ? -1 : count);
        return Math.max(0, Math.min(count - 1, cur + (e.key === 'ArrowRight' ? 1 : -1)));
      });
    } else if (e.key === 'Escape') setHover(null);
  };

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * model.max);
  const tip = hover !== null && hover < count ? hover : null;
  const tipData =
    tip === null
      ? null
      : mode === 'total'
        ? { label: dateTime(points[tip].ts), by: points[tip].by, total: points[tip].total }
        : { label: `${shortDate(days[tip].ts)} · views gained`, by: days[tip].by as Record<Platform, number | null>, total: days[tip].total };
  const tipX = tip !== null ? model.xs[tip] : 0;
  const lastTotal = points.at(-1)?.total ?? null;

  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
        <div className="legend" aria-hidden="true">
          {pl.map((k) => (
            <span key={k} style={{ color: COLOR[k] }}>
              <i />
              <span className="muted">{NAME[k]}</span>
            </span>
          ))}
        </div>
        <div className="seg" role="group" aria-label="Chart mode">
          <button type="button" aria-pressed={mode === 'total'} onClick={() => { setMode('total'); setHover(null); }}>
            Cumulative
          </button>
          <button type="button" aria-pressed={mode === 'daily'} onClick={() => { setMode('daily'); setHover(null); }}>
            Per day
          </button>
        </div>
      </div>
      <div
        ref={wrap}
        className="chart-wrap"
        tabIndex={enough ? 0 : -1}
        role="img"
        aria-label={
          enough
            ? mode === 'total'
              ? `Cumulative views over time across ${count} syncs, now ${full(lastTotal)}. Use the arrow keys to read values.`
              : `Views gained per day for the last ${count} days. Use the arrow keys to read values.`
            : 'No view history yet'
        }
        onPointerMove={(e) => enough && pick(e.clientX)}
        onPointerLeave={() => setHover(null)}
        onKeyDown={onKey}
        onBlur={() => setHover(null)}
      >
        {!enough ? (
          <div className="empty center" style={{ height: '100%', justifyContent: 'center' }}>
            <strong>No view history yet</strong>
            <div>The chart fills in after the first metrics sync. The studio reads view counts after every run, about three times a day.</div>
          </div>
        ) : w > 0 ? (
          <svg width={w} height={H} aria-hidden="true">
            {yTicks.map((v, i) => (
              <g key={i}>
                <line x1={PAD.l} x2={w - PAD.r} y1={model.y(v)} y2={model.y(v)} stroke="var(--chart-grid)" strokeDasharray={i === 0 ? undefined : '2 3'} />
                <text x={PAD.l - 8} y={model.y(v) + 4} textAnchor="end">
                  {compact(v)}
                </text>
              </g>
            ))}
            {model.ticks.map((t, i) => (
              <text key={i} x={t.x} y={H - 6} textAnchor="middle">
                {t.label}
              </text>
            ))}
            {model.kind === 'total'
              ? model.layers.map((l) => (
                  <g key={l.k}>
                    <path d={l.area} fill={COLOR[l.k]} fillOpacity={0.12} />
                    <path d={l.line} fill="none" stroke={COLOR[l.k]} strokeWidth={1.5} strokeLinejoin="round" />
                  </g>
                ))
              : model.bars.map((b, i) => (
                  <g key={i} opacity={tip === null || tip === i ? 1 : 0.45}>
                    {b.segs.map((s) => (
                      <rect key={s.k} x={b.cx - model.barW / 2} y={s.y} width={model.barW} height={s.h} fill={COLOR[s.k]} fillOpacity={0.85} />
                    ))}
                  </g>
                ))}
            {tip !== null && model.kind === 'total' && (
              <g>
                <line x1={tipX} x2={tipX} y1={PAD.t} y2={PAD.t + innerH} stroke="var(--line-strong)" />
                {pl.map((k, i) => {
                  const v = pl.slice(0, i + 1).reduce((s, kk) => s + (points[tip].by[kk] ?? 0), 0);
                  return <circle key={k} cx={tipX} cy={model.y(v)} r={3.5} fill="var(--raised)" stroke={COLOR[k]} strokeWidth={1.5} />;
                })}
              </g>
            )}
          </svg>
        ) : null}
        {tipData && (
          <div className="chart-tip" style={tipX > w * 0.6 ? { right: w - tipX + 12 } : { left: tipX + 12 }}>
            <div className="t">{tipData.label}</div>
            {pl.map((k) => (
              <div className="r" key={k}>
                <span className={`dot ${k}`} />
                {NAME[k]}
                <span className="num">{full(tipData.by[k])}</span>
              </div>
            ))}
            <div className="r" style={{ borderTop: '1px solid var(--line)', paddingTop: 4, marginTop: 2 }}>
              <span style={{ width: 8 }} />
              Total
              <span className="num">{full(tipData.total)}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function Sparkline({ values, width = 200, height = 48, label }: { values: { ts: number; views: number }[]; width?: number; height?: number; label: string }) {
  if (values.length < 2) return null;
  const t0 = values[0].ts;
  const t1 = values.at(-1)!.ts;
  const max = Math.max(...values.map((v) => v.views), 1);
  const x = (t: number) => ((t - t0) / Math.max(1, t1 - t0)) * width;
  const y = (v: number) => height - 2 - (v / max) * (height - 6);
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${x(v.ts).toFixed(1)},${y(v.views).toFixed(1)}`).join('');
  const hours = Math.round((t1 - t0) / DURATION.HOUR);
  return (
    <svg className="spark" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label={`${label}: ${full(values.at(-1)!.views)} views over ${hours} hours`}>
      <path d={`${d}L${width},${height}L0,${height}Z`} fill="var(--accent)" fillOpacity={0.1} />
      <path d={d} fill="none" stroke="var(--accent)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
