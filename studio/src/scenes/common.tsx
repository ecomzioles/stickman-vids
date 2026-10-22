import React from 'react';
import { W, H, OVER, C } from '../design/tokens.ts';
import { hashNoise } from '../motion/motion.ts';
import { Stickman, type Face } from '../rig/Stickman.tsx';
import { poseByName, lerpPose, POSES } from '../rig/rig.ts';
import { alive, moodFor, poseChangeT } from '../rig/life.ts';
import type { SceneCtx } from './ctx.ts';
import type { CharSpec } from '../timing/timeline.ts';

export const SceneSvg: React.FC<{ children: React.ReactNode; bg?: string; style?: React.CSSProperties }> = ({ children, bg, style }) => (
  <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: 'absolute', inset: 0, overflow: 'visible', ...style }}>
    {bg && <rect x={OVER.x} y={OVER.y} width={OVER.w} height={OVER.h} fill={bg} />}
    {children}
  </svg>
);

export const VGrad: React.FC<{ id: string; stops: [number, string, number?][]; x1?: number; y1?: number; x2?: number; y2?: number }> = ({ id, stops, x1 = 0, y1 = 0, x2 = 0, y2 = 1 }) => (
  <linearGradient id={id} x1={x1} y1={y1} x2={x2} y2={y2}>
    {stops.map(([o, c, a], i) => <stop key={i} offset={o} stopColor={c} stopOpacity={a ?? 1} />)}
  </linearGradient>
);

export const RGrad: React.FC<{ id: string; stops: [number, string, number?][]; cx?: number; cy?: number; r?: number; fx?: number; fy?: number }> = ({ id, stops, cx = 0.5, cy = 0.5, r = 0.5, fx, fy }) => (
  <radialGradient id={id} cx={cx} cy={cy} r={r} fx={fx} fy={fy}>
    {stops.map(([o, c, a], i) => <stop key={i} offset={o} stopColor={c} stopOpacity={a ?? 1} />)}
  </radialGradient>
);

/** Full overscan backdrop filled with a vertical gradient. */
export const Backdrop: React.FC<{ id: string; top: string; bottom: string; mid?: string }> = ({ id, top, bottom, mid }) => (
  <>
    <defs><VGrad id={id} stops={mid ? [[0, top], [0.55, mid], [1, bottom]] : [[0, top], [1, bottom]]} /></defs>
    <rect x={OVER.x} y={OVER.y} width={OVER.w} height={OVER.h} fill={`url(#${id})`} />
  </>
);

/** Soft glow ellipse from a radial gradient. */
export const Glow: React.FC<{ id: string; cx: number; cy: number; rx: number; ry?: number; color: string; o?: number; blend?: boolean }> = ({ id, cx, cy, rx, ry, color, o = 0.6 }) => (
  <>
    <defs><RGrad id={id} stops={[[0, color, o], [0.4, color, o * 0.4], [1, color, 0]]} /></defs>
    <ellipse cx={cx} cy={cy} rx={rx} ry={ry ?? rx} fill={`url(#${id})`} />
  </>
);

export const Moon: React.FC<{ cx: number; cy: number; r: number; id: string }> = ({ cx, cy, r, id }) => (
  <g>
    <Glow id={`${id}-h`} cx={cx} cy={cy} rx={r * 4.5} color="#AFC0FF" o={0.35} />
    <circle cx={cx} cy={cy} r={r} fill={C.moon} />
    <circle cx={cx - r * 0.3} cy={cy - r * 0.2} r={r * 0.18} fill="#9AA4D2" opacity={0.6} />
    <circle cx={cx + r * 0.25} cy={cy + r * 0.3} r={r * 0.12} fill="#9AA4D2" opacity={0.5} />
    <circle cx={cx + r * 0.35} cy={cy - r * 0.35} r={r * 0.08} fill="#9AA4D2" opacity={0.5} />
  </g>
);

export const Stars: React.FC<{ x: number; y: number; w: number; h: number; n?: number; seed?: number; frame: number }> = ({ x, y, w, h, n = 40, seed = 3, frame }) => (
  <g>
    {Array.from({ length: n }, (_, i) => {
      const a = (hashNoise(seed + i * 1.7) + 1) / 2, b = (hashNoise(seed * 3 + i * 2.3) + 1) / 2, c = (hashNoise(seed * 7 + i) + 1) / 2;
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(frame / (18 + c * 30) + i));
      return <circle key={i} cx={x + a * w} cy={y + b * h} r={0.8 + c * 1.8} fill="#DDE4FF" opacity={0.25 + 0.5 * tw * c} />;
    })}
  </g>
);

/** Row of building silhouettes, a few lit windows. */
export const Skyline: React.FC<{ x: number; baseY: number; w: number; seed?: number; color?: string; lit?: number }> = ({ x, baseY, w, seed = 5, color = '#0A0E22', lit = 0.12 }) => {
  const n = 8; const bw = w / n;
  return (
    <g>
      {Array.from({ length: n }, (_, i) => {
        const h = 60 + ((hashNoise(seed + i * 3.3) + 1) / 2) * 190;
        const bx = x + i * bw - 4;
        const wins = [] as React.ReactNode[];
        for (let r = 0; r < Math.floor(h / 34); r++) for (let c = 0; c < 3; c++) {
          if ((hashNoise(seed * 11 + i * 17 + r * 5 + c) + 1) / 2 < lit) wins.push(<rect key={`${r}-${c}`} x={bx + 10 + c * (bw / 3.4)} y={baseY - h + 16 + r * 34} width={bw / 6} height={12} fill="#F2C27A" opacity={0.75} />);
        }
        return <g key={i}><rect x={bx} y={baseY - h} width={bw + 8} height={h + 400} fill={color} />{wins}</g>;
      })}
    </g>
  );
};

