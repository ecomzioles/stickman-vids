// The tall creature set: a ten-foot, long-limbed thing that has to stoop under doorways.
// One rig (Creature) shared by four scenes: the woods, a cabin interior with a big window,
// a low-angle "looming" reveal with a height ruler, and close-up tracks on the ground.
import React from 'react';
import { W, H, OVER, FONT } from '../design/tokens.ts';
import { SceneSvg, VGrad, RGrad, Chars, Bloom, Moon, Glow, FIGURE_H } from './common.tsx';
import { ramp, type SceneCtx } from './ctx.ts';
import { hashNoise, EASE } from '../motion/motion.ts';

const BODY = '#04050A', MOON = '#9DB4E0', FIRE = '#FF9A4A';
export type CreatureForm = 'antlers' | 'smooth' | 'hollow';

/** Creature height: 10 ft next to a 6 ft protagonist (FIGURE_H). */
export const CREATURE_H = FIGURE_H * 1.68;

export const Creature: React.FC<{
  cx: number; footY: number; size: number; frame: number; fps: number;
  form?: CreatureForm; rim?: string; eyes?: string; lean?: number; tilt?: number; reach?: number; mouth?: number; opacity?: number; facing?: 1 | -1; walking?: boolean;
}> = ({ cx, footY, size, frame, fps, form = 'antlers', rim = MOON, eyes = '#F4F6FF', lean = 0, tilt = 0, reach = 0, mouth = 0, opacity = 1, facing = 1, walking = false }) => {
  const t = frame / fps;
  const breath = Math.sin(t * 2 * Math.PI * 0.22);
  const sway = Math.sin(t * 0.7) * 1.3 + lean * 18;
  const w = size * 0.018;
  const hipY = footY - size * 0.46, shY = footY - size * 0.8 + breath * size * 0.004;
  const headR = size * 0.05;
  const headX = cx + lean * size * 0.18 * facing, headY = shY - headR * 1.5 + lean * size * 0.12;
  const blink = (Math.floor(t * 10) % 53) < 2;
  const L = (x1: number, y1: number, x2: number, y2: number, k: string, mul = 1) => (
    <g key={k}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={rim} strokeOpacity={0.55} strokeWidth={w * 2.1 * mul} strokeLinecap="round" />
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={BODY} strokeWidth={w * mul} strokeLinecap="round" />
    </g>
  );
  // legs: two segments each, knees bent backwards a little (digitigrade)
  // walking: a slow, long stride (one step every 1.7 s, matching the stomp sound); the lifted foot rises
  const ph = walking ? (t / 1.7) * Math.PI : 0;
  const stride = (s: number) => (walking ? Math.sin(ph + (s > 0 ? 0 : Math.PI)) : 0);
  const lift = (s: number) => (walking ? Math.max(0, Math.cos(ph + (s > 0 ? 0 : Math.PI))) * size * 0.03 : 0);
  const knee = (s: number) => [cx + s * size * 0.05 + size * 0.025 + stride(s) * size * 0.05 * facing, footY - size * 0.24 - lift(s)] as const;
  const foot = (s: number) => [cx + s * size * 0.07 + stride(s) * size * 0.11 * facing, footY - lift(s) * 1.6] as const;
  // arms hang to the knees; `reach` swings the near arm forward and up
  const armSwing = Math.sin(t * 0.9) * 0.02;
  const elbow = (s: number) => [cx + s * size * 0.1, shY + size * 0.22] as const;
  const hand = (s: number) => s > 0 && reach > 0
    ? [cx + facing * size * (0.12 + 0.3 * reach), shY + size * (0.42 - 0.38 * reach)] as const
    : [cx + s * size * (0.12 + armSwing), shY + size * 0.46] as const;
  const fingers = (hx: number, hy: number, s: number, k: string) => (
    <g key={k}>{[-1, 0, 1].map(j => L(hx, hy, hx + (s * 0.012 + j * 0.012) * size, hy + size * 0.06, `${k}${j}`, 0.55))}</g>
  );
  return (
    <g opacity={opacity} transform={`rotate(${sway * 0.08} ${cx} ${footY})`}>
      <ellipse cx={cx} cy={footY + 4} rx={size * 0.14} ry={size * 0.014} fill="#000" opacity={0.55} />
      {[-1, 1].map(s => { const [kx, ky] = knee(s), [fx, fy] = foot(s); return <g key={`leg${s}`}>{L(cx + s * size * 0.02, hipY, kx, ky, `t${s}`, 1.15)}{L(kx, ky, fx, fy, `s${s}`)}</g>; })}
      {/* torso: narrow, ribs catching the moon */}
      <path d={`M${cx - size * 0.05} ${shY} Q${cx - size * 0.035} ${(shY + hipY) / 2} ${cx - size * 0.022} ${hipY} L${cx + size * 0.022} ${hipY} Q${cx + size * 0.035} ${(shY + hipY) / 2} ${cx + size * 0.05} ${shY} Z`}
        fill={BODY} stroke={rim} strokeOpacity={0.45} strokeWidth={w * 0.6} />
      {[0, 1, 2, 3].map(i => <path key={i} d={`M${cx - size * 0.033} ${shY + size * (0.05 + i * 0.045)} q ${size * 0.033} ${size * 0.012} ${size * 0.066} 0`} fill="none" stroke={rim} strokeOpacity={0.28} strokeWidth={w * 0.35} />)}
      {[-1, 1].map(s => { const [ex, ey] = elbow(s), [hx, hy] = hand(s); return <g key={`arm${s}`}>{L(cx + s * size * 0.05, shY, ex, ey, `u${s}`)}{L(ex, ey, hx, hy, `f${s}`, 0.85)}{fingers(hx, hy, s, `h${s}`)}</g>; })}
      {L(cx, shY, headX, headY + headR, 'neck', 0.8)}
      <g transform={`rotate(${tilt} ${headX} ${headY})`}>
        {form === 'antlers' && [-1, 1].map(s => (
          <g key={`ant${s}`}>
            {L(headX + s * headR * 0.4, headY - headR * 0.8, headX + s * headR * 1.6, headY - headR * 2.6, `a${s}`, 0.5)}
            {L(headX + s * headR * 1.0, headY - headR * 1.7, headX + s * headR * 0.6, headY - headR * 2.9, `b${s}`, 0.4)}
            {L(headX + s * headR * 1.6, headY - headR * 2.6, headX + s * headR * 2.3, headY - headR * 3.1, `c${s}`, 0.35)}
            {L(headX + s * headR * 1.35, headY - headR * 2.2, headX + s * headR * 2.2, headY - headR * 2.0, `d${s}`, 0.35)}
          </g>
        ))}
        <ellipse cx={headX} cy={headY} rx={headR * (form === 'smooth' ? 0.75 : 0.85)} ry={headR * (form === 'smooth' ? 1.6 : 1.25)} fill={BODY} stroke={rim} strokeOpacity={0.6} strokeWidth={w * 0.6} />
        {form !== 'smooth' && !blink && [-1, 1].map(s => (
          <g key={`eye${s}`}>
            <circle cx={headX + s * headR * 0.34} cy={headY - headR * 0.1} r={headR * 0.42} fill={eyes} opacity={0.12} />
            <circle cx={headX + s * headR * 0.34} cy={headY - headR * 0.1} r={headR * (form === 'hollow' ? 0.2 : 0.13)} fill={form === 'hollow' ? '#000' : eyes} stroke={form === 'hollow' ? eyes : 'none'} strokeWidth={headR * 0.06} />
          </g>
        ))}
        {/* mouth: a thin line that opens into a tall dark oval */}
        <ellipse cx={headX} cy={headY + headR * 0.6} rx={headR * (0.22 + 0.12 * mouth)} ry={headR * (0.04 + 0.45 * mouth)} fill="#000" stroke={rim} strokeOpacity={0.35 * mouth} strokeWidth={w * 0.3} />
      </g>
    </g>
  );
};

