// Storm lighthouse set: tower exterior, lamp room, spiral stairs, radio desk, logbook and the outside gallery.
// Everything shares one lamp clock (the beam keeps its phase across cuts), one sea and one storm sky.
import React from 'react';
import { W, H, OVER, FONT } from '../design/tokens.ts';
import { SceneSvg, VGrad, RGrad, Chars, Bloom } from './common.tsx';
import { ramp, type SceneCtx } from './ctx.ts';
import { hashNoise, clamp, EASE } from '../motion/motion.ts';

const LAMP = '#FFD58A', LAMP_HOT = '#FFF4D6', SEA_TOP = '#0E2830', SEA_DEEP = '#04090C', SKY_TOP = '#05090D', SKY_LOW = '#1B3640';
const REV_SEC = 6; // one full turn of the lens

/** Lamp brightness 0..1 (params.lampOn, then lightOff / lightOn fx cues in time order) and its turning phase. */
export function lampState(ctx: SceneCtx): { level: number; phase: number; facing: number } {
  let level = ctx.params.lampOn === false ? 0 : 1;
  const evs = [...ctx.cueFrames('fx', 'lightOff').map(f => ({ f, on: false })), ...ctx.cueFrames('fx', 'lightOn').map(f => ({ f, on: true }))].sort((a, b) => a.f - b.f);
  for (const e of evs) if (ctx.local >= e.f) level = e.on ? ramp(ctx.local, e.f, 14) : 1 - ramp(ctx.local, e.f, 26);
  const slow = ctx.params.slowing ? 0.55 * ctx.p : 0;
  const F = ctx.sc.from + ctx.local * (1 - slow);
  const phase = (2 * Math.PI * F) / (REV_SEC * ctx.fps);
  // facing: 1 when the lens points straight at the camera
  return { level, phase, facing: Math.max(0, Math.sin(phase)) ** 6 };
}

/** Lightning: 0..1 flash envelope from `lightning` fx cues (double strike). */
export function lightning(ctx: SceneCtx): { k: number; seed: number } {
  let k = 0, seed = 0;
  for (const f of ctx.cueFrames('fx', 'lightning')) {
    const d = ctx.local - f;
    if (d < 0 || d > 40) continue;
    const v = d < 2 ? 1 : d < 5 ? 0.25 : d < 7 ? 0.85 : Math.exp(-(d - 7) / 7) * 0.6;
    if (v > k) { k = v; seed = f; }
  }
  return { k, seed };
}

const Bolt: React.FC<{ seed: number; x: number; y0: number; y1: number; o: number }> = ({ seed, x, y0, y1, o }) => {
  const pts: string[] = []; let cx = x;
  for (let i = 0; i <= 14; i++) { const y = y0 + ((y1 - y0) * i) / 14; cx += hashNoise(seed * 13 + i * 7) * 46; pts.push(`${cx},${y}`); }
  return (
    <g opacity={o}>
      <polyline points={pts.join(' ')} fill="none" stroke="#DDEBFF" strokeWidth={16} strokeOpacity={0.25} strokeLinejoin="round" />
      <polyline points={pts.join(' ')} fill="none" stroke="#FFFFFF" strokeWidth={5} strokeLinejoin="round" />
    </g>
  );
};

/** Storm sky with slow cloud banks lit from below by the lamp and from inside by lightning. */
const StormSky: React.FC<{ id: string; ctx: SceneCtx; h: number; lamp: number }> = ({ id, ctx, h, lamp }) => {
  const t = (ctx.sc.from + ctx.local) / ctx.fps;
  const L = lightning(ctx);
  return (
    <g>
      <defs><VGrad id={`${id}-sky`} stops={[[0, SKY_TOP], [1, SKY_LOW]]} /></defs>
      <rect x={OVER.x} y={OVER.y} width={OVER.w} height={h - OVER.y} fill={`url(#${id}-sky)`} />
      {Array.from({ length: 9 }, (_, i) => {
        const y = 0.06 * H + ((hashNoise(i * 3.1) + 1) / 2) * (h - 0.12 * H);
        const w = 520 + ((hashNoise(i * 5.3) + 1) / 2) * 620;
        const x = ((((hashNoise(i * 1.9) + 1) / 2) * (W + w) + t * (8 + i * 3)) % (W + w)) - w / 2;
        const shade = i % 3 === 0 ? '#22404B' : i % 3 === 1 ? '#0D1C22' : '#173038';
        return <ellipse key={i} cx={x} cy={y} rx={w / 2} ry={70 + (i % 4) * 26} fill={shade} opacity={0.75} />;
      })}
      {L.k > 0 && <rect x={OVER.x} y={OVER.y} width={OVER.w} height={h - OVER.y} fill="#BFD6FF" opacity={0.45 * L.k} />}
      {L.k > 0.5 && <Bolt seed={L.seed} x={W * (0.2 + 0.6 * ((hashNoise(L.seed) + 1) / 2))} y0={0} y1={h * 0.95} o={L.k} />}
      {lamp > 0 && <ellipse cx={W * 0.5} cy={h} rx={W * 0.9} ry={140} fill={LAMP} opacity={0.05 * lamp} />}
    </g>
  );
};

