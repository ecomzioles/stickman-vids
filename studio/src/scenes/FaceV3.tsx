// V3 close-up: head-and-shoulders of the character in a coloured set that matches where the story is
// (the shot before it), cartoon eyes that dart and blink, breathing, sweat, and an optional peephole view.
import React from 'react';
import { W, H, OVER, C } from '../design/tokens.ts';
import { SceneSvg, Glow, RGrad, variantFor } from './common.tsx';
import type { SceneCtx } from './ctx.ts';
import { Stickman, type Face } from '../rig/Stickman.tsx';
import { POSES } from '../rig/rig.ts';
import { hashStr } from '../motion/motion.ts';

type SetName = 'hall' | 'bedroom' | 'forest' | 'cabin' | 'car' | 'kitchen' | 'ward' | 'bath' | 'church' | 'street' | 'attic' | 'plain';

const SET_OF: Record<string, SetName> = {
  door: 'hall', doorSide: 'hall', hallway: 'hall', elevator: 'hall', stairwell: 'hall', switch: 'hall',
  bedroom: 'bedroom', window: 'bedroom', closet: 'bedroom', nursery: 'bedroom', livingroom: 'bedroom', mirror: 'bath', bathroom: 'bath',
  woods: 'forest', tracks: 'forest', looming: 'forest', cabin: 'cabin', car: 'car', street: 'street', building: 'street',
  kitchen: 'kitchen', ward: 'ward', church: 'church', attic: 'attic', basement: 'attic',
  lighthouse: 'street', lamproom: 'attic', spiral: 'attic', radio: 'cabin', logbook: 'cabin', gallery: 'street',
};

/** wall top / wall bottom / floor / key-light colour / rim colour */
const PAL: Record<SetName, [string, string, string, string, string]> = {
  hall: ['#2F5A57', '#1E3B39', '#7A2A26', '#F2C27A', '#7FD3C4'],
  bedroom: ['#3B3360', '#24203F', '#4A3426', '#F6B25E', '#9C8CFF'],
  forest: ['#1F3A2E', '#10221A', '#2A2117', '#FF9A4A', '#9FD8B0'],
  cabin: ['#5A3A24', '#3A2415', '#2A1B10', '#FF9A3C', '#FFC37A'],
  car: ['#1D2A44', '#121A2C', '#151515', '#E0463C', '#7FB4FF'],
  kitchen: ['#6B5A2A', '#4A3E1C', '#3A2E22', '#FFE3A8', '#FFD36B'],
  ward: ['#3F6B60', '#284840', '#3C4A48', '#DFF7EE', '#9FE3C8'],
  bath: ['#3A6670', '#24434A', '#1F5156', '#E8F6FF', '#9FE0F0'],
  church: ['#4A2A3A', '#2E1A25', '#3A2A1E', '#FFB35C', '#E07A9A'],
  street: ['#24334F', '#151E30', '#2A2A2E', '#FF9A2E', '#9CC6FF'],
  attic: ['#4F3E30', '#30251C', '#2B2018', '#F2A33C', '#C9B08A'],
  plain: ['#3A4458', '#232A38', '#2A2622', '#F2C27A', '#A9C4FF'],
};

