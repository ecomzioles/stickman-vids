import React from 'react';
import { AbsoluteFill, Img, staticFile, useCurrentFrame } from 'remotion';
import { W, H } from '../design/tokens.ts';
import { hashNoise } from '../motion/motion.ts';

/** Radial vignette. strength 0.55 normal, 0.75 on tension beats. */
export const Vignette: React.FC<{ strength?: number }> = ({ strength = 0.55 }) => (
  <AbsoluteFill style={{ pointerEvents: 'none', background: `radial-gradient(ellipse 78% 62% at 50% 46%, rgba(0,0,0,0) 45%, rgba(0,0,0,${strength}) 100%)` }} />
);

/** Deterministic animated film grain: 8 pre-baked noise tiles (public/grain), one per frame % 8. */
export const Grain: React.FC<{ opacity?: number }> = ({ opacity = 0.07 }) => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ pointerEvents: 'none', mixBlendMode: 'overlay', opacity }}>
      <Img src={staticFile(`grain/g${frame % 8}.png`)} style={{ width: W, height: H }} />
    </AbsoluteFill>
  );
};

/** Slow floating dust motes catching the light; seeded, deterministic. */
export const Dust: React.FC<{ count?: number; color?: string; seed?: number; opacity?: number; area?: { x: number; y: number; w: number; h: number } }> = ({ count = 26, color = '#F7D9A8', seed = 1, opacity = 0.55, area = { x: 0, y: 0, w: W, h: H } }) => {
  const frame = useCurrentFrame();
  return (
    <svg width={W} height={H} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      {Array.from({ length: count }, (_, i) => {
        const r0 = hashNoise(seed * 97 + i * 3.1), r1 = hashNoise(seed * 31 + i * 7.7), r2 = hashNoise(seed * 13 + i * 1.9);
        const speed = 0.18 + (r2 + 1) * 0.2;
        const x = area.x + ((r0 + 1) / 2) * area.w + Math.sin(frame / 50 + i) * 14;
        const yRaw = area.y + ((r1 + 1) / 2) * area.h - frame * speed;
        const y = area.y + ((((yRaw - area.y) % area.h) + area.h) % area.h);
        const s = 1.6 + (r2 + 1) * 1.8;
        const tw = 0.4 + 0.6 * Math.abs(Math.sin(frame / 23 + i * 1.3));
        return <circle key={i} cx={x} cy={y} r={s} fill={color} opacity={opacity * tw} />;
      })}
    </svg>
  );
};

/** Soft glow halo made from a radial gradient (cheap "bloom", no blur filter). */
export const Halo: React.FC<{ cx: number; cy: number; r: number; color: string; opacity?: number; id: string; ry?: number }> = ({ cx, cy, r, color, opacity = 0.6, id, ry }) => (
  <>
    <defs>
      <radialGradient id={id}>
        <stop offset="0%" stopColor={color} stopOpacity={opacity} />
        <stop offset="35%" stopColor={color} stopOpacity={opacity * 0.45} />
        <stop offset="100%" stopColor={color} stopOpacity={0} />
      </radialGradient>
    </defs>
    <ellipse cx={cx} cy={cy} rx={r} ry={ry ?? r} fill={`url(#${id})`} style={{ mixBlendMode: 'screen' }} />
  </>
);