/** Layered swell; crests carry foam. `y` = horizon, `bottom` = lowest point drawn. */
const Sea: React.FC<{ id: string; ctx: SceneCtx; y: number; bottom: number; rough?: number; lamp?: number; phase?: number }> = ({ id, ctx, y, bottom, rough = 1, lamp = 0, phase = 0 }) => {
  const t = (ctx.sc.from + ctx.local) / ctx.fps;
  const L = lightning(ctx).k;
  const layers = 6;
  const glint = lamp * (0.25 + 0.75 * Math.max(0, Math.sin(phase)));
  return (
    <g>
      <defs><VGrad id={`${id}-sea`} stops={[[0, SEA_TOP], [1, SEA_DEEP]]} /></defs>
      <rect x={OVER.x} y={y} width={OVER.w} height={bottom - y + 200} fill={`url(#${id}-sea)`} />
      {Array.from({ length: layers }, (_, k) => {
        const yy = y + ((bottom - y) * (k + 0.4)) / layers;
        const amp = (6 + k * k * 4.5) * rough, len = 160 + k * 90, sp = 0.5 + k * 0.22;
        const pts: string[] = [];
        for (let x = OVER.x; x <= OVER.x + OVER.w; x += 24) pts.push(`${x},${yy + amp * Math.sin(x / len + t * sp + k * 1.7) + amp * 0.35 * Math.sin(x / (len * 0.37) - t * sp * 1.6 + k)}`);
        const fill = k % 2 ? '#0A1C22' : '#0C232A';
        return (
          <g key={k}>
            <polygon points={`${OVER.x},${bottom + 300} ${pts.join(' ')} ${OVER.x + OVER.w},${bottom + 300}`} fill={fill} opacity={0.9} />
            <polyline points={pts.join(' ')} fill="none" stroke="#CFE7EA" strokeOpacity={0.08 + 0.05 * k + 0.25 * L} strokeWidth={2 + k * 0.8} />
          </g>
        );
      })}
      {/* lamp glint path on the water */}
      {glint > 0.02 && <ellipse cx={W * 0.5 + Math.cos(phase) * W * 0.45} cy={y + (bottom - y) * 0.35} rx={W * 0.16} ry={(bottom - y) * 0.28} fill={LAMP} opacity={0.12 * glint} />}
    </g>
  );
};

/** A vessel on the horizon, lit bow to stern. */
const Ship: React.FC<{ x: number; y: number; scale: number; lights: number; frame: number; dark?: boolean }> = ({ x, y, scale, lights, frame, dark }) => {
  const w = 300 * scale, h = 46 * scale;
  return (
    <g transform={`translate(${x},${y + Math.sin(frame / 22) * 4 * scale}) rotate(${Math.sin(frame / 31) * 1.2})`}>
      <polygon points={`${-w / 2},0 ${w / 2},0 ${w / 2 - 20 * scale},${h} ${-w / 2 + 26 * scale},${h}`} fill="#020405" />
      <rect x={-w * 0.18} y={-h * 1.1} width={w * 0.34} height={h * 1.1} fill="#020405" />
      <rect x={-w * 0.02} y={-h * 2.2} width={8 * scale} height={h * 1.2} fill="#020405" />
      {!dark && Array.from({ length: lights }, (_, i) => {
        const lx = -w * 0.42 + (i * w * 0.84) / Math.max(1, lights - 1);
        const ly = i % 3 === 1 ? -h * 0.6 : h * 0.35;
        const tw = 0.75 + 0.25 * Math.sin(frame / 9 + i * 1.3);
        return (
          <g key={i}>
            <circle cx={lx} cy={ly} r={26 * scale + 6} fill="#FFE3A6" opacity={0.22 * tw} />
            <circle cx={lx} cy={ly} r={7 * scale + 2.5} fill="#FFF2CF" opacity={tw} />
            <line x1={lx} y1={h + 6} x2={lx + Math.sin(frame / 7 + i) * 3} y2={h + 60 * scale} stroke="#FFE3A6" strokeOpacity={0.18 * tw} strokeWidth={4 * scale} />
          </g>
        );
      })}
    </g>
  );
};