/** Creature visibility + motion from params: creatureAt (fade in), leanAt, reachAt, mouthAt. */
function creatureCtl(ctx: SceneCtx) {
  const pr = ctx.params;
  const appear = pr.creatureAt ? EASE.outCubic(ramp(ctx.local, ctx.anchor(pr.creatureAt), Math.round(ctx.fps * 0.8))) : 1;
  const lean = pr.leanAt ? EASE.inOutCubic(ramp(ctx.local, ctx.anchor(pr.leanAt), Math.round(ctx.fps * 1.4))) * (pr.lean ?? 0.6) : (pr.lean ?? 0);
  const reach = pr.reachAt ? EASE.inOutCubic(ramp(ctx.local, ctx.anchor(pr.reachAt), Math.round(ctx.fps * 0.9))) : 0;
  const mouth = pr.mouthAt ? EASE.outCubic(ramp(ctx.local, ctx.anchor(pr.mouthAt), Math.round(ctx.fps * 0.5))) : 0;
  const tilt = (pr.tilt ?? 0) * EASE.inOutCubic(ramp(ctx.local, ctx.dur * 0.3, 50));
  return { appear, lean, reach, mouth, tilt, form: (pr.form ?? 'antlers') as CreatureForm };
}

function Pine({ x, base, h, color, seed }: { x: number; base: number; h: number; color: string; seed: number }) {
  const tiers = 6, w0 = h * 0.34;
  return (
    <g>
      <rect x={x - h * 0.012} y={base - h * 0.2} width={h * 0.024} height={h * 0.2} fill={color} />
      {Array.from({ length: tiers }, (_, i) => {
        const y = base - h * 0.12 - (i / tiers) * h * 0.88, ww = w0 * (1 - i / (tiers + 0.6)) * (0.9 + 0.1 * hashNoise(seed + i));
        return <path key={i} d={`M${x - ww / 2} ${y} L${x} ${y - h * 0.24} L${x + ww / 2} ${y} Z`} fill={color} />;
      })}
    </g>
  );
}

