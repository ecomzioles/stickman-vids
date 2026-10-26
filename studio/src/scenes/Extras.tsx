// src/scenes/Extras.tsx -- life added on top of any wide scene: crowds (zombies, people, shadows, police), vehicles
// (police car with a flashing light bar, ambulance, fire truck, a passing car), animals (dog, cat, crows) and coloured
// light washes (police, fire, alarm, neon). Each piece animates on its own clock; positions avoid the centre band
// where the main character usually stands.
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { W, H, C } from '../design/tokens.ts';
import type { SceneCtx } from './ctx.ts';
import { Stickman, type CharacterVariant } from '../rig/Stickman.tsx';
import { poseByName, POSES } from '../rig/rig.ts';
import { hashNoise, EASE } from '../motion/motion.ts';

export type CrowdKind = 'zombies' | 'people' | 'shadows' | 'police';
export type ExtraKind = 'policeCar' | 'ambulance' | 'fireTruck' | 'car' | 'dog' | 'cat' | 'crows';
export type LightKind = 'police' | 'fire' | 'alarm' | 'neon';

/** scenes where extras make no sense (close-ups, phone screens, black) */
export const NO_EXTRAS = new Set(['face', 'hand', 'phone.lock', 'phone.thread', 'phone.photo', 'black', 'split', 'logbook', 'mirror', 'radio']);
const LINE = C.stickLine;
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/* ------------------------------ vehicles ------------------------------ */
const Vehicle: React.FC<{ kind: ExtraKind; x: number; y: number; s: number; frame: number; flip?: boolean }> = ({ kind, x, y, s, frame, flip }) => {
  const body = kind === 'policeCar' ? '#F2F2F0' : kind === 'ambulance' ? '#F4F4F0' : kind === 'fireTruck' ? '#C8322B' : '#3D6FB0';
  const long = kind === 'fireTruck' || kind === 'ambulance';
  const L = (long ? 520 : 420) * s, Hh = (long ? 190 : 120) * s, wr = 42 * s;
  const on = Math.floor(frame / 5) % 2 === 0;
  const bar = kind === 'policeCar' || kind === 'ambulance' || kind === 'fireTruck';
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -1 : 1} 1)`}>
      <ellipse cx={0} cy={6 * s} rx={L * 0.55} ry={16 * s} fill="#000" opacity={0.35} />
      {/* body + cabin */}
      <path d={long
        ? `M${-L / 2} ${-wr} L${-L / 2} ${-Hh} L${L * 0.18} ${-Hh} L${L * 0.18} ${-Hh * 0.72} L${L * 0.42} ${-Hh * 0.6} L${L / 2} ${-wr * 1.4} L${L / 2} ${-wr} Z`
        : `M${-L / 2} ${-wr} L${-L / 2} ${-Hh * 0.62} L${-L * 0.26} ${-Hh * 0.66} L${-L * 0.14} ${-Hh} L${L * 0.2} ${-Hh} L${L * 0.33} ${-Hh * 0.64} L${L / 2} ${-Hh * 0.58} L${L / 2} ${-wr} Z`}
        fill={body} stroke={LINE} strokeWidth={6 * s} strokeLinejoin="round" />
      {kind === 'policeCar' && <rect x={-L / 2} y={-Hh * 0.5} width={L} height={Hh * 0.16} fill="#1F3A8A" />}
      {kind === 'ambulance' && <rect x={-L / 2} y={-Hh * 0.46} width={L} height={Hh * 0.1} fill="#D8332B" />}
      {kind === 'fireTruck' && [0, 1, 2, 3].map(k => <line key={k} x1={-L / 2 + 30 * s} y1={-Hh * 0.2 - k * 28 * s} x2={L * 0.1} y2={-Hh * 0.2 - k * 28 * s} stroke="#E8E2D6" strokeWidth={6 * s} />)}
      {/* windows */}
      {long
        ? <rect x={L * 0.22} y={-Hh * 0.68} width={L * 0.16} height={Hh * 0.22} fill="#1B2A44" stroke={LINE} strokeWidth={4 * s} />
        : <path d={`M${-L * 0.11} ${-Hh * 0.94} L${L * 0.18} ${-Hh * 0.94} L${L * 0.29} ${-Hh * 0.66} L${-L * 0.22} ${-Hh * 0.66} Z`} fill="#1B2A44" stroke={LINE} strokeWidth={4 * s} />}
      {/* light bar */}
      {bar && (
        <g>
          <rect x={-L * 0.1} y={-Hh - 20 * s} width={L * 0.22} height={20 * s} rx={6 * s} fill="#2A2A30" />
          <rect x={-L * 0.1} y={-Hh - 20 * s} width={L * 0.11} height={20 * s} rx={6 * s} fill={on ? '#FF2E2E' : '#5A1010'} />
          <rect x={L * 0.01} y={-Hh - 20 * s} width={L * 0.11} height={20 * s} rx={6 * s} fill={on ? '#14205A' : (kind === 'policeCar' ? '#2E6BFF' : '#FF2E2E')} />
          <circle cx={on ? -L * 0.045 : L * 0.065} cy={-Hh - 10 * s} r={120 * s} fill={on ? '#FF3030' : kind === 'policeCar' ? '#3070FF' : '#FF3030'} opacity={0.22} />
        </g>
      )}
      {/* headlight glow */}
      <circle cx={L / 2 - 14 * s} cy={-wr * 1.5} r={10 * s} fill="#FFE9A8" />
      <path d={`M${L / 2} ${-wr * 1.5} L${L / 2 + 420 * s} ${-wr * 3.2} L${L / 2 + 420 * s} ${wr * 0.4} Z`} fill="#FFE9A8" opacity={0.12} />
      {[-L * 0.3, L * 0.3].map((wx, k) => (
        <g key={k} transform={`rotate(${(frame * 9) % 360} ${wx} ${-wr * 0.4})`}>
          <circle cx={wx} cy={-wr * 0.4} r={wr} fill="#16161A" stroke={LINE} strokeWidth={4 * s} />
          <circle cx={wx} cy={-wr * 0.4} r={wr * 0.45} fill="#8A8A92" />
          <line x1={wx - wr * 0.4} y1={-wr * 0.4} x2={wx + wr * 0.4} y2={-wr * 0.4} stroke="#55555C" strokeWidth={4 * s} />
        </g>
      ))}
    </g>
  );
};

/* ------------------------------ animals ------------------------------ */
const Dog: React.FC<{ x: number; y: number; s: number; frame: number; moving: boolean; flip?: boolean }> = ({ x, y, s, frame, moving, flip }) => {
  const ph = moving ? frame / 4 : 0;
  const leg = (k: number) => (moving ? Math.sin(ph + k * Math.PI) * 22 : 0);
  const wag = Math.sin(frame / 2.2) * 24;
  const col = '#B07A45', dark = '#7A4E26';
  const legs: [number, number][] = [[-60, 0], [-34, 1], [40, 1], [64, 0]];
  return (
    <g transform={`translate(${x} ${y}) scale(${(flip ? -1 : 1) * s} ${s})`} stroke={LINE} strokeWidth={6} strokeLinejoin="round" strokeLinecap="round">
      <ellipse cx={0} cy={4} rx={90} ry={10} fill="#000" opacity={0.3} stroke="none" />
      {legs.map(([lx, k], i) => <line key={i} x1={lx} y1={-70} x2={lx + leg(k)} y2={0} stroke={i % 2 ? dark : col} strokeWidth={16} />)}
      <path d={`M-75 -85 q 0 -45 75 -45 q 70 0 75 40 q 0 30 -70 32 q -80 2 -80 -27 z`} fill={col} />
      <path d={`M-78 -100 q -40 ${-20 + wag * 0.3} -48 ${-50 + wag}`} fill="none" stroke={col} strokeWidth={14} />
      <circle cx={92} cy={-130} r={36} fill={col} />
      <path d="M112 -128 q 34 0 38 16 q -20 14 -46 4 z" fill={col} />
      <circle cx={148} cy={-116} r={7} fill="#15161B" stroke="none" />
      <path d="M78 -160 q -18 22 -6 52 q 22 -14 24 -48 z" fill={dark} />
      <circle cx={104} cy={-140} r={5} fill="#15161B" stroke="none" />
    </g>
  );
};

const Cat: React.FC<{ x: number; y: number; s: number; frame: number; flip?: boolean }> = ({ x, y, s, frame, flip }) => {
  const tail = Math.sin(frame / 9) * 18;
  const blink = frame % 90 < 4;
  return (
    <g transform={`translate(${x} ${y}) scale(${(flip ? -1 : 1) * s} ${s})`} stroke={LINE} strokeWidth={6} strokeLinejoin="round" strokeLinecap="round">
      <ellipse cx={0} cy={3} rx={60} ry={8} fill="#000" opacity={0.3} stroke="none" />
      <path d={`M-40 -10 q -60 ${-40 + tail} -40 ${-110 + tail}`} fill="none" stroke="#1E1E24" strokeWidth={14} />
      <path d="M-50 0 q -6 -80 40 -92 q 46 10 44 92 z" fill="#1E1E24" />
      <circle cx={10} cy={-110} r={34} fill="#1E1E24" />
      <path d="M-16 -128 l -6 -34 l 26 18 z M24 -134 l 14 -32 l 8 34 z" fill="#1E1E24" />
      {blink ? <><line x1={-4} y1={-112} x2={8} y2={-112} stroke="#E8D23A" strokeWidth={4} /><line x1={18} y1={-112} x2={30} y2={-112} stroke="#E8D23A" strokeWidth={4} /></>
        : <><ellipse cx={2} cy={-112} rx={7} ry={9} fill="#E8D23A" stroke="none" /><ellipse cx={24} cy={-112} rx={7} ry={9} fill="#E8D23A" stroke="none" /><line x1={2} y1={-119} x2={2} y2={-105} stroke="#111" strokeWidth={3} /><line x1={24} y1={-119} x2={24} y2={-105} stroke="#111" strokeWidth={3} /></>}
    </g>
  );
};

const Crows: React.FC<{ frame: number; seed: number }> = ({ frame, seed }) => (
  <g>
    {Array.from({ length: 5 }, (_, i) => {
      const sp = 3.2 + ((hashNoise(seed + i) + 1) / 2) * 2.5;
      const x = ((frame * sp + i * 260 + seed * 40) % (W + 400)) - 200;
      const y = 0.14 * H + i * 46 + Math.sin(frame / 10 + i) * 18;
      const flap = Math.sin(frame / 2.4 + i) * 16;
      const sc = 0.7 + (i % 3) * 0.2;
      return (
        <g key={i} transform={`translate(${x} ${y}) scale(${sc})`} fill="#121217">
          <path d={`M-34 ${-flap} Q -14 -4 0 4 Q 14 -4 34 ${-flap} Q 14 8 0 12 Q -14 8 -34 ${-flap} Z`} />
          <circle cx={4} cy={6} r={7} />
        </g>
      );
    })}
  </g>
);

/* ------------------------------ crowd ------------------------------ */
const CROWD_LOOK: Record<CrowdKind, CharacterVariant | undefined> = { zombies: 'zombie', people: undefined, shadows: undefined, police: 'police' };

const Crowd: React.FC<{ kind: CrowdKind; count: number; moving: 'toward' | 'across' | 'still'; frame: number; dur: number; floorY: number; startAt: number }> = ({ kind, count, moving, frame, dur, floorY, startAt }) => {
  const t = clamp01((frame - startAt) / Math.max(1, dur - startAt));
  const people = Array.from({ length: count }, (_, i) => {
    const r1 = (hashNoise(i * 3.1 + 7) + 1) / 2, r2 = (hashNoise(i * 5.7 + 3) + 1) / 2;
    const side = i % 2 === 0 ? -1 : 1;
    // keep the centre band (35-65 %) free for the main character
    const baseX = side < 0 ? 0.04 + r1 * 0.3 : 0.66 + r1 * 0.3;
    const depth = 0.55 + r2 * 0.45;
    return { i, baseX, depth, side, r1 };
  }).sort((a, b) => a.depth - b.depth);
  return (
    <g>
      {people.map(({ i, baseX, depth, side, r1 }) => {
        let x = baseX * W, d = depth;
        if (moving === 'across') x += ((t * 0.5 + r1) % 1 - 0.5) * W * 0.25 * -side;
        if (moving === 'toward') d = depth * (1 + 0.22 * EASE.inOutQuad(t));
        const size = 400 * d;
        const y = floorY - (1 - d) * 0.16 * H;
        const shamble = kind === 'zombies';
        const pose = moving === 'still' ? { ...POSES[shamble ? 'reachForward' : 'stand'] } : poseByName('walk', frame + i * 7, shamble ? 46 : 30);
        if (shamble) { pose.lArm = [80 + Math.sin(frame / 9 + i) * 8, 88]; pose.rArm = [84 + Math.cos(frame / 11 + i) * 8, 92]; pose.torso = 170 + Math.sin(frame / 13 + i) * 4; pose.head = 14; }
        const shadow = kind === 'shadows';
        return (
          <g key={i} opacity={shadow ? 0.92 : 0.95 - (1 - d) * 0.25}>
            <Stickman pose={pose} size={size} cx={x} cy={y - size * 0.46} facing={moving === 'across' ? (side > 0 ? -1 : 1) : (side > 0 ? -1 : 1)}
              variant={CROWD_LOOK[kind]} face={shadow ? 'blank' : kind === 'police' ? 'worried' : 'neutral'}
              color={shadow ? '#0C0C10' : undefined} shade={shadow ? '#08080B' : undefined} />
            {shadow && <><circle cx={x + (side > 0 ? -1 : 1) * size * 0.03} cy={y - size * 0.92} r={size * 0.012} fill="#FF3B30" /><circle cx={x + (side > 0 ? -1 : 1) * size * 0.055} cy={y - size * 0.92} r={size * 0.012} fill="#FF3B30" /></>}
          </g>
        );
      })}
    </g>
  );
};

/* ------------------------------ public layers ------------------------------ */
export interface ExtrasSpec { crowd?: { kind: CrowdKind; count?: number; moving?: 'toward' | 'across' | 'still'; at?: string }; extras?: ExtraKind[]; lights?: LightKind }

export function extrasOf(ctx: SceneCtx): ExtrasSpec {
  const s = ctx.sc.spec as unknown as ExtrasSpec;
  return { crowd: s.crowd, extras: s.extras, lights: s.lights };
}

/** In-world layer (inside the camera): crowd, vehicles, animals. */
export const SceneExtras: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  if (NO_EXTRAS.has(ctx.sc.scene)) return null;
  const e = extrasOf(ctx);
  if (!e.crowd && !e.extras?.length) return null;
  const floorY = 0.8 * H, f = ctx.local;
  const slide = (delay: number, n = 34) => EASE.outCubic(clamp01((f - delay) / n));
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
      {e.crowd && <Crowd kind={e.crowd.kind} count={Math.max(3, Math.min(14, e.crowd.count ?? 7))} moving={e.crowd.moving ?? 'toward'} frame={f} dur={ctx.dur} floorY={floorY} startAt={ctx.anchor(e.crowd.at, 0)} />}
      {(e.extras ?? []).map((k, i) => {
        switch (k) {
          case 'policeCar': case 'ambulance': case 'fireTruck':
            return <Vehicle key={k} kind={k} x={-0.5 * W + slide(4 + i * 10) * 0.68 * W} y={floorY + 40} s={0.9} frame={f < 38 + i * 10 ? f : 0} />;
          case 'car': { const x = ((f * 26) % (W * 2.4)) - 0.6 * W; return <Vehicle key={k} kind="car" x={x} y={floorY + 60} s={0.85} frame={f} />; }
          case 'dog': return <Dog key={k} x={W * 1.15 - slide(10 + i * 8, 40) * 0.42 * W} y={floorY + 20} s={1.0} frame={f} moving={f < 50 + i * 8} flip />;
          case 'cat': return <Cat key={k} x={0.12 * W} y={floorY + 10} s={1.0} frame={f} />;
          case 'crows': return <Crows key={k} frame={f} seed={i * 11} />;
          default: return null;
        }
      })}
    </svg>
  );
};

/** Screen-space coloured light wash over the scene (police red/blue, fire flicker, alarm pulse, neon). */
export const LightWash: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const k = extrasOf(ctx).lights ?? ((extrasOf(ctx).extras ?? []).some(x => x === 'policeCar') ? 'police' : (extrasOf(ctx).extras ?? []).some(x => x === 'ambulance' || x === 'fireTruck') ? 'alarm' : undefined);
  if (!k) return null;
  const f = ctx.local;
  if (k === 'police') {
    const red = Math.floor(f / 5) % 2 === 0;
    return <AbsoluteFill style={{ pointerEvents: 'none', mixBlendMode: 'screen', background: red ? 'radial-gradient(ellipse 80% 60% at 15% 40%, rgba(255,40,40,0.34), rgba(255,40,40,0) 70%)' : 'radial-gradient(ellipse 80% 60% at 85% 40%, rgba(40,90,255,0.36), rgba(40,90,255,0) 70%)' }} />;
  }
  if (k === 'fire') {
    const fl = 0.18 + 0.1 * ((hashNoise(Math.floor(f / 2)) + 1) / 2);
    return <AbsoluteFill style={{ pointerEvents: 'none', mixBlendMode: 'screen', background: `radial-gradient(ellipse 100% 60% at 50% 100%, rgba(255,120,30,${fl * 1.6}), rgba(255,80,20,0) 75%)` }} />;
  }
  if (k === 'alarm') {
    const a = 0.12 + 0.2 * Math.max(0, Math.sin(f / 6));
    return <AbsoluteFill style={{ pointerEvents: 'none', background: `rgba(255,30,30,${a})`, mixBlendMode: 'screen' }} />;
  }
  const h = Math.sin(f / 40);
  return <AbsoluteFill style={{ pointerEvents: 'none', mixBlendMode: 'screen', background: `linear-gradient(${120 + h * 30}deg, rgba(255,60,200,0.2), rgba(60,220,255,0.18))` }} />;
};