/** Sea spray bursting off the rock every few seconds. */
const Spray: React.FC<{ ctx: SceneCtx; x: number; y: number; w: number; every?: number }> = ({ ctx, x, y, w, every = 3.4 }) => {
  const t = (ctx.sc.from + ctx.local) / ctx.fps, ph = (t % every) / every;
  if (ph > 0.55) return null;
  const k = ph / 0.55;
  return (
    <g opacity={(1 - k) * 0.85}>
      {Array.from({ length: 34 }, (_, i) => {
        const a = -Math.PI / 2 + hashNoise(i * 2.3 + Math.floor(t / every)) * 1.1;
        const v = 200 + ((hashNoise(i * 4.7) + 1) / 2) * 420;
        const px = x + ((hashNoise(i * 1.1) + 1) / 2) * w + Math.cos(a) * v * k;
        const py = y + Math.sin(a) * v * k + 520 * k * k;
        return <circle key={i} cx={px} cy={py} r={3 + (i % 5) * 2.2} fill="#E6F2F3" />;
      })}
    </g>
  );
};

/** Rain streaks running down glass (slower, fatter than open-air rain). */
const GlassRain: React.FC<{ ctx: SceneCtx; x: number; y: number; w: number; h: number }> = ({ ctx, x, y, w, h }) => (
  <g>
    {Array.from({ length: 46 }, (_, i) => {
      const sx = x + ((hashNoise(i * 3.7) + 1) / 2) * w;
      const sp = 3 + ((hashNoise(i * 1.3) + 1) / 2) * 7;
      const sy = y + ((((hashNoise(i * 9.1) + 1) / 2) * h + ctx.local * sp) % h);
      const len = 18 + (i % 5) * 12;
      return (
        <g key={i}>
          <line x1={sx} y1={sy - len} x2={sx + Math.sin(sy / 40) * 3} y2={sy} stroke="#D8ECF0" strokeOpacity={0.16} strokeWidth={2} />
          <circle cx={sx} cy={sy} r={3 + (i % 3)} fill="#E8F6F8" opacity={0.3} />
        </g>
      );
    })}
  </g>
);

/* ------------------------------ LIGHTHOUSE (exterior) ------------------------------ */
export const LighthouseScene: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const id = `lh-${ctx.sc.id}`;
  const { level, phase, facing } = lampState(ctx);
  const horizon = 0.6 * H;
  const tx = 0.5 * W, topY = 0.24 * H, baseY = 0.74 * H;
  const lampY = topY + 40;
  const front = Math.sin(phase) > 0;
  const beamEndX = tx + Math.cos(phase) * W * 1.6;
  const spread = 70 + 180 * Math.abs(Math.sin(phase));
  const beamO = level * (front ? 0.34 + 0.3 * facing : 0.14);
  const approach = ctx.params.approach ? EASE.inOutCubic(ctx.p) : 0;
  const beam = (
    <g opacity={beamO} style={{ mixBlendMode: 'screen' }}>
      <defs><linearGradient id={`${id}-beam`} x1={tx} y1={lampY} x2={beamEndX} y2={lampY} gradientUnits="userSpaceOnUse"><stop offset="0" stopColor={LAMP_HOT} stopOpacity={0.95} /><stop offset="1" stopColor={LAMP} stopOpacity={0} /></linearGradient></defs>
      <polygon points={`${tx},${lampY - 14} ${beamEndX},${lampY - spread} ${beamEndX},${lampY + spread} ${tx},${lampY + 14}`} fill={`url(#${id}-beam)`} />
    </g>
  );
  return (
    <SceneSvg>
      <StormSky id={id} ctx={ctx} h={horizon} lamp={level} />
      {!front && beam}
      <Sea id={id} ctx={ctx} y={horizon} bottom={H} rough={1.4} lamp={level} phase={phase} />
      {ctx.params.ship && <Ship x={0.2 * W + approach * 0.12 * W} y={horizon - 6 + approach * 90} scale={0.55 + approach * 0.9} lights={ctx.params.shipLights ?? 7} frame={ctx.sc.from + ctx.local} dark={level > 0.5 && !!ctx.params.shipHidesInLight} />}
      {/* the rock */}
      <path d={`M ${tx - 430} ${baseY + 160} Q ${tx - 330} ${baseY - 30} ${tx - 160} ${baseY - 20} Q ${tx} ${baseY - 60} ${tx + 170} ${baseY - 10} Q ${tx + 360} ${baseY + 10} ${tx + 450} ${baseY + 170} Z`} fill="#06090B" />
      <path d={`M ${tx - 300} ${baseY + 40} Q ${tx - 120} ${baseY - 10} ${tx + 40} ${baseY + 20}`} fill="none" stroke="#1E3238" strokeWidth={5} opacity={0.6} />
      {/* keeper's cottage */}
      <rect x={tx + 150} y={baseY - 120} width={170} height={110} fill="#0B1114" />
      <polygon points={`${tx + 140},${baseY - 120} ${tx + 235},${baseY - 185} ${tx + 330},${baseY - 120}`} fill="#080C0E" />
      <rect x={tx + 190} y={baseY - 90} width={36} height={40} fill={LAMP} opacity={0.75} />
      {/* tower: tapered, two dark bands */}
      <defs><linearGradient id={`${id}-tw`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#5D6A6E" /><stop offset="0.45" stopColor="#C9D1D2" /><stop offset="1" stopColor="#3B4548" /></linearGradient></defs>
      <polygon points={`${tx - 62},${topY + 110} ${tx + 62},${topY + 110} ${tx + 112},${baseY - 20} ${tx - 112},${baseY - 20}`} fill={`url(#${id}-tw)`} />
      {[0.3, 0.62].map((f, i) => { const y0 = topY + 110 + (baseY - topY - 130) * f; const hw0 = 62 + 50 * f, hw1 = 62 + 50 * (f + 0.1); return <polygon key={i} points={`${tx - hw0},${y0} ${tx + hw0},${y0} ${tx + hw1},${y0 + (baseY - topY) * 0.1} ${tx - hw1},${y0 + (baseY - topY) * 0.1}`} fill="#1A2023" opacity={0.92} />; })}
      {[0.18, 0.47, 0.8].map((f, i) => <rect key={i} x={tx - 10} y={topY + 110 + (baseY - topY - 130) * f} width={20} height={34} fill={i === 1 && ctx.params.stairLight ? LAMP : '#0A0F11'} opacity={0.9} />)}
      {/* gallery + lantern */}
      <rect x={tx - 92} y={topY + 96} width={184} height={16} fill="#0C1113" />
      {Array.from({ length: 9 }, (_, i) => <line key={i} x1={tx - 88 + i * 22} y1={topY + 70} x2={tx - 88 + i * 22} y2={topY + 98} stroke="#0C1113" strokeWidth={4} />)}
      <line x1={tx - 92} y1={topY + 70} x2={tx + 92} y2={topY + 70} stroke="#0C1113" strokeWidth={5} />
      <rect x={tx - 54} y={topY} width={108} height={96} fill="#0B1012" />
      <rect x={tx - 44} y={topY + 8} width={88} height={80} fill={level > 0 ? LAMP : '#1A2427'} opacity={0.35 + 0.6 * level} />
      <polygon points={`${tx - 62},${topY} ${tx},${topY - 58} ${tx + 62},${topY}`} fill="#0B1012" />
      {level > 0 && <Bloom id={`${id}-bl`} cx={tx} cy={lampY} r={70 + 260 * facing} color={LAMP} o={level * (0.55 + 0.45 * facing)} />}
      {front && beam}
      <Spray ctx={ctx} x={tx - 380} y={baseY + 40} w={240} />
      <Spray ctx={ctx} x={tx + 220} y={baseY + 60} w={200} every={4.1} />
      <Chars ctx={ctx} floorY={baseY - 10} defaultX={0.34} sizeMul={0.42} />
    </SceneSvg>
  );
};