const ForestSky: React.FC<{ id: string; ctx: SceneCtx; horizon: number; moon?: boolean }> = ({ id, ctx, horizon, moon = true }) => (
  <g>
    <defs><VGrad id={`${id}-sky`} stops={[[0, '#04060E'], [0.7, '#111C33'], [1, '#1C2B45']]} /></defs>
    <rect x={OVER.x} y={OVER.y} width={OVER.w} height={horizon - OVER.y + 40} fill={`url(#${id}-sky)`} />
    {moon && <Moon cx={0.74 * W} cy={0.14 * H} r={64} id={`${id}-moon`} />}
    {Array.from({ length: 28 }, (_, i) => <circle key={i} cx={((hashNoise(i * 7.1) + 1) / 2) * W} cy={OVER.y + 160 + ((hashNoise(i * 3.3) + 1) / 2) * 0.32 * H} r={1.6 + (i % 3) * 0.6} fill="#DDE6FF" opacity={0.3 + 0.3 * Math.abs(Math.sin(ctx.local / 20 + i))} />)}
  </g>
);

const Fog: React.FC<{ ctx: SceneCtx; y: number; o?: number }> = ({ ctx, y, o = 0.22 }) => (
  <g>{[0, 1, 2].map(i => {
    const x = ((ctx.sc.from + ctx.local) * (0.4 + i * 0.25) + i * 400) % (W + 900) - 450;
    return <ellipse key={i} cx={x} cy={y + i * 50} rx={700} ry={60} fill="#AFC0DA" opacity={o * (1 - i * 0.25)} />;
  })}</g>
);

