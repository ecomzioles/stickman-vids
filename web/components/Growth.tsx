// Views over time as an animated area chart (server-rendered SVG, no chart library).
export function Growth({ points }: { points: { t: number; v: number }[] }) {
  if (points.length < 2) return <p className="muted">The chart fills in as stats are refreshed every hour.</p>;
  const W = 1000, H = 180, P = 8;
  const t0 = points[0].t, t1 = points[points.length - 1].t, vmax = Math.max(...points.map((p) => p.v)), vmin = Math.min(...points.map((p) => p.v));
  const x = (t: number) => P + ((t - t0) / Math.max(1, t1 - t0)) * (W - 2 * P);
  const y = (v: number) => H - P - ((v - vmin) / Math.max(1, vmax - vmin)) * (H - 2 * P - 10);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const last = points[points.length - 1];
  return (
    <svg className="spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`Views grew from ${vmin} to ${vmax}`}>
      <defs>
        <linearGradient id="sparkLine" x1="0" x2="1"><stop offset="0" stopColor="#7CF3FF" /><stop offset=".6" stopColor="#A78BFA" /><stop offset="1" stopColor="#FF5C9A" /></linearGradient>
        <linearGradient id="sparkFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#7CF3FF" stopOpacity=".28" /><stop offset="1" stopColor="#7CF3FF" stopOpacity="0" /></linearGradient>
      </defs>
      <path className="area" d={`${line} L${x(last.t).toFixed(1)},${H} L${x(t0).toFixed(1)},${H} Z`} />
      <path className="line" d={line} vectorEffect="non-scaling-stroke" />
      <circle className="dotp" cx={x(last.t)} cy={y(last.v)} r="5" />
    </svg>
  );
}