/* ------------------------------ LAMP ROOM ------------------------------ */
export const LampRoom: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const id = `lr-${ctx.sc.id}`;
  const { level, phase, facing } = lampState(ctx);
  const L = lightning(ctx).k;
  const floorY = 0.8 * H;
  const glass = { x: OVER.x, y: 0.1 * H, w: OVER.w, h: floorY - 0.1 * H - 40 };
  const lens = { cx: 0.62 * W, cy: 0.5 * H, w: 330, h: 640 };
  const hand = ctx.params.handprint ? ramp(ctx.local, ctx.anchor(ctx.params.handAt, Math.round(ctx.dur * 0.3)), 18) : 0;
  const knocks = ctx.cueFrames('knock');
  const hatchLift = ctx.params.hatch ? (ctx.params.hatch === 'open' ? 1 : 0.2 + 0.15 * Math.sin(ctx.local / 5)) : 0;
  return (
    <SceneSvg>
      {/* storm beyond the glass */}
      <StormSky id={id} ctx={ctx} h={0.56 * H} lamp={level} />
      <Sea id={id} ctx={ctx} y={0.56 * H} bottom={floorY} rough={0.6} lamp={level} phase={phase} />
      {ctx.params.ship && <Ship x={0.22 * W} y={0.56 * H - 4} scale={0.5} lights={ctx.params.shipLights ?? 7} frame={ctx.sc.from + ctx.local} />}
      <GlassRain ctx={ctx} x={glass.x} y={glass.y} w={glass.w} h={glass.h} />
      {/* figure on the gallery, seen only by lightning */}
      {ctx.params.outside && L > 0.3 && <g opacity={L}><ellipse cx={0.18 * W} cy={0.36 * H} rx={46} ry={56} fill="#020303" /><rect x={0.18 * W - 60} y={0.39 * H} width={120} height={360} rx={50} fill="#020303" /></g>}
      {/* handprint from outside, fogging in */}
      {hand > 0 && (
        <g opacity={0.55 * hand} transform={`translate(${0.24 * W},${0.4 * H}) rotate(-8)`}>
          <ellipse cx={0} cy={0} rx={52} ry={62} fill="#E7F1F2" />
          {[-38, -14, 10, 33].map((fx, i) => <rect key={i} x={fx - 11} y={-150 + Math.abs(fx) * 0.6} width={22} height={100} rx={11} fill="#E7F1F2" />)}
          <rect x={44} y={-40} width={22} height={70} rx={11} fill="#E7F1F2" transform="rotate(32 55 -5)" />
          {knocks.some(k => ctx.local - k >= 0 && ctx.local - k < 6) && <ellipse cx={0} cy={-10} rx={90} ry={110} fill="#FFFFFF" opacity={0.25} />}
        </g>
      )}
      {/* mullions + frame */}
      {[0.08, 0.36, 0.64, 0.92].map((f, i) => <rect key={i} x={f * W - 9} y={glass.y} width={18} height={glass.h} fill="#090D0F" />)}
      <rect x={OVER.x} y={glass.y - 30} width={OVER.w} height={34} fill="#090D0F" />
      <rect x={OVER.x} y={glass.y + glass.h * 0.5} width={OVER.w} height={12} fill="#090D0F" />
      {/* lens: stacked prism rings, brightness follows the turn */}
      <defs>
        <linearGradient id={`${id}-ln`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#3A3222" /><stop offset={clamp(0.5 + 0.4 * Math.cos(phase), 0.05, 0.95)} stopColor={level > 0 ? LAMP_HOT : '#4A4A40'} /><stop offset="1" stopColor="#2A251B" /></linearGradient>
      </defs>
      <rect x={lens.cx - lens.w / 2 - 20} y={lens.cy + lens.h / 2} width={lens.w + 40} height={floorY - lens.cy - lens.h / 2} fill="#0E1214" />
      <rect x={lens.cx - lens.w / 2} y={lens.cy - lens.h / 2} width={lens.w} height={lens.h} rx={60} fill={`url(#${id}-ln)`} opacity={0.55 + 0.45 * level} />
      {Array.from({ length: 13 }, (_, i) => {
        const y = lens.cy - lens.h / 2 + 30 + i * ((lens.h - 60) / 12);
        const mid = Math.abs(i - 6) / 6;
        return <rect key={i} x={lens.cx - lens.w / 2 + 14 + mid * 30} y={y} width={lens.w - 28 - mid * 60} height={9} rx={4} fill="#FFF0C8" opacity={(0.12 + 0.35 * (1 - mid)) * (0.3 + 0.7 * level)} />;
      })}
      <rect x={lens.cx - 8} y={lens.cy - lens.h / 2 - 40} width={16} height={40} fill="#0E1214" />
      {level > 0 && <Bloom id={`${id}-core`} cx={lens.cx} cy={lens.cy} r={140 + 520 * facing} color={LAMP} o={level * (0.4 + 0.6 * facing)} />}
      {/* floor grating + hatch */}
      <rect x={OVER.x} y={floorY} width={OVER.w} height={H - floorY - OVER.y} fill="#07090A" />
      {Array.from({ length: 22 }, (_, i) => <line key={i} x1={OVER.x + i * 60} y1={floorY} x2={OVER.x + i * 60 - 30} y2={H + 100} stroke="#151B1E" strokeWidth={3} />)}
      <g transform={`translate(${0.12 * W},${floorY + 120})`}>
        <rect x={-120} y={-20} width={240} height={40} fill="#020303" opacity={hatchLift > 0 ? 1 : 0} />
        <rect x={-120} y={-20 - hatchLift * 60} width={240} height={40} fill="#20282B" stroke="#0A0E10" strokeWidth={6} transform={`skewX(${-hatchLift * 10})`} />
        {hatchLift > 0.1 && Array.from({ length: 4 }, (_, i) => <rect key={i} x={-90 + i * 44} y={-22} width={14} height={10} rx={6} fill="#C9CCD1" opacity={0.7} />)}
      </g>
      <rect x={OVER.x} y={OVER.y} width={OVER.w} height={OVER.h} fill="#000" opacity={0.28 * (1 - level)} />
      <Chars ctx={ctx} floorY={floorY + 10} defaultX={0.3} focus={ctx.params.handprint ? [0.24 * W, 0.4 * H] : [lens.cx, lens.cy]} lightX={lens.cx} />
    </SceneSvg>
  );
};