const SetArt: React.FC<{ set: SetName; id: string; frame: number }> = ({ set, id, frame }) => {
  const [wt, wb, fl, key] = PAL[set];
  const floorY = 0.8 * H;
  const g: React.ReactNode[] = [];
  switch (set) {
    case 'hall':
      g.push(<rect key="dado" x={OVER.x} y={0.62 * H} width={OVER.w} height={14} fill="#173230" />);
      g.push(<rect key="frame" x={0.04 * W} y={0.12 * H} width={0.24 * W} height={0.68 * H} fill="#5A2E1C" />, <rect key="doorx" x={0.06 * W} y={0.14 * H} width={0.2 * W} height={0.66 * H} fill="#7B3F24" />, <circle key="knob" cx={0.23 * W} cy={0.5 * H} r={12} fill="#E2B65C" />);
      g.push(<rect key="lamp" x={0.78 * W} y={0.2 * H} width={60} height={90} rx={20} fill={key} opacity={0.9} />);
      break;
    case 'bedroom':
      g.push(<rect key="win" x={0.62 * W} y={0.1 * H} width={0.3 * W} height={0.32 * H} fill="#16204A" stroke="#2A2340" strokeWidth={18} />, <circle key="moon" cx={0.82 * W} cy={0.18 * H} r={34} fill="#E9ECFF" />, <line key="mull" x1={0.77 * W} y1={0.1 * H} x2={0.77 * W} y2={0.42 * H} stroke="#2A2340" strokeWidth={12} />);
      g.push(<rect key="poster" x={0.08 * W} y={0.16 * H} width={0.18 * W} height={0.22 * H} fill="#C8553D" />, <rect key="poster2" x={0.1 * W} y={0.18 * H} width={0.14 * W} height={0.12 * H} fill="#F2C27A" opacity={0.7} />);
      break;
    case 'forest':
      for (let i = 0; i < 7; i++) { const x = (i / 6) * W * 1.1 - 40; const w = 50 + (i % 3) * 30; g.push(<rect key={`t${i}`} x={x} y={-0.1 * H} width={w} height={1.0 * H} fill={i % 2 ? '#0C1912' : '#14261C'} />); }
      g.push(<circle key="moon" cx={0.8 * W} cy={0.12 * H} r={46} fill="#E9ECFF" opacity={0.9} />);
      break;
    case 'cabin':
      for (let i = 0; i < 14; i++) g.push(<rect key={`p${i}`} x={OVER.x} y={i * 0.06 * H} width={OVER.w} height={6} fill="#2A190E" opacity={0.6} />);
      g.push(<rect key="win" x={0.66 * W} y={0.14 * H} width={0.24 * W} height={0.22 * H} fill="#0E1A2E" stroke="#3A2415" strokeWidth={16} />);
      break;
    case 'car':
      g.push(<rect key="glass" x={OVER.x} y={0.08 * H} width={OVER.w} height={0.34 * H} fill="#0D1426" />, <rect key="pillar" x={0.72 * W} y={0.04 * H} width={70} height={0.42 * H} fill="#0A0F1C" transform={`rotate(12 ${0.72 * W} ${0.25 * H})`} />);
      g.push(<circle key="tail1" cx={0.2 * W} cy={0.3 * H} r={16} fill="#E0463C" opacity={0.85} />, <circle key="tail2" cx={0.3 * W} cy={0.3 * H} r={16} fill="#E0463C" opacity={0.85} />);
      break;
    case 'kitchen': case 'bath': case 'ward':
      for (let yy = 0; yy < 12; yy++) for (let xx = 0; xx < 9; xx++) g.push(<rect key={`k${yy}-${xx}`} x={xx * 130 - 40} y={0.1 * H + yy * 130} width={124} height={124} fill="#FFFFFF" opacity={set === 'ward' ? 0.025 : 0.05} />);
      if (set === 'kitchen') g.push(<rect key="cab" x={OVER.x} y={0.06 * H} width={OVER.w} height={0.16 * H} fill="#7A4A2A" />);
      if (set === 'ward') g.push(<rect key="curtain" x={0.7 * W} y={0} width={0.35 * W} height={0.8 * H} fill="#7FB3A8" opacity={0.6} />);
      break;
    case 'church':
      g.push(<path key="arch" d={`M${0.6 * W} ${0.45 * H} L${0.6 * W} ${0.2 * H} Q${0.75 * W} ${0.02 * H} ${0.9 * W} ${0.2 * H} L${0.9 * W} ${0.45 * H} Z`} fill="#2B1830" />);
      [['#C8553D', 0.66, 0.22], ['#3D7BC8', 0.78, 0.2], ['#E2B65C', 0.72, 0.32], ['#5BAA6A', 0.84, 0.33]].forEach(([c, x, y], i) => g.push(<rect key={`g${i}`} x={(x as number) * W} y={(y as number) * H} width={60} height={80} fill={c as string} opacity={0.75} />));
      break;
    case 'street':
      for (let i = 0; i < 6; i++) { const h = 0.25 * H + (i % 3) * 0.08 * H; g.push(<rect key={`b${i}`} x={i * 0.19 * W - 30} y={0.62 * H - h} width={0.17 * W} height={h} fill="#111827" />); for (let k = 0; k < 4; k++) g.push(<rect key={`w${i}${k}`} x={i * 0.19 * W} y={0.62 * H - h + 30 + k * 70} width={28} height={36} fill="#F2C27A" opacity={(i + k) % 3 === 0 ? 0.8 : 0.12} />); }
      g.push(<rect key="glow" x={OVER.x} y={0.5 * H} width={OVER.w} height={0.15 * H} fill="#FF7A2E" opacity={0.18} />);
      break;
    case 'attic':
      g.push(<path key="roof1" d={`M${OVER.x} ${0.35 * H} L${0.5 * W} ${-0.05 * H} L${W - OVER.x} ${0.35 * H}`} fill="none" stroke="#2B2018" strokeWidth={40} />);
      g.push(<circle key="bulb" cx={0.5 * W} cy={0.08 * H} r={20} fill="#FFE3A8" />);
      break;
    default: break;
  }
  void frame;
  return (
    <g>
      <defs><linearGradient id={`${id}-w`} x1={0} y1={0} x2={0} y2={1}><stop offset={0} stopColor={wt} /><stop offset={1} stopColor={wb} /></linearGradient></defs>
      <rect x={OVER.x} y={OVER.y} width={OVER.w} height={OVER.h} fill={`url(#${id}-w)`} />
      {g}
      <rect x={OVER.x} y={floorY} width={OVER.w} height={H - floorY - OVER.y} fill={fl} />
    </g>
  );
};