export const hipForFloor = (floorY: number, size: number) => floorY - 0.46 * size;
export const FIGURE_H = 0.21 * H;

/** Renders scene.chars with pose transitions, walk/run cycles and phone glow. */
export const Chars: React.FC<{ ctx: SceneCtx; floorY: number; defaultX?: number; sizeMul?: number; place?: (c: CharSpec, i: number) => { cx: number; cy: number; size: number } | null; color?: string; shade?: string; walkTravel?: number }> = ({ ctx, floorY, defaultX = 0.5, sizeMul = 1, place, color, shade, walkTravel = 0.14 }) => {
  const chars = ctx.sc.spec.chars ?? [];
  return (
    <g>
      {chars.map((c, i) => {
        const size = FIGURE_H * (c.scale ?? 1) * sizeMul;
        const placed = place?.(c, i);
        const anim = c.anim ?? (c.pose === 'walk' ? 'walk' : c.pose === 'run' ? 'run' : 'none');
        let pose = anim === 'walk' ? poseByName('walk', ctx.local + i * 4) : anim === 'run' ? poseByName('run', ctx.local + i * 2) : (POSES[c.pose] ?? POSES.stand);
        let face = c.face;
        if (c.poseTo) {
          const at = ctx.anchor(c.poseAt, Math.round(ctx.dur * 0.5));
          const to = POSES[c.poseTo] ?? POSES.stand;
          const heavy = Math.abs(to.rot - pose.rot) > 40 || Math.abs(to.y - pose.y) > 0.12;
          pose = lerpPose(pose, to, poseChangeT(ctx.local, at, ctx.fps, heavy));
          // someone who was asleep wakes up with the pose change
          if (face === 'asleep' && ctx.local >= at) face = 'calm';
        }
        const tense = !!(ctx.sc.spec.ruleChip || ctx.sc.spec.knock?.length);
        pose = alive(pose, { frame: ctx.local, seed: i * 3 + (c.id.length % 5), mood: moodFor(face, tense), knocks: ctx.cueFrames('knock'), moving: anim !== 'none', fps: ctx.fps });
        const facing: 1 | -1 = c.facing === 'left' ? -1 : 1;
        const travel = anim === 'walk' || anim === 'run' ? facing * walkTravel * W * (anim === 'run' ? 1.8 : 1) * ctx.p : 0;
        const cx = (placed?.cx ?? (c.x ?? defaultX) * W) + travel;
        const cy = placed?.cy ?? hipForFloor(c.y !== undefined ? c.y * H : floorY, size);
        const blinkPhase = (ctx.local + i * 37) % 97;
        return (
          <g key={c.id + i}>
            <ellipse cx={cx} cy={(placed ? placed.cy + 0.46 * size : floorY) + 4} rx={size * 0.2} ry={size * 0.03} fill="#000" opacity={placed ? 0 : 0.35} />
            <Stickman pose={pose} size={placed?.size ?? size} cx={cx} cy={cy} facing={facing} face={(face ?? 'neutral') as Face}
              tint={c.tint} prop={c.prop} color={c.tint === 'red' ? '#C9C2C2' : color} shade={shade}
              sweat={(ctx.local % 45) / 45} phoneGlow={c.prop === 'phone' ? 0.9 + 0.1 * Math.sin(ctx.local / 7) : 0}
              blink={blinkPhase < 4 && face !== 'asleep' && face !== 'shock'} />
          </g>
        );
      })}
    </g>
  );
};

/** Light cone from a door base spreading toward the bottom of the frame, with optional foot shadows. */
export const LightCone: React.FC<{ id: string; x0: number; x1: number; y: number; y2: number; spread?: number; color?: string; o?: number; shadows?: number; shadowFeet?: [number, number] }> = ({ id, x0, x1, y, y2, spread = 1.9, color = '#F2A33C', o = 0.75, shadows = 0, shadowFeet }) => {
  const w = x1 - x0, cx = (x0 + x1) / 2;
  const bw = w * spread;
  const pts = `${x0},${y} ${x1},${y} ${cx + bw / 2},${y2} ${cx - bw / 2},${y2}`;
  const feet = shadowFeet ?? [cx - w * 0.16, cx + w * 0.12];
  return (
    <g>
      <defs>
        <VGrad id={id} stops={[[0, color, o], [0.35, color, o * 0.45], [1, color, 0.03]]} />
      </defs>
      <polygon points={pts} fill={`url(#${id})`} />
      {shadows > 0 && feet.map((fx, k) => {
        const sw0 = W * 0.05, sw1 = W * 0.11;
        const k2 = (fx - cx) / (w / 2);
        const bx = cx + k2 * (bw / 2);
        return <polygon key={k} points={`${fx - sw0 / 2},${y} ${fx + sw0 / 2},${y} ${bx + sw1 / 2},${y2} ${bx - sw1 / 2},${y2}`} fill="#05060C" opacity={0.85 * shadows} />;
      })}
    </g>
  );
};