/* ------------------------------ SPIRAL STAIRS ------------------------------ */
export const SpiralStairs: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const id = `sp-${ctx.sc.id}`;
  const { level, phase } = lampState(ctx);
  const cx = 0.5 * W, cy = 0.56 * H;
  const t = (ctx.sc.from + ctx.local) / ctx.fps;
  const below = ctx.params.below ? ramp(ctx.local, ctx.anchor(ctx.params.belowAt, Math.round(ctx.dur * 0.4)), 20) : 0;
  const sweep = level * Math.max(0, Math.cos(phase)) ** 8;
  return (
    <SceneSvg>
      <defs><RGrad id={`${id}-well`} stops={[[0, '#000000'], [0.55, '#0B1113'], [1, '#1D272A']]} /></defs>
      <rect x={OVER.x} y={OVER.y} width={OVER.w} height={OVER.h} fill={`url(#${id}-well)`} />
      {/* steps spiral inward = depth */}
      {Array.from({ length: 46 }, (_, i) => {
        const depth = i / 46, r = 640 * (1 - depth) ** 1.35 + 40;
        const a = i * 0.55 + t * 0.06;
        const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.82;
        const shade = Math.round(70 - depth * 60);
        return <g key={i} transform={`translate(${x},${y}) rotate(${(a * 180) / Math.PI + 90})`}><rect x={-r * 0.42} y={-9 * (1 - depth) - 3} width={r * 0.42} height={18 * (1 - depth) + 6} fill={`rgb(${shade},${shade + 8},${shade + 10})`} /></g>;
      })}
      {/* rail */}
      <path d={Array.from({ length: 90 }, (_, i) => { const depth = i / 90, r = 640 * (1 - depth) ** 1.35 + 30; const a = (i / 90) * 46 * 0.55 + t * 0.06; return `${i ? 'L' : 'M'} ${cx + Math.cos(a) * r} ${cy + Math.sin(a) * r * 0.82}`; }).join(' ')} fill="none" stroke="#8B9294" strokeWidth={5} opacity={0.55} />
      {/* the thing at the bottom */}
      {below > 0 && <g opacity={below}><circle cx={cx - 9} cy={cy} r={4} fill="#F4F1EA" /><circle cx={cx + 9} cy={cy} r={4} fill="#F4F1EA" /></g>}
      {/* lamp sweeping through the window slits */}
      {sweep > 0.02 && <rect x={OVER.x} y={OVER.y} width={OVER.w} height={OVER.h} fill={LAMP} opacity={0.18 * sweep} style={{ mixBlendMode: 'screen' }} />}
      <Chars ctx={ctx} floorY={0.9 * H} defaultX={0.5} sizeMul={1.1} />
    </SceneSvg>
  );
};

