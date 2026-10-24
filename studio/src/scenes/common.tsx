import React from 'react';
import { W, H, OVER, C } from '../design/tokens.ts';
import { hashNoise } from '../motion/motion.ts';
import { Stickman, type Face } from '../rig/Stickman.tsx';
import { poseByName, lerpPose, POSES } from '../rig/rig.ts';
import { alive, moodFor, poseChangeT, eyeLine } from '../rig/life.ts';
import type { SceneCtx } from './ctx.ts';
import type { CharSpec } from '../timing/timeline.ts';
import { resolveStyle } from '../ui/style.ts';

/** The protagonist (char id 'you') wears the kit's character variant in every scene. */
export const PROTAGONIST_ID = 'you';
export function variantFor(ctx: SceneCtx, c: CharSpec) {
  if ((c as { look?: string }).look) return (c as { look?: string }).look as never;
  return c.id === PROTAGONIST_ID && c.tint !== 'red' ? resolveStyle(ctx.tl).kit.character : undefined;
}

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
/** Standing figure height: >= 22 % of the frame (establishing shots may pass sizeMul < 1). */
export const FIGURE_H = 0.235 * H;

/** Soft contact shadow: a radial-gradient pool under the feet, pushed away from the key light. */
export const ContactShadow: React.FC<{ id: string; cx: number; y: number; size: number; lightX?: number; o?: number }> = ({ id, cx, y, size, lightX, o = 0.55 }) => {
  const push = lightX === undefined ? 0 : Math.max(-0.12, Math.min(0.12, (cx - lightX) / W * 0.18)) * size;
  return (
    <>
      <defs><RGrad id={id} stops={[[0, '#000', o], [0.55, '#000', o * 0.55], [1, '#000', 0]]} /></defs>
      <ellipse cx={cx + push} cy={y + 4} rx={size * 0.26} ry={size * 0.045} fill={`url(#${id})`} />
    </>
  );
};

/** Renders scene.chars with pose transitions, walk/run cycles, the kit's protagonist variant, an eye line
 *  toward the scene's focal object (`focus`, scene px) and soft contact shadows away from `lightX`. */
export const Chars: React.FC<{ ctx: SceneCtx; floorY: number; defaultX?: number; sizeMul?: number; place?: (c: CharSpec, i: number) => { cx: number; cy: number; size: number } | null; color?: string; shade?: string; walkTravel?: number; focus?: [number, number] | null; lightX?: number }> = ({ ctx, floorY, defaultX = 0.5, sizeMul = 1, place, color, shade, walkTravel = 0.14, focus, lightX }) => {
  const chars = ctx.sc.spec.chars ?? [];
  const knocks = ctx.cueFrames('knock');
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
        const mood = moodFor(face, tense);
        const facing: 1 | -1 = c.facing === 'left' ? -1 : 1;
        const travel = anim === 'walk' || anim === 'run' ? facing * walkTravel * W * (anim === 'run' ? 1.8 : 1) * ctx.p : 0;
        const cx = (placed?.cx ?? (c.x ?? defaultX) * W) + travel;
        const drawSize = placed?.size ?? size;
        const cy = placed?.cy ?? hipForFloor(c.y !== undefined ? c.y * H : floorY, size);
        // eye line: the scene's focal object, else the phone in their own hand
        const target: [number, number] | null = focus ?? (c.prop === 'phone' ? [cx + facing * drawSize * 0.2, cy - drawSize * 0.08] : null);
        const eye = eyeLine({ frame: ctx.local, seed: i, mood, fps: ctx.fps, head: [cx, cy - drawSize * 0.47], facing, focus: anim === 'none' ? target : null, knocks });
        pose = alive(pose, { frame: ctx.local, seed: i * 3 + (c.id.length % 5), mood, knocks, moving: anim !== 'none', fps: ctx.fps, glanceScale: 1 - eye.weight });
        pose = { ...pose, head: pose.head + eye.tilt };
        const blinkPhase = (ctx.local + i * 37) % 97;
        const footY = (placed ? placed.cy + 0.46 * drawSize : (c.y !== undefined ? c.y * H : floorY));
        // appear / vanish: a hard flicker over 8 frames, the way a figure snaps in and out in a film
        const cs = c as { appearAt?: string; vanishAt?: string };
        const inF = cs.appearAt ? ctx.anchor(cs.appearAt, 0) : -1, outF = cs.vanishAt ? ctx.anchor(cs.vanishAt, ctx.dur) : 1e9;
        const flick = (d: number) => (d < 0 ? 0 : d >= 8 ? 1 : (d % 3 === 1 ? 0.2 : 0.85));
        const vis = Math.min(inF < 0 ? 1 : flick(ctx.local - inF), ctx.local < outF ? 1 : 1 - flick(ctx.local - outF));
        if (vis <= 0) return null;
        return (
          <g key={c.id + i} opacity={vis}>
            {!placed && <ContactShadow id={`cs-${ctx.sc.id}-${i}`} cx={cx} y={footY} size={size} lightX={lightX} />}
            <Stickman pose={pose} size={drawSize} cx={cx} cy={cy} facing={facing} face={(face ?? 'neutral') as Face}
              tint={c.tint} prop={c.prop} color={c.tint === 'red' ? '#C9C2C2' : color} shade={shade} variant={variantFor(ctx, c)} lookSide={eye.side}
              sweat={(ctx.local % 45) / 45} phoneGlow={c.prop === 'phone' ? 0.9 + 0.1 * Math.sin(ctx.local / 7) : 0}
              blink={blinkPhase < 4 && face !== 'asleep' && face !== 'shock'} />
          </g>
        );
      })}
    </g>
  );
};