/* ------------------------------ WOODS ------------------------------ */
// params: creature none|far|mid|near, creatureX 0-1, creatureAt, eyesOnly, cabin, fire, torch, form, lean/leanAt, tilt, reachAt
export const Woods: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const pr = ctx.params, horizon = 0.62 * H, floorY = 0.88 * H;
  const cc = creatureCtl(ctx);
  const where = (pr.creature ?? 'none') as string;
  const depth = where === 'far' ? { y: 0.66 * H, k: 0.55 } : where === 'mid' ? { y: 0.76 * H, k: 0.85 } : { y: 0.92 * H, k: 1.25 };
  const walking = !!pr.walk;
  const cxC = ((pr.creatureX ?? (where === 'near' ? 0.7 : 0.62)) + (walking ? (ctx.p - 0.5) * 0.45 * (pr.walkDir === 'left' ? -1 : 1) : 0)) * W;
  // slow lateral camera drift: far layers move least, which gives the forest depth
  const drift = (k: number, period: number) => `translate(${-(((ctx.sc.from + ctx.local) * 0.12 * k) % period)} 0)`;
  const fireK = 0.85 + 0.15 * Math.sin(ctx.local / 3.1) * Math.sin(ctx.local / 5.3);
  const eyesBlink = (ctx.local % 70) < 3;
  return (
    <SceneSvg>
      <ForestSky id={`wd-${ctx.sc.id}`} ctx={ctx} horizon={horizon} />
      {/* far tree line */}
      <g transform={drift(0.4, 90)}>{Array.from({ length: 16 }, (_, i) => <Pine key={`f${i}`} x={-60 + i * 90} base={horizon + 30} h={260 + (i % 4) * 50} color="#0C1426" seed={i} />)}</g>
      <Fog ctx={ctx} y={horizon + 10} o={0.16} />
      {/* creature far/mid stands between the tree layers */}
      {where !== 'none' && where !== 'near' && !pr.eyesOnly && <Creature cx={cxC} footY={depth.y} size={CREATURE_H * depth.k} frame={ctx.local} fps={ctx.fps} form={cc.form} lean={cc.lean} tilt={cc.tilt} reach={cc.reach} mouth={cc.mouth} opacity={cc.appear} walking={walking} facing={pr.walkDir === 'left' ? -1 : 1} />}
      <g transform={drift(1, 320)}>{Array.from({ length: 10 }, (_, i) => <Pine key={`m${i}`} x={-40 + i * 160 + (i % 2) * 40} base={0.8 * H} h={560 + (i % 3) * 90} color="#070C18" seed={i + 30} />)}</g>
      <rect x={OVER.x} y={0.8 * H - 6} width={OVER.w} height={H} fill="#060912" />
      <defs><RGrad id={`wd-g-${ctx.sc.id}`} stops={[[0, '#2A3A5C', 0.6], [1, '#060912', 0]]} /></defs>
      <ellipse cx={0.5 * W} cy={0.86 * H} rx={700} ry={140} fill={`url(#wd-g-${ctx.sc.id})`} />
      {pr.cabin && (
        <g>
          <path d={`M${0.04 * W} ${0.8 * H} L${0.04 * W} ${0.68 * H} L${0.2 * W} ${0.6 * H} L${0.36 * W} ${0.68 * H} L${0.36 * W} ${0.8 * H} Z`} fill="#0B0F1C" stroke="#1A2238" strokeWidth={4} />
          <rect x={0.15 * W} y={0.7 * H} width={70} height={60} fill="#FFC57A" opacity={pr.cabinDark ? 0.08 : 0.9} />
          {!pr.cabinDark && <Glow id={`wd-cw-${ctx.sc.id}`} cx={0.15 * W + 35} cy={0.7 * H + 30} rx={160} color={FIRE} o={0.35} />}
        </g>
      )}
      {pr.fire && (
        <g>
          <Bloom id={`wd-fire-${ctx.sc.id}`} cx={0.3 * W} cy={0.86 * H} r={260 * fireK} color={FIRE} o={0.55} />
          {[0, 1, 2].map(i => <path key={i} d={`M${0.3 * W - 26 + i * 22} ${0.875 * H} q ${8 - i * 6} ${-40 - 20 * fireK} ${14} ${-80 * fireK + i * 10} q 8 40 12 80 Z`} fill={i === 1 ? '#FFE08A' : FIRE} opacity={0.9} />)}
        </g>
      )}
      {pr.eyesOnly && where !== 'none' && !eyesBlink && [-1, 1].map(s => (
        <g key={s} opacity={cc.appear}>
          <circle cx={cxC + s * 14 * depth.k} cy={depth.y - CREATURE_H * depth.k * 0.85} r={20 * depth.k} fill="#F4F6FF" opacity={0.14} />
          <circle cx={cxC + s * 14 * depth.k} cy={depth.y - CREATURE_H * depth.k * 0.85} r={5.5 * depth.k} fill="#F4F6FF" />
        </g>
      ))}
      {pr.torch && (
        <path d={`M${0.32 * W} ${0.79 * H} L${cxC - 140} ${depth.y - CREATURE_H * depth.k * 0.55} L${cxC + 140} ${depth.y - CREATURE_H * depth.k * 0.35} Z`} fill="#FFF3D0" opacity={0.12} />
      )}
      <Chars ctx={ctx} floorY={floorY} defaultX={0.3} focus={where !== 'none' ? [cxC, depth.y - CREATURE_H * depth.k * 0.85] : null} lightX={pr.fire ? 0.3 * W : undefined} />
      {where === 'near' && !pr.eyesOnly && <Creature cx={cxC} footY={depth.y} size={CREATURE_H * depth.k} frame={ctx.local} fps={ctx.fps} form={cc.form} lean={cc.lean} tilt={cc.tilt} reach={cc.reach} mouth={cc.mouth} opacity={cc.appear} facing={-1} walking={walking} />}
      {/* foreground trunks frame the shot */}
      <rect x={-40} y={OVER.y} width={70} height={OVER.h} fill="#020307" />
      <rect x={W - 50} y={OVER.y} width={90} height={OVER.h} fill="#020307" />
      <Fog ctx={ctx} y={0.84 * H} o={0.12} />
    </SceneSvg>
  );
};