/* ------------------------------ RADIO DESK ------------------------------ */
export const RadioDesk: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const id = `rd-${ctx.sc.id}`;
  const { level, phase } = lampState(ctx);
  const deskY = 0.66 * H;
  const set = { x: 0.14 * W, y: 0.42 * H, w: 0.72 * W, h: 0.2 * H };
  const st = ctx.params.static ?? 0.4, voice = ctx.params.voice ? 1 : 0;
  const sweep = level * Math.max(0, Math.cos(phase)) ** 10;
  const wave = Array.from({ length: 80 }, (_, i) => {
    const x = set.x + 60 + (i * (set.w * 0.5 - 80)) / 79;
    const env = voice ? 0.5 + 0.5 * Math.sin(ctx.local / 3 + i / 6) * Math.sin(ctx.local / 11) : 0.15;
    const y = set.y + set.h * 0.5 + hashNoise(ctx.local * 7 + i * 3.3) * (8 + 60 * st * env + 40 * voice * env);
    return `${x},${y}`;
  }).join(' ');
  return (
    <SceneSvg>
      <rect x={OVER.x} y={OVER.y} width={OVER.w} height={OVER.h} fill="#0C1214" />
      {/* porthole window with the storm */}
      <defs><clipPath id={`${id}-win`}><circle cx={0.78 * W} cy={0.18 * H} r={170} /></clipPath></defs>
      <g clipPath={`url(#${id}-win)`}><StormSky id={id} ctx={ctx} h={0.3 * H} lamp={level} /><rect x={0.5 * W} y={0.2 * H} width={W} height={300} fill="#071216" /><GlassRain ctx={ctx} x={0.6 * W} y={0.05 * H} w={380} h={360} /></g>
      <circle cx={0.78 * W} cy={0.18 * H} r={178} fill="none" stroke="#2A3235" strokeWidth={22} />
      {/* desk */}
      <rect x={OVER.x} y={deskY} width={OVER.w} height={H} fill="#1B1611" />
      <rect x={OVER.x} y={deskY} width={OVER.w} height={14} fill="#2B241B" />
      {/* the set */}
      <rect x={set.x} y={set.y} width={set.w} height={set.h} rx={18} fill="#22292B" stroke="#0B0F10" strokeWidth={8} />
      <rect x={set.x + 40} y={set.y + 36} width={set.w * 0.5} height={set.h - 72} rx={8} fill="#0A1A12" />
      <polyline points={wave} fill="none" stroke="#7FF0A8" strokeWidth={3} opacity={0.85} />
      <text x={set.x + set.w * 0.58 + 30} y={set.y + 92} fontFamily={FONT.mono} fontSize={56} fontWeight={600} fill={LAMP}>{String(ctx.params.channel ?? 'CH 16')}</text>
      {[0, 1].map(i => { const kx = set.x + set.w * 0.66 + i * 130, ky = set.y + set.h * 0.7; return <g key={i}><circle cx={kx} cy={ky} r={38} fill="#111617" stroke="#3A4447" strokeWidth={5} /><line x1={kx} y1={ky} x2={kx + Math.cos(i + ctx.local / 90) * 28} y2={ky + Math.sin(i + ctx.local / 90) * 28} stroke="#C9CCD1" strokeWidth={5} /></g>; })}
      <circle cx={set.x + set.w - 40} cy={set.y + 40} r={10} fill={voice ? '#FF4B3E' : '#3A1A16'} />
      {/* handset on its coiled cord */}
      <path d={Array.from({ length: 24 }, (_, i) => `${i ? 'L' : 'M'} ${set.x + set.w - 60 - i * 9} ${set.y + set.h + 10 + i * 6 + (i % 2) * 14}`).join(' ')} fill="none" stroke="#0A0D0E" strokeWidth={6} />
      <rect x={set.x + set.w - 330} y={deskY - 50} width={130} height={60} rx={26} fill="#151A1B" />
      {/* logbook + mug */}
      <rect x={0.06 * W} y={deskY + 40} width={360} height={220} fill="#E9E2D0" transform={`rotate(-6 ${0.06 * W} ${deskY + 40})`} />
      {[0, 1, 2, 3].map(i => <line key={i} x1={0.09 * W} y1={deskY + 90 + i * 40} x2={0.09 * W + 300} y2={deskY + 60 + i * 40} stroke="#B9B2A0" strokeWidth={3} />)}
      <rect x={0.66 * W} y={deskY + 30} width={110} height={130} rx={12} fill="#2E3A3E" />
      {Array.from({ length: 3 }, (_, i) => <path key={i} d={`M ${0.66 * W + 30 + i * 25} ${deskY + 20} q 14 -40 0 -80`} fill="none" stroke="#C9CCD1" strokeOpacity={0.15 + 0.1 * Math.sin(ctx.local / 13 + i)} strokeWidth={5} />)}
      {sweep > 0.02 && <rect x={OVER.x} y={OVER.y} width={OVER.w} height={OVER.h} fill={LAMP} opacity={0.2 * sweep} style={{ mixBlendMode: 'screen' }} />}
      <Chars ctx={ctx} floorY={0.96 * H} defaultX={0.5} sizeMul={0.9} focus={[set.x + set.w * 0.5, set.y + set.h * 0.5]} />
    </SceneSvg>
  );
};