export const FaceV3: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const c = (ctx.sc.spec.chars ?? [])[0];
  const face = (c?.face ?? 'shock') as Face;
  const idx = ctx.tl.scenes.findIndex(s => s.id === ctx.sc.id);
  // the set: an explicit param, else the place of the nearest earlier non-face shot
  let set: SetName = (ctx.params.set as SetName) in PAL ? ctx.params.set : 'plain';
  if (!ctx.params.set) for (let i = idx - 1; i >= 0; i--) { const k = ctx.tl.scenes[i].scene; if (k !== 'face' && k !== 'black' && !k.startsWith('phone.')) { set = SET_OF[k] ?? 'plain'; break; } }
  const [, , , key] = PAL[set];
  const id = `fv-${ctx.sc.id}`;
  const L = ctx.local;
  const seed = hashStr(ctx.sc.id);
  // eyes glance aside now and then (worried / shock), blink every ~2.6 s
  const glancer = face === 'worried' || face === 'shock' || face === 'neutral';
  const seg = Math.floor((L + seed % 40) / 46), into = (L + seed % 40) - seg * 46;
  const side = (k: number) => (glancer && k % 3 === 1 ? -1 : 1);
  const ease = (t: number) => t * t * (3 - 2 * t);
  const glance = side(seg - 1) + (side(seg) - side(seg - 1)) * ease(Math.min(1, into / 7));
  const blink = face !== 'shock' && face !== 'scream' && ((L + seed % 50) % 78) < 3;
  const breathe = Math.sin(L / 16) * 0.004;
  const pose = { ...(POSES[face === 'scream' ? 'hunch' : 'stand']), lArm: [-22, -12] as [number, number], rArm: [22, 12] as [number, number], head: Math.sin(L / 37 + seed) * 3 + (face === 'worried' ? 5 : 0), y: breathe };
  const S = 0.27 * W / 0.105;
  const variant = c ? variantFor(ctx, c) : undefined;
  const peep = !!ctx.params.peephole;
  return (
    <SceneSvg>
      <SetArt set={set} id={id} frame={L} />
      <Glow id={`${id}-key`} cx={0.62 * W} cy={0.33 * H} rx={0.5 * W} ry={0.36 * H} color={key} o={0.26} />
      <Stickman pose={pose} size={S} cx={0.5 * W} cy={0.42 * H + 0.45 * S} face={face} facing={1} lookSide={glance as 1 | -1} limbScale={0.5} blink={blink}
        sweat={face === 'shock' ? (L % 50) / 50 : 0} variant={variant} tint={c?.tint === 'red' ? 'red' : undefined}
        color={c?.tint === 'red' ? '#F1D9D6' : undefined} />
      {peep && (
        <g>
          <defs><RGrad id={`${id}-pp`} stops={[[0, '#000', 0], [0.62, '#000', 0], [0.78, '#000', 0.85], [1, '#000', 1]]} /></defs>
          <rect x={OVER.x} y={OVER.y} width={OVER.w} height={OVER.h} fill={`url(#${id}-pp)`} />
        </g>
      )}
      <rect x={OVER.x} y={OVER.y} width={OVER.w} height={OVER.h} fill={C.ink} opacity={0.08} />
    </SceneSvg>
  );
};