/* ------------------------------ CABIN ------------------------------ */
// params: peek none|legs|face|hand, peekAt, fire (default true), fireOutAt, form
export const Cabin: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const pr = ctx.params, floorY = 0.84 * H;
  const cc = creatureCtl(ctx);
  const peek = (pr.peek ?? 'none') as string;
  const pAt = ctx.anchor(pr.peekAt, Math.round(ctx.dur * 0.35));
  const pk = EASE.inOutCubic(ramp(ctx.local, pAt, Math.round(ctx.fps * 1.2)));
  const out = pr.fireOutAt ? 1 - ramp(ctx.local, ctx.anchor(pr.fireOutAt), 12) : pr.fire === false ? 0 : 1;
  const fk = out * (0.85 + 0.15 * Math.sin(ctx.local / 2.7) * Math.sin(ctx.local / 4.9));
  const win = { x: 0.52 * W, y: 0.3 * H, w: 0.4 * W, h: 0.34 * H };
  return (
    <SceneSvg>
      {/* log walls */}
      <rect x={OVER.x} y={OVER.y} width={OVER.w} height={OVER.h} fill="#1A120D" />
      {Array.from({ length: 22 }, (_, i) => <rect key={i} x={OVER.x} y={OVER.y + i * 100} width={OVER.w} height={92} rx={40} fill={i % 2 ? '#24180F' : '#20150D'} />)}
      {/* window: moonlit trees outside */}
      <clipPath id={`cb-clip-${ctx.sc.id}`}><rect x={win.x} y={win.y} width={win.w} height={win.h} /></clipPath>
      <g clipPath={`url(#cb-clip-${ctx.sc.id})`}>
        <rect x={win.x} y={win.y} width={win.w} height={win.h} fill="#122038" />
        {Array.from({ length: 6 }, (_, i) => <Pine key={i} x={win.x + i * 90} base={win.y + win.h + 30} h={300 + (i % 3) * 60} color="#08101E" seed={i + 70} />)}
        {peek === 'legs' && (() => {
          const x = win.x - 120 + pk * (win.w + 240);
          return <g>{[0, 1].map(s => <line key={s} x1={x + s * 60} y1={win.y - 40} x2={x + s * 60 + Math.sin(ctx.local / 6 + s * 3) * 30} y2={win.y + win.h + 40} stroke={BODY} strokeWidth={34} strokeLinecap="round" />)}</g>;
        })()}
        {peek === 'face' && (
          // the head lowers from above the frame until it fills the lower half of the window (it has to stoop to look in)
          <Creature cx={win.x + win.w * 0.5} footY={win.y + win.h * 0.5 + CREATURE_H * 1.5 * 0.875 - (1 - pk) * 380} size={CREATURE_H * 1.5} frame={ctx.local} fps={ctx.fps} form={cc.form} lean={0} tilt={pr.tilt ?? 16} mouth={cc.mouth} />
        )}
        {peek === 'hand' && [-1, 0, 1, 2].map(j => (
          <line key={j} x1={win.x + win.w * 0.45 + j * 26} y1={win.y + win.h + 30} x2={win.x + win.w * 0.42 + j * 34} y2={win.y + win.h * (1 - 0.55 * pk) - Math.abs(j - 0.5) * 20} stroke={BODY} strokeWidth={14} strokeLinecap="round" />
        ))}
      </g>
      <rect x={win.x} y={win.y} width={win.w} height={win.h} fill="none" stroke="#3A2716" strokeWidth={26} />
      <line x1={win.x + win.w / 2} y1={win.y} x2={win.x + win.w / 2} y2={win.y + win.h} stroke="#3A2716" strokeWidth={14} />
      <line x1={win.x} y1={win.y + win.h / 2} x2={win.x + win.w} y2={win.y + win.h / 2} stroke="#3A2716" strokeWidth={14} />
      {/* fireplace */}
      <rect x={0.04 * W} y={0.6 * H} width={0.34 * W} height={0.24 * H} fill="#2B2723" stroke="#3A3530" strokeWidth={8} />
      <rect x={0.08 * W} y={0.66 * H} width={0.26 * W} height={0.18 * H} fill="#080605" />
      {out > 0.02 && [0, 1, 2, 3].map(i => <path key={i} d={`M${0.13 * W + i * 50} ${0.84 * H} q ${10 - i * 4} ${-60 * fk} ${20} ${-120 * fk + i * 12} q 10 60 16 120 Z`} fill={i % 2 ? '#FFD27A' : FIRE} opacity={0.9 * out} />)}
      <Bloom id={`cb-fire-${ctx.sc.id}`} cx={0.21 * W} cy={0.8 * H} r={520 * Math.max(0.05, fk)} color={FIRE} o={0.45 * out} />
      {/* floor */}
      <rect x={OVER.x} y={floorY} width={OVER.w} height={H} fill="#140D08" />
      <rect x={0.3 * W} y={floorY + 40} width={0.5 * W} height={90} rx={45} fill="#3E1F17" opacity={0.7} />
      <Chars ctx={ctx} floorY={floorY + 60} defaultX={0.5} focus={peek !== 'none' ? [win.x + win.w * 0.5, win.y + win.h * 0.4] : null} lightX={0.21 * W} />
      {/* when the fire dies the room goes blue from the window */}
      <rect x={OVER.x} y={OVER.y} width={OVER.w} height={OVER.h} fill="#0A1430" opacity={0.55 * (1 - out)} />
    </SceneSvg>
  );
};