/* ------------------------------ LOGBOOK (top-down) ------------------------------ */
export const Logbook: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const lines: string[] = ctx.params.lines ?? [];
  const revealFrom: number = ctx.params.revealFrom ?? Math.max(0, lines.length - 1);
  const { level, phase } = lampState(ctx);
  const sweep = level * Math.max(0, Math.cos(phase - 0.6)) ** 12;
  const page = { x: 0.1 * W, y: 0.22 * H, w: 0.8 * W, h: 0.56 * H };
  const startF = ctx.anchor(ctx.params.writeAt, 6);
  const perLine = Math.max(20, Math.round((ctx.dur - startF) / Math.max(1, lines.length - revealFrom)));
  let pen: [number, number] | null = null;
  return (
    <SceneSvg>
      <rect x={OVER.x} y={OVER.y} width={OVER.w} height={OVER.h} fill="#1A140E" />
      {Array.from({ length: 9 }, (_, i) => <line key={i} x1={OVER.x} y1={i * 240} x2={OVER.x + OVER.w} y2={i * 240 + 40} stroke="#241B12" strokeWidth={60} opacity={0.5} />)}
      <g transform={`rotate(-3 ${W / 2} ${H / 2})`}>
        <rect x={page.x - 18} y={page.y - 18} width={page.w + 36} height={page.h + 36} rx={10} fill="#3B2615" />
        <rect x={page.x} y={page.y} width={page.w} height={page.h} fill="#EAE3CF" />
        <line x1={W / 2} y1={page.y} x2={W / 2} y2={page.y + page.h} stroke="#C9BFA4" strokeWidth={4} />
        {Array.from({ length: 14 }, (_, i) => <line key={i} x1={page.x + 30} y1={page.y + 150 + i * 66} x2={page.x + page.w - 30} y2={page.y + 150 + i * 66} stroke="#BFC9D6" strokeWidth={2} />)}
        <line x1={page.x + 110} y1={page.y} x2={page.x + 110} y2={page.y + page.h} stroke="#D9A0A0" strokeWidth={2} />
        <text x={page.x + 130} y={page.y + 100} fontFamily={FONT.mono} fontSize={34} fill="#6E675A">{String(ctx.params.date ?? 'SKERRY ROCK LIGHT · KEEPER’S LOG')}</text>
        {lines.map((ln, i) => {
          const y = page.y + 210 + i * 132;
          const k = i < revealFrom ? 1 : clamp((ctx.local - startF - (i - revealFrom) * perLine) / (perLine * 0.8));
          if (k <= 0) return null;
          const chars = Math.ceil(ln.length * k);
          if (k < 1 && !pen) pen = [page.x + 140 + chars * 33, y - 10];
          return <text key={i} x={page.x + 130} y={y} fontFamily="'Permanent Marker', cursive" fontSize={60} fill="#2B2B33" opacity={0.86} transform={`rotate(${hashNoise(i * 3) * 1.2} ${page.x + 130} ${y})`}>{ln.slice(0, chars)}</text>;
        })}
      </g>
      {pen && <g transform={`translate(${(pen as [number, number])[0]},${(pen as [number, number])[1]}) rotate(28)`}><rect x={-10} y={-260} width={20} height={250} fill="#C88B2E" /><polygon points="-10,-10 10,-10 0,22" fill="#2B2B33" /></g>}
      {sweep > 0.02 && <rect x={OVER.x} y={OVER.y} width={OVER.w} height={OVER.h} fill={LAMP} opacity={0.24 * sweep} style={{ mixBlendMode: 'screen' }} />}
      <rect x={OVER.x} y={OVER.y} width={OVER.w} height={OVER.h} fill="#000" opacity={0.22 * (1 - level)} />
    </SceneSvg>
  );
};