/** A light source with a baked bloom: hot core, inner halo and a wide soft falloff (radial gradients, no blur). */
export const Bloom: React.FC<{ id: string; cx: number; cy: number; r: number; color: string; core?: string; o?: number; ry?: number }> = ({ id, cx, cy, r, color, core = '#FFF6E0', o = 1, ry }) => (
  <>
    <defs>
      <RGrad id={`${id}-w`} stops={[[0, color, 0.34 * o], [0.3, color, 0.14 * o], [1, color, 0]]} />
      <RGrad id={`${id}-i`} stops={[[0, core, 0.9 * o], [0.25, color, 0.55 * o], [1, color, 0]]} />
    </defs>
    <ellipse cx={cx} cy={cy} rx={r * 4} ry={(ry ?? r) * 4} fill={`url(#${id}-w)`} />
    <ellipse cx={cx} cy={cy} rx={r * 1.4} ry={(ry ?? r) * 1.4} fill={`url(#${id}-i)`} />
  </>
);

/** Fluorescent flicker / hum pattern 0..1 (1 = full). Deterministic; `seed` desyncs tubes. */
export function tubeLevel(frame: number, seed: number, flicker: boolean): number {
  const hum = 0.94 + 0.06 * Math.sin(frame * 0.9 + seed);
  if (!flicker) return hum;
  const cyc = (frame + seed * 31) % 140;
  const pat = [1, 0.15, 0.9, 0.1, 0.1, 0.8, 1];
  if (cyc < 14) return hum * pat[Math.floor(cyc / 2)];
  return hum * (0.92 + 0.08 * (hashNoise(Math.floor(frame / 2) + seed) > 0.85 ? 0.4 : 1));
}

/** Pendulum swing angle (deg) of a hanging bulb: a slow damped-free sway with a gust now and then. */
export function swingAngle(frame: number, seed: number, amp = 6): number {
  return amp * (Math.sin(frame / 22 + seed) * 0.8 + Math.sin(frame / 9.7 + seed * 2) * 0.12);
}

/** A bulb on a cord hanging from (x, y0); the bulb swings and carries its bloom with it. */
export const HangingBulb: React.FC<{ id: string; x: number; y0: number; len: number; angle: number; level?: number; color?: string; r?: number; shade?: boolean }> = ({ id, x, y0, len, angle, level = 1, color = '#FFD08A', r = 22, shade }) => {
  const a = (angle * Math.PI) / 180;
  const bx = x + Math.sin(a) * len, by = y0 + Math.cos(a) * len;
  return (
    <g>
      <line x1={x} y1={y0} x2={bx} y2={by - r} stroke="#0A0C18" strokeWidth={4} />
      {shade && <path d={`M${bx - r * 2.2} ${by - r * 0.2} L${bx - r * 0.8} ${by - r * 1.6} L${bx + r * 0.8} ${by - r * 1.6} L${bx + r * 2.2} ${by - r * 0.2} Z`} fill="#1A1E30" transform={`rotate(${-angle} ${bx} ${by})`} />}
      <Bloom id={id} cx={bx} cy={by} r={r * 3.2} color={color} o={level} />
      <circle cx={bx} cy={by} r={r} fill={level > 0.3 ? '#FFF1CC' : '#6A6150'} />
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