/* ------------------------------ LOOMING ------------------------------ */
// low angle: the creature fills the frame, a doorframe and a height ruler give the scale (10 FT).
// params: setting forest|room|road, form, lean/leanAt, reachAt, mouthAt, ruler (default true), tilt
export const Looming: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const pr = ctx.params, floorY = 0.9 * H, setting = (pr.setting ?? 'forest') as string;
  const cc = creatureCtl(ctx);
  const size = 0.78 * H;
  const rise = EASE.outCubic(ramp(ctx.local, 0, Math.round(ctx.fps * 1.2)));
  const topY = floorY - size * (0.8 + 0.12);
  const rulerK = pr.ruler === false ? 0 : EASE.outCubic(ramp(ctx.local, Math.round(ctx.fps * 0.6), 30));
  return (
    <SceneSvg>
      {setting === 'room'
        ? <g><rect x={OVER.x} y={OVER.y} width={OVER.w} height={OVER.h} fill="#141826" /><rect x={OVER.x} y={floorY} width={OVER.w} height={H} fill="#0B0D15" /></g>
        : <g><ForestSky id={`lm-${ctx.sc.id}`} ctx={ctx} horizon={0.7 * H} />{setting === 'forest' && Array.from({ length: 9 }, (_, i) => <Pine key={i} x={-60 + i * 140} base={floorY} h={700 + (i % 3) * 120} color="#080D1A" seed={i + 90} />)}
          {setting === 'road' && <g><rect x={OVER.x} y={0.78 * H} width={OVER.w} height={H} fill="#0C0E14" />{[0, 1, 2].map(i => <rect key={i} x={0.47 * W} y={0.8 * H + i * 120} width={50} height={70} fill="#C9B76A" opacity={0.6} />)}</g>}
          <rect x={OVER.x} y={floorY} width={OVER.w} height={H} fill="#05070D" /></g>}
      {/* a doorframe for scale: 7 ft */}
      <rect x={0.08 * W} y={floorY - FIGURE_H * 1.2} width={0.2 * W} height={FIGURE_H * 1.2} fill="none" stroke="#2A3150" strokeWidth={18} />
      <Glow id={`lm-back-${ctx.sc.id}`} cx={0.6 * W} cy={topY + 160} rx={420} color="#4E6AA8" o={0.4} />
      <g transform={`translate(0 ${(1 - rise) * 180})`}>
        <Creature cx={0.6 * W} footY={floorY} size={size} frame={ctx.local} fps={ctx.fps} form={cc.form} lean={cc.lean} tilt={cc.tilt} reach={cc.reach} mouth={cc.mouth} opacity={cc.appear} facing={-1} />
      </g>
      <Chars ctx={ctx} floorY={floorY} defaultX={0.22} focus={[0.6 * W, topY + 60]} />
      {rulerK > 0 && (
        <g opacity={rulerK}>
          <line x1={0.92 * W} y1={floorY} x2={0.92 * W} y2={floorY - (floorY - topY) * rulerK} stroke="#E8ECF8" strokeWidth={4} />
          {Array.from({ length: 11 }, (_, i) => { const y = floorY - (i / 10) * (floorY - topY); return <line key={i} x1={0.92 * W - (i % 5 === 0 ? 30 : 16)} y1={y} x2={0.92 * W} y2={y} stroke="#E8ECF8" strokeWidth={4} opacity={y >= floorY - (floorY - topY) * rulerK ? 1 : 0} />; })}
          <text x={0.92 * W - 40} y={topY - 20} textAnchor="end" fontFamily={FONT.display} fontSize={74} fill="#F2F4FA">10 FT</text>
          <text x={0.92 * W - 40} y={floorY - FIGURE_H * 0.97 - 10} textAnchor="end" fontFamily={FONT.display} fontSize={46} fill="#9AA6C8">YOU</text>
        </g>
      )}
    </SceneSvg>
  );
};