/* ------------------------------ GALLERY (outside, sixty metres up) ------------------------------ */
export const Gallery: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const id = `gl-${ctx.sc.id}`;
  const { level, phase, facing } = lampState(ctx);
  const horizon = 0.46 * H, railY = 0.7 * H;
  const t = (ctx.sc.from + ctx.local) / ctx.fps;
  const approach = ctx.params.approach ? EASE.inOutCubic(ctx.p) : ctx.params.turning ? -EASE.inOutCubic(ctx.p) : 0;
  const beamX = W * 0.5 + Math.cos(phase) * W * 0.9;
  return (
    <SceneSvg>
      <StormSky id={id} ctx={ctx} h={horizon} lamp={level} />
      <Sea id={id} ctx={ctx} y={horizon} bottom={H} rough={0.5} lamp={level} phase={phase} />
      {ctx.params.ship && <Ship x={0.56 * W - approach * 0.2 * W} y={horizon + 10 + Math.max(0, approach) * 220} scale={0.7 + Math.max(0, approach) * 1.4} lights={ctx.params.shipLights ?? 7} frame={ctx.sc.from + ctx.local} />}
      {ctx.params.stern && <text x={0.56 * W} y={horizon + 70} textAnchor="middle" fontFamily={FONT.mono} fontSize={42} letterSpacing="0.2em" fill="#E9E2D0" opacity={ramp(ctx.local, ctx.anchor(ctx.params.sternAt, Math.round(ctx.dur * 0.4)), 24) * 0.9}>{String(ctx.params.stern)}</text>}
      {/* beam overhead, sweeping across the frame */}
      <g opacity={level * (0.2 + 0.5 * Math.max(0, Math.sin(phase)))} style={{ mixBlendMode: 'screen' }}>
        <polygon points={`${W * 0.5},${-200} ${beamX - 240},${horizon + 40} ${beamX + 240},${horizon + 40}`} fill={LAMP} opacity={0.35} />
      </g>
      {/* slanted rain */}
      {Array.from({ length: 60 }, (_, i) => { const x = ((hashNoise(i * 2.1) + 1) / 2) * (W + 400) - ((t * 600) % (W + 400)) + 200; const y = ((((hashNoise(i * 5.9) + 1) / 2) * H + t * 1400) % (H + 200)) - 100; return <line key={i} x1={x} y1={y} x2={x - 40} y2={y + 90} stroke="#CFE2E6" strokeOpacity={0.22} strokeWidth={2.5} />; })}
      {/* railing in the foreground */}
      <rect x={OVER.x} y={railY} width={OVER.w} height={16} fill="#0A0E10" />
      {Array.from({ length: 12 }, (_, i) => <rect key={i} x={OVER.x + i * 110} y={railY} width={12} height={H - railY + 200} fill="#0A0E10" />)}
      <rect x={OVER.x} y={railY + 240} width={OVER.w} height={10} fill="#0A0E10" />
      <rect x={OVER.x} y={0.9 * H} width={OVER.w} height={H} fill="#06090A" />
      {level > 0 && <Bloom id={`${id}-bl`} cx={W * 0.5} cy={-80} r={200 + 400 * facing} color={LAMP} o={level * 0.5} />}
      <Chars ctx={ctx} floorY={0.9 * H} defaultX={0.3} sizeMul={1.05} focus={ctx.params.ship ? [0.56 * W, horizon] : null} />
    </SceneSvg>
  );
};