/* ------------------------------ TRACKS ------------------------------ */
// top-down ground with huge three-toed prints and your boot print beside one for scale.
// params: snow (default true), count 2-6, fresh (prints appear one by one)
export const Tracks: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const pr = ctx.params, snow = pr.snow !== false, n = Math.max(2, Math.min(6, pr.count ?? 4));
  const ground = snow ? '#343E58' : '#5B4B3B', dent = snow ? '#121829' : '#21170D';
  return (
    <SceneSvg>
      <rect x={OVER.x} y={OVER.y} width={OVER.w} height={OVER.h} fill={ground} />
      {Array.from({ length: 60 }, (_, i) => <circle key={i} cx={((hashNoise(i * 2.7) + 1) / 2) * W} cy={((hashNoise(i * 5.9) + 1) / 2) * H} r={2 + (i % 4)} fill={snow ? '#B9C6E0' : '#7D6A55'} opacity={0.35} />)}
      {Array.from({ length: n }, (_, i) => {
        const y = H * (0.86 - i * (0.7 / n)), x = W * (0.5 + (i % 2 ? 0.12 : -0.12));
        const k = pr.fresh ? EASE.outCubic(ramp(ctx.local, i * Math.round(ctx.dur / (n + 1)), 10)) : 1;
        return (
          <g key={i} opacity={k} transform={`rotate(${i % 2 ? 6 : -6} ${x} ${y})`}>
            <ellipse cx={x} cy={y} rx={70} ry={110} fill={dent} opacity={0.8} />
            {[-1, 0, 1].map(j => <path key={j} d={`M${x + j * 40} ${y - 90} l ${j * 30} -150 l 14 0 z`} fill={dent} opacity={0.85} />)}
          </g>
        );
      })}
      {/* your boot, for scale */}
      <g transform={`translate(${0.2 * W} ${0.78 * H})`}>
        <rect x={-34} y={-90} width={68} height={180} rx={34} fill="#1C2233" />
        <rect x={-26} y={-60} width={52} height={10} fill="#30384E" /><rect x={-26} y={-30} width={52} height={10} fill="#30384E" />
      </g>
      <defs><RGrad id={`tk-v-${ctx.sc.id}`} stops={[[0.55, '#000', 0], [1, '#000', 0.7]]} /></defs>
      <rect x={OVER.x} y={OVER.y} width={OVER.w} height={OVER.h} fill={`url(#tk-v-${ctx.sc.id})`} />
    </SceneSvg>
  );
};
