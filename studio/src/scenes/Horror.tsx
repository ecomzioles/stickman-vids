// The horror-film set: eight rooms for rule-free stories (basement, kitchen, attic, hospital ward, church, car,
// nursery, living room). Each one moves on its own (a swinging bulb, a turning mobile, TV static, rain on the glass)
// and each has a place where "she" can be seen: the pale long-haired figure, drawn with the Stickman 'pale' look.
// Params ending in At are anchors (w<k> / t<sec>); before that moment the thing is not there.
import React from 'react';
import { W, H, OVER } from '../design/tokens.ts';
import { SceneSvg, VGrad, RGrad, Chars, Bloom, Glow, Backdrop, Moon, FIGURE_H, tubeLevel } from './common.tsx';
import { ramp, type SceneCtx } from './ctx.ts';
import { Stickman } from '../rig/Stickman.tsx';
import { POSES, skeleton } from '../rig/rig.ts';
import { VARIANT_HEIGHT } from '../rig/Stickman.tsx';
import { hashNoise } from '../motion/motion.ts';

/** 0/1 for "has this anchor passed"; a missing anchor means "from the start" when `on` is true. */
const after = (ctx: SceneCtx, on: unknown, at?: string, fade = 6) => (on ? ramp(ctx.local, ctx.anchor(at, 0), fade) : 0);

/** The pale figure, standing still, for windows, mirrors and screens. Flickers in over a few frames. */
const Her: React.FC<{ cx: number; cy?: number; headY?: number; size: number; o: number; frame: number; facing?: 1 | -1; tilt?: number; pose?: string; color?: string }> = ({ cx, cy: cy0, headY, size, o, frame, facing = 1, tilt = 0, pose: pn = 'stand', color }) => {
  if (o <= 0) return null;
  const flick = o < 1 ? (Math.floor(frame / 2) % 2 ? o : o * 0.4) : 1;
  const base = POSES[pn] ?? POSES.stand;
  const pose = { ...base, head: base.head + tilt };
  // place by the head when asked (windows, mirrors, screens): undo the rig's head offset and the tall-look lift
  const S = size * VARIANT_HEIGHT.pale, lift = (S - size) * 0.46;
  const cy = headY !== undefined ? headY + lift - (skeleton(pose).headC[1] + pose.y) * S : (cy0 ?? 0);
  return <Stickman pose={pose} size={size} cx={cx} cy={cy} facing={facing} face="blank" variant="pale" opacity={flick} color={color} shade={color} />;
};

/* ------------------------------ BASEMENT ------------------------------ */
// params: bulbOff (anchor: the bulb dies), swing, furnace, her (+herAt): she stands under the stairs
export const Basement: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const pr = ctx.params, t = ctx.local / ctx.fps;
  const off = pr.bulbOff ? ramp(ctx.local, ctx.anchor(pr.bulbOff, 0), 3) : 0;
  const swing = pr.swing !== false ? Math.sin(t * 1.6) * 7 : 0;
  const bx = 0.56 * W, by = 0.2 * H, bulbX = bx + Math.sin(swing * Math.PI / 180) * 300;
  const lvl = (1 - off) * tubeLevel(ctx.local, 3, !!pr.flicker);
  const floor = 0.84 * H, her = after(ctx, pr.her, pr.herAt);
  return (
    <SceneSvg>
      <Backdrop id="bm-wall" top="#16140F" bottom="#221D16" />
      {/* breeze-block wall */}
      {Array.from({ length: 14 }, (_, r) => Array.from({ length: 6 }, (_, c) => <rect key={`${r}-${c}`} x={OVER.x + c * 220 + (r % 2) * 110} y={0.08 * H + r * 90} width={212} height={84} fill="#2B261E" opacity={0.5 + 0.2 * hashNoise(r * 7 + c)} />))}
      {/* shelves with jars */}
      <rect x={0.68 * W} y={0.36 * H} width={0.3 * W} height={14} fill="#4A3B28" /><rect x={0.68 * W} y={0.48 * H} width={0.3 * W} height={14} fill="#4A3B28" />
      {[0, 1, 2, 3, 4].map(i => <rect key={i} x={0.7 * W + i * 60} y={0.36 * H - 70 + (i % 2) * 14} width={44} height={70 - (i % 2) * 14} rx={8} fill={['#5C6B3A', '#7A4A2A', '#A07461'][i % 3]} opacity={0.8} />)}
      {/* the stairs coming down on the left, with an open back */}
      {Array.from({ length: 9 }, (_, i) => <rect key={i} x={OVER.x + i * 52} y={0.12 * H + i * 0.08 * H} width={240} height={22} fill="#3C3022" />)}
      <line x1={OVER.x + 60} y1={0.1 * H} x2={0.42 * W} y2={floor} stroke="#2A2117" strokeWidth={26} />
      {/* furnace glow at the back */}
      {pr.furnace !== false && <>
        <rect x={0.08 * W} y={0.5 * H} width={190} height={0.34 * H} rx={10} fill="#3E312B" />
        <rect x={0.12 * W} y={0.62 * H} width={110} height={60} rx={6} fill="#FF7A2A" opacity={0.55 + 0.25 * Math.sin(t * 7) * Math.sin(t * 3.1)} />
        <Glow id="bm-fur" cx={0.17 * W} cy={0.64 * H} rx={300} color="#FF7A2A" o={0.25} />
      </>}
      {/* she waits in the dark under the stairs */}
      <Her cx={0.28 * W} cy={floor - FIGURE_H * 0.46 - 20} size={FIGURE_H * 0.95} o={her * (0.55 + 0.45 * off)} frame={ctx.local} />
      <rect x={OVER.x} y={floor} width={OVER.w} height={H} fill="#100E0B" />
      {/* water on the floor catches the bulb */}
      <ellipse cx={0.6 * W} cy={floor + 90} rx={260} ry={26} fill="#D0B8AE" opacity={0.18 * lvl} />
      <Chars ctx={ctx} floorY={floor + 40} defaultX={0.6} />
      {/* bulb on its cord; its light pool swings with it */}
      <line x1={bx} y1={OVER.y} x2={bulbX} y2={by} stroke="#111" strokeWidth={4} />
      <circle cx={bulbX} cy={by + 18} r={20} fill={lvl > 0.1 ? '#FFE7A8' : '#3A362C'} />
      {lvl > 0.05 && <Bloom id="bm-b" cx={bulbX} cy={by + 18} r={70} color="#FFD27A" o={lvl} />}
      <defs><RGrad id="bm-pool" stops={[[0, '#FFD27A', 0.22 * lvl], [1, '#FFD27A', 0]]} /></defs>
      <ellipse cx={bulbX + (bulbX - bx) * 1.6} cy={floor + 60} rx={420} ry={110} fill="url(#bm-pool)" />
      <rect x={OVER.x} y={OVER.y} width={OVER.w} height={OVER.h} fill="#000" opacity={0.62 * off} />
    </SceneSvg>
  );
};

/* ------------------------------ KITCHEN ------------------------------ */
// params: fridgeOpen (+fridgeAt), outside (+outsideAt): her shape behind the back-door glass, knife (one missing from the block)
export const Kitchen: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const pr = ctx.params, t = ctx.local / ctx.fps;
  const fridge = after(ctx, pr.fridgeOpen, pr.fridgeAt, 10), out = after(ctx, pr.outside, pr.outsideAt);
  const floor = 0.82 * H;
  return (
    <SceneSvg>
      <Backdrop id="kt-wall" top="#594F33" bottom="#473F2A" />
      {/* tiles behind the counter */}
      {Array.from({ length: 10 }, (_, i) => <line key={i} x1={OVER.x} y1={0.42 * H + i * 40} x2={OVER.x + OVER.w} y2={0.42 * H + i * 40} stroke="#FFF" strokeOpacity={0.04} strokeWidth={2} />)}
      {/* back door with a glass pane, moon outside */}
      <rect x={0.06 * W} y={0.2 * H} width={0.3 * W} height={0.62 * H} fill="#776941" stroke="#3C3625" strokeWidth={10} />
      <rect x={0.1 * W} y={0.25 * H} width={0.22 * W} height={0.22 * H} fill="#9A864E" />
      <Moon cx={0.27 * W} cy={0.3 * H} r={26} id="kt-moon" />
      <defs><clipPath id="kt-pane"><rect x={0.1 * W} y={0.25 * H} width={0.22 * W} height={0.22 * H} /></clipPath></defs>
      {out > 0 && <g opacity={out} clipPath="url(#kt-pane)"><Her cx={0.2 * W} headY={0.31 * H} size={FIGURE_H * 1.25} o={1} frame={ctx.local} /></g>}
      <rect x={0.1 * W} y={0.25 * H} width={0.22 * W} height={0.22 * H} fill="#DED5BA" opacity={0.08} />
      <line x1={0.21 * W} y1={0.25 * H} x2={0.21 * W} y2={0.47 * H} stroke="#3C3625" strokeWidth={8} />
      <circle cx={0.31 * W} cy={0.55 * H} r={12} fill="#9A8F7A" />
      {/* counter, sink and knife block */}
      <rect x={0.42 * W} y={0.5 * H} width={0.6 * W} height={0.32 * H} fill="#6A5D3B" />
      <rect x={0.4 * W} y={0.49 * H} width={0.64 * W} height={22} fill="#A69052" />
      <rect x={0.86 * W} y={0.43 * H} width={70} height={0.06 * H} rx={6} fill="#4A3B2C" />
      {[0, 1, 2, 3].map(i => (pr.knife && i === 2) ? null : <rect key={i} x={0.865 * W + i * 15} y={0.41 * H} width={8} height={40} fill="#4C442D" />)}
      {/* wall clock */}
      <circle cx={0.62 * W} cy={0.16 * H} r={58} fill="#D8D6CE" stroke="#776941" strokeWidth={10} />
      <line x1={0.62 * W} y1={0.16 * H} x2={0.62 * W + 30} y2={0.16 * H - 22} stroke="#4D452D" strokeWidth={6} strokeLinecap="round" />
      <line x1={0.62 * W} y1={0.16 * H} x2={0.62 * W + Math.sin(t * 6.28 / 60) * 46} y2={0.16 * H - Math.cos(t * 6.28 / 60) * 46} stroke="#C0392B" strokeWidth={3} />
      {/* fridge: the door swings open and its cold light floods the floor */}
      <rect x={0.42 * W} y={0.18 * H} width={0.2 * W} height={0.64 * H} rx={14} fill="#DED5BA" />
      {fridge > 0 && <>
        <Glow id="kt-fr" cx={0.52 * W} cy={0.5 * H} rx={500} ry={700} color="#DDEBFF" o={0.35 * fridge} />
        <rect x={0.43 * W} y={0.19 * H} width={0.18 * W} height={0.62 * H} rx={8} fill="#EEF4FF" opacity={0.85 * fridge} />
        <polygon points={`${0.62 * W},${0.18 * H} ${0.62 * W + 160 * fridge},${0.15 * H} ${0.62 * W + 160 * fridge},${0.86 * H} ${0.62 * W},${0.82 * H}`} fill="#DED5BA" />
        <polygon points={`${0.42 * W},${floor} ${0.62 * W},${floor} ${0.95 * W},${H} ${0.1 * W},${H}`} fill="#DDEBFF" opacity={0.12 * fridge} />
      </>}
      <rect x={OVER.x} y={floor} width={OVER.w} height={H} fill="#342E20" />
      <Chars ctx={ctx} floorY={floor + 50} defaultX={0.72} focus={fridge > 0 ? [0.52 * W, 0.45 * H] : null} />
    </SceneSvg>
  );
};

/* ------------------------------ ATTIC ------------------------------ */
// params: hatchOpen (light from the hatch), rocking (+rockAt): the empty chair rocks by itself, her (+herAt): she sits in it
export const Attic: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const pr = ctx.params, t = ctx.local / ctx.fps;
  const rock = after(ctx, pr.rocking, pr.rockAt, 12), her = after(ctx, pr.her, pr.herAt);
  const a = Math.sin(t * 2.2) * 9 * rock;
  const floor = 0.7 * H, chX = 0.58 * W, chY = floor + 40;
  return (
    <SceneSvg>
      <Backdrop id="at-bg" top="#2B231D" bottom="#1E1914" />
      {/* roof pitch and rafters */}
      <polygon points={`${OVER.x},${0.6 * H} ${W / 2},${0.02 * H} ${OVER.x + OVER.w},${0.6 * H} ${OVER.x + OVER.w},${OVER.y} ${OVER.x},${OVER.y}`} fill="#201A16" />
      {Array.from({ length: 7 }, (_, i) => <line key={i} x1={W / 2} y1={0.02 * H} x2={OVER.x + i * (OVER.w / 6)} y2={0.6 * H + Math.abs(i - 3) * 30} stroke="#2E241A" strokeWidth={18} />)}
      {/* round window and moonlight beam */}
      <circle cx={W / 2} cy={0.2 * H} r={80} fill="#8F6D50" stroke="#2E241A" strokeWidth={14} />
      <Moon cx={W / 2 + 20} cy={0.19 * H} r={22} id="at-moon" />
      <polygon points={`${W / 2 - 70},${0.22 * H} ${W / 2 + 70},${0.22 * H} ${W / 2 + 330},${floor + 60} ${W / 2 - 230},${floor + 60}`} fill="#DCCBBC" opacity={0.07} />
      {/* boxes and a sheet over something */}
      <rect x={0.06 * W} y={0.62 * H} width={170} height={0.18 * H} fill="#4A3A26" /><rect x={0.12 * W} y={0.55 * H} width={130} height={0.08 * H} fill="#5A4630" />
      <path d={`M${0.82 * W} ${floor} Q${0.86 * W} ${0.55 * H} ${0.95 * W} ${0.52 * H} Q${1.04 * W} ${0.56 * H} ${1.08 * W} ${floor} Z`} fill="#BDB6A6" opacity={0.75} />
      <rect x={OVER.x} y={floor} width={OVER.w} height={H} fill="#140F0B" />
      {Array.from({ length: 8 }, (_, i) => <line key={i} x1={OVER.x} y1={floor + 20 + i * 70} x2={OVER.x + OVER.w} y2={floor + 20 + i * 70} stroke="#000" strokeOpacity={0.35} strokeWidth={3} />)}
      {/* the hatch in the floor, lit from the landing below */}
      {pr.hatchOpen !== false && <>
        <rect x={0.18 * W} y={floor + 120} width={220} height={60} fill="#FFD9A0" opacity={0.65} />
        <Glow id="at-h" cx={0.18 * W + 110} cy={floor + 140} rx={260} ry={120} color="#FFC77A" o={0.3} />
      </>}
      {/* the rocking chair */}
      <g transform={`rotate(${a} ${chX} ${chY})`}>
        <path d={`M${chX - 110} ${chY} Q${chX} ${chY + 40} ${chX + 110} ${chY}`} fill="none" stroke="#7A6248" strokeWidth={12} />
        <line x1={chX - 70} y1={chY + 12} x2={chX - 60} y2={chY - 140} stroke="#7A6248" strokeWidth={12} />
        <line x1={chX + 60} y1={chY + 12} x2={chX + 50} y2={chY - 140} stroke="#7A6248" strokeWidth={12} />
        <line x1={chX - 66} y1={chY - 140} x2={chX + 54} y2={chY - 140} stroke="#7A6248" strokeWidth={14} />
        <line x1={chX + 52} y1={chY - 140} x2={chX + 74} y2={chY - 340} stroke="#7A6248" strokeWidth={12} />
        <line x1={chX - 30} y1={chY - 140} x2={chX - 8} y2={chY - 330} stroke="#7A6248" strokeWidth={12} />
        {her > 0 && <Her cx={chX + 5} headY={chY - 360} size={FIGURE_H * 0.95} o={her} frame={ctx.local} facing={-1} pose="sit" />}
      </g>
      <Chars ctx={ctx} floorY={floor + 60} defaultX={0.3} focus={[chX, chY - 200]} />
    </SceneSvg>
  );
};

/* ------------------------------ HOSPITAL WARD ------------------------------ */
// params: curtain open|shut|shadow (her silhouette on the drawn curtain), flatline (anchor), flicker, beds 2-4
export const Ward: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const pr = ctx.params;
  const lvl = tubeLevel(ctx.local, 7, pr.flicker !== false);
  const flat = pr.flatline ? ctx.local >= ctx.anchor(pr.flatline, 0) : false;
  const floor = 0.8 * H, curtain = pr.curtain ?? 'shut';
  const sh = curtain === 'shadow' ? ramp(ctx.local, ctx.anchor(pr.shadowAt, 0), 10) : 0;
  // monitor trace: a heartbeat every second, then a flat line
  const trace = Array.from({ length: 60 }, (_, i) => {
    const x = 0.66 * W + i * 5, ph = ((ctx.local + i * 0.6) % 30) / 30;
    const y = flat ? 0 : (ph > 0.4 && ph < 0.45 ? -38 : ph > 0.45 && ph < 0.5 ? 26 : 0);
    return `${x},${0.33 * H + y}`;
  }).join(' ');
  return (
    <SceneSvg>
      <Backdrop id="wd-wall" top="#1A2524" bottom="#121B1A" />
      {/* tubes */}
      {[0.2, 0.5, 0.8].map((x, i) => <g key={i}><rect x={x * W - 120} y={0.05 * H} width={240} height={18} rx={9} fill="#E8F6F0" opacity={0.3 + 0.7 * lvl * (i === 1 ? 1 : 0.85)} /><Glow id={`wd-t${i}`} cx={x * W} cy={0.06 * H} rx={420} ry={360} color="#CFEDE2" o={0.16 * lvl} /></g>)}
      {/* far bed with its curtain rail */}
      <line x1={0.04 * W} y1={0.15 * H} x2={0.56 * W} y2={0.15 * H} stroke="#8CBCAA" strokeWidth={8} />
      <rect x={0.08 * W} y={0.5 * H} width={0.42 * W} height={90} rx={14} fill="#BFD9D0" />
      {curtain !== 'open' && <>
        <path d={`M${0.04 * W} ${0.15 * H} ${Array.from({ length: 9 }, (_, i) => `Q${0.04 * W + (i + 0.5) * 0.058 * W} ${0.15 * H + 30} ${0.04 * W + (i + 1) * 0.058 * W} ${0.15 * H}`).join(' ')} L${0.56 * W} ${0.74 * H} L${0.04 * W} ${0.74 * H} Z`} fill="#7FA79C" opacity={0.92} />
        {Array.from({ length: 9 }, (_, i) => <line key={i} x1={0.07 * W + i * 0.058 * W} y1={0.16 * H} x2={0.07 * W + i * 0.058 * W} y2={0.74 * H} stroke="#5E8378" strokeWidth={6} opacity={0.6} />)}
        {sh > 0 && <g opacity={0.8 * sh}><Her cx={0.3 * W} headY={0.3 * H} size={FIGURE_H * 1.35} o={1} frame={ctx.local} color="#22302C" /></g>}
      </>}
      {/* near bed and the monitor */}
      <rect x={0.58 * W} y={0.25 * H} width={0.3 * W} height={0.15 * H} rx={12} fill="#0C1312" stroke="#70AB95" strokeWidth={8} />
      <polyline points={trace} fill="none" stroke={flat ? '#FF5A4E' : '#5CFF9D'} strokeWidth={5} />
      <text x={0.84 * W} y={0.28 * H} fontFamily="Inter, sans-serif" fontSize={34} fill={flat ? '#FF5A4E' : '#5CFF9D'} textAnchor="end">{flat ? '0' : '72'}</text>
      <line x1={0.93 * W} y1={0.12 * H} x2={0.93 * W} y2={floor} stroke="#BFD9D0" strokeWidth={8} />
      <rect x={0.9 * W} y={0.14 * H} width={60} height={90} rx={16} fill="#BFE3F2" opacity={0.5} />
      <rect x={OVER.x} y={floor} width={OVER.w} height={H} fill="#0E1514" />
      <line x1={OVER.x} y1={floor + 2} x2={OVER.x + OVER.w} y2={floor + 2} stroke="#CFEDE2" strokeOpacity={0.15 * lvl} strokeWidth={4} />
      <Chars ctx={ctx} floorY={floor + 50} defaultX={0.62} />
      <rect x={OVER.x} y={OVER.y} width={OVER.w} height={OVER.h} fill="#000" opacity={0.35 * (1 - lvl)} />
    </SceneSvg>
  );
};

/* ------------------------------ CHURCH ------------------------------ */
// params: candlesOut (anchor), her (+herAt): she sits in the front pew, back to you, bell
export const Church: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const pr = ctx.params, t = ctx.local / ctx.fps;
  const out = pr.candlesOut ? ramp(ctx.local, ctx.anchor(pr.candlesOut, 0), 8) : 0;
  const her = after(ctx, pr.her, pr.herAt, 10), floor = 0.82 * H;
  return (
    <SceneSvg>
      <Backdrop id="ch-bg" top="#281C22" bottom="#392831" />
      {/* arched stained-glass window behind the altar */}
      <path d={`M${0.36 * W} ${0.48 * H} L${0.36 * W} ${0.2 * H} Q${0.5 * W} ${0.04 * H} ${0.64 * W} ${0.2 * H} L${0.64 * W} ${0.48 * H} Z`} fill="#6D4257" stroke="#281C22" strokeWidth={14} />
      {[['#7B2E3A', 0.4, 0.22], ['#A76A89', 0.55, 0.24], ['#7B6A2E', 0.46, 0.34], ['#A76A89', 0.56, 0.38], ['#2E7B55', 0.42, 0.42]].map(([c, x, y], i) => <rect key={i} x={(x as number) * W} y={(y as number) * H} width={70} height={90} fill={c as string} opacity={0.55} />)}
      <line x1={0.5 * W} y1={0.12 * H} x2={0.5 * W} y2={0.48 * H} stroke="#281C22" strokeWidth={10} />
      <line x1={0.36 * W} y1={0.3 * H} x2={0.64 * W} y2={0.3 * H} stroke="#281C22" strokeWidth={10} />
      <polygon points={`${0.38 * W},${0.48 * H} ${0.62 * W},${0.48 * H} ${0.9 * W},${floor + 200} ${0.1 * W},${floor + 200}`} fill="#D9BFCC" opacity={0.06} />
      {/* altar and candles */}
      <rect x={0.32 * W} y={0.5 * H} width={0.36 * W} height={0.08 * H} fill="#2A2530" />
      {[0.36, 0.42, 0.58, 0.64].map((x, i) => {
        const fl = (1 - out) * (0.8 + 0.2 * Math.sin(t * 9 + i * 2) * Math.sin(t * 4 + i));
        return <g key={i}><rect x={x * W - 8} y={0.45 * H} width={16} height={0.05 * H} fill="#E9E1CC" />
          {fl > 0.05 && <><ellipse cx={x * W} cy={0.445 * H} rx={8} ry={16} fill="#FFC870" opacity={fl} /><Glow id={`ch-c${i}`} cx={x * W} cy={0.445 * H} rx={150} color="#FFB45A" o={0.3 * fl} /></>}
          {out > 0.5 && <path d={`M${x * W} ${0.44 * H} q 10 -30 -4 -60 q -10 -30 6 -60`} fill="none" stroke="#D9BFCC" strokeWidth={3} opacity={0.4 * (1 - ramp(ctx.local, ctx.anchor(pr.candlesOut, 0) + 30, 60))} />}
        </g>;
      })}
      {/* pews in perspective; she sits in the front one */}
      {[0, 1, 2, 3].map(i => {
        const y = 0.58 * H + i * 0.07 * H, k = 1 + i * 0.25;
        return <g key={i}>
          {i === 0 && her > 0 && <Her cx={0.4 * W} cy={y - FIGURE_H * 0.2} size={FIGURE_H * 0.75} o={her} frame={ctx.local} facing={-1} />}
          <rect x={0.5 * W - 0.3 * W * k} y={y} width={0.24 * W * k} height={30 * k} fill="#3A2A1E" />
          <rect x={0.5 * W + 0.06 * W * k} y={y} width={0.24 * W * k} height={30 * k} fill="#3A2A1E" />
        </g>;
      })}
      <rect x={OVER.x} y={floor} width={OVER.w} height={H} fill="#261C21" />
      <Chars ctx={ctx} floorY={floor + 60} defaultX={0.5} />
      <rect x={OVER.x} y={OVER.y} width={OVER.w} height={OVER.h} fill="#000" opacity={0.4 * out} />
    </SceneSvg>
  );
};

/* ------------------------------ CAR (driver's seat) ------------------------------ */
// params: mirror (+mirrorAt): she is in the back seat in the rear-view mirror, rain, wipers, headlights off|on, figureRoad (+roadAt)
export const CarInterior: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const pr = ctx.params, t = ctx.local / ctx.fps;
  const mir = after(ctx, pr.mirror, pr.mirrorAt), road = after(ctx, pr.figureRoad, pr.roadAt);
  const lights = pr.headlights !== false;
  const wipe = pr.wipers ? Math.abs(Math.sin(t * 1.8)) * 80 : 0;
  return (
    <SceneSvg>
      {/* night road through the windscreen */}
      <Backdrop id="cr-sky" top="#05060B" bottom="#0E1220" />
      <polygon points={`${0.44 * W},${0.36 * H} ${0.56 * W},${0.36 * H} ${1.1 * W},${0.62 * H} ${-0.1 * W},${0.62 * H}`} fill="#2F3544" />
      {lights && <polygon points={`${0.44 * W},${0.36 * H} ${0.56 * W},${0.36 * H} ${0.95 * W},${0.62 * H} ${0.05 * W},${0.62 * H}`} fill="#FFF2C8" opacity={0.16} />}
      {Array.from({ length: 6 }, (_, i) => { const k = ((t * 0.9 + i / 6) % 1); return <rect key={i} x={W / 2 - 4 - k * 14} y={0.36 * H + k * k * 0.26 * H} width={8 + k * 28} height={6 + k * 40} fill="#E8E2C8" opacity={0.6} />; })}
      {road > 0 && <Her cx={0.56 * W} cy={0.47 * H} size={FIGURE_H * 0.5} o={road * (lights ? 1 : 0.5)} frame={ctx.local} />}
      {/* trees at the edges */}
      {[-1, 1].map(s => Array.from({ length: 4 }, (_, i) => <polygon key={`${s}${i}`} points={`${W / 2 + s * (300 + i * 140)},${0.2 * H + i * 10} ${W / 2 + s * (240 + i * 140)},${0.5 * H} ${W / 2 + s * (360 + i * 140)},${0.5 * H}`} fill="#151820" />))}
      {/* rain streaks and the wiper */}
      {pr.rain && Array.from({ length: 40 }, (_, i) => { const x = ((hashNoise(i * 3.3) + 1) / 2) * W, y = (((t * 900 + i * 97) % (0.55 * H))); return <line key={i} x1={x} y1={y} x2={x - 6} y2={y + 30} stroke="#BFC7D9" strokeOpacity={0.35} strokeWidth={3} />; })}
      {pr.wipers && <line x1={0.3 * W} y1={0.6 * H} x2={0.3 * W + Math.cos((180 - wipe) * Math.PI / 180) * 520} y2={0.6 * H - Math.sin((180 - wipe) * Math.PI / 180) * 520 * 0.55} stroke="#14161B" strokeWidth={12} strokeLinecap="round" />}
      {/* car body: roof, pillars, dashboard, wheel */}
      <rect x={OVER.x} y={OVER.y} width={OVER.w} height={0.1 * H - OVER.y} fill="#16191F" />
      <polygon points={`${OVER.x},${OVER.y} ${0.06 * W},${OVER.y} ${0.02 * W},${0.62 * H} ${OVER.x},${0.62 * H}`} fill="#191C23" />
      <polygon points={`${OVER.x + OVER.w},${OVER.y} ${0.94 * W},${OVER.y} ${0.98 * W},${0.62 * H} ${OVER.x + OVER.w},${0.62 * H}`} fill="#191C23" />
      <rect x={OVER.x} y={0.6 * H} width={OVER.w} height={H} fill="#1F232B" />
      <rect x={0.08 * W} y={0.64 * H} width={0.36 * W} height={0.08 * H} rx={20} fill="#14171D" />
      {[0, 1].map(i => <g key={i}><circle cx={0.18 * W + i * 0.16 * W} cy={0.68 * H} r={52} fill="#1E232F" stroke="#7C8CB2" strokeWidth={4} /><line x1={0.18 * W + i * 0.16 * W} y1={0.68 * H} x2={0.18 * W + i * 0.16 * W - 30} y2={0.68 * H - 30} stroke="#FF7A3A" strokeWidth={4} /></g>)}
      <Glow id="cr-dash" cx={0.26 * W} cy={0.68 * H} rx={300} ry={120} color="#B5BED3" o={0.15} />
      <circle cx={0.26 * W} cy={0.8 * H} r={250} fill="none" stroke="#14161B" strokeWidth={40} />
      <line x1={0.26 * W - 240} y1={0.8 * H} x2={0.26 * W + 240} y2={0.8 * H} stroke="#14161B" strokeWidth={34} />
      {/* rear-view mirror: the back seat, and her in it */}
      <rect x={0.56 * W} y={0.12 * H} width={0.34 * W} height={0.085 * H} rx={24} fill="#1E222B" stroke="#363E50" strokeWidth={10} />
      <defs><clipPath id="cr-mir"><rect x={0.56 * W + 8} y={0.12 * H + 8} width={0.34 * W - 16} height={0.085 * H - 16} rx={18} /></clipPath></defs>
      <g clipPath="url(#cr-mir)">
        <defs><VGrad id="cr-back" stops={[[0, '#93A1C0'], [1, '#4A5774']]} /></defs>
        <rect x={0.56 * W} y={0.12 * H} width={0.34 * W} height={0.085 * H} fill="url(#cr-back)" />
        <rect x={0.58 * W} y={0.175 * H} width={0.3 * W} height={60} rx={14} fill="#586991" />
        {mir > 0 && <Her cx={0.73 * W} headY={0.165 * H} size={FIGURE_H * 1.5} o={mir} frame={ctx.local} />}
      </g>
      <line x1={0.73 * W} y1={0.1 * H} x2={0.73 * W} y2={0.12 * H} stroke="#363E50" strokeWidth={14} />
    </SceneSvg>
  );
};

/* ------------------------------ NURSERY ------------------------------ */
// params: mobile (turning), cribEmpty, nightlight, her (+herAt): she leans over the crib, rocking (+rockAt) the crib moves
export const Nursery: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const pr = ctx.params, t = ctx.local / ctx.fps;
  const her = after(ctx, pr.her, pr.herAt, 10), rock = after(ctx, pr.rocking, pr.rockAt, 10);
  const floor = 0.82 * H, cx = 0.56 * W, cy = 0.66 * H;
  const spin = pr.mobile !== false ? t * 0.9 : 0, sway = Math.sin(t * 2.4) * 6 * rock;
  return (
    <SceneSvg>
      <Backdrop id="nu-wall" top="#563A44" bottom="#482F38" />
      {/* stars wallpaper */}
      {Array.from({ length: 26 }, (_, i) => <circle key={i} cx={((hashNoise(i * 1.7) + 1) / 2) * W} cy={((hashNoise(i * 4.1) + 1) / 2) * 0.7 * H} r={5} fill="#E9DFA8" opacity={0.18} />)}
      {/* nightlight in the socket: a soft moon glow */}
      {pr.nightlight !== false && <><circle cx={0.14 * W} cy={0.7 * H} r={22} fill="#FFE9A8" /><Glow id="nu-nl" cx={0.14 * W} cy={0.7 * H} rx={340} color="#FFD98A" o={0.28} /></>}
      {/* window */}
      <rect x={0.68 * W} y={0.12 * H} width={0.26 * W} height={0.26 * H} fill="#835365" stroke="#3B262E" strokeWidth={14} />
      <Moon cx={0.8 * W} cy={0.2 * H} r={28} id="nu-moon" />
      {/* she stands over the crib, her hair hanging down into it */}
      <Her cx={cx + 120} cy={floor - FIGURE_H * 0.46 - 30} size={FIGURE_H * 1.05} o={her} frame={ctx.local} facing={-1} tilt={-25} />
      <rect x={OVER.x} y={floor} width={OVER.w} height={H} fill="#3B262E" />
      {/* the crib */}
      <g transform={`rotate(${sway} ${cx} ${floor})`}>
        <rect x={cx - 230} y={cy - 40} width={460} height={130} fill="#D9D3C4" opacity={0.25} />
        {Array.from({ length: 13 }, (_, i) => <line key={i} x1={cx - 220 + i * 37} y1={cy - 120} x2={cx - 220 + i * 37} y2={cy + 100} stroke="#E8E2D2" strokeWidth={9} />)}
        <rect x={cx - 240} y={cy - 130} width={480} height={20} rx={10} fill="#E8E2D2" /><rect x={cx - 240} y={cy + 90} width={480} height={20} rx={10} fill="#E8E2D2" />
        <line x1={cx - 240} y1={cy + 110} x2={cx - 240} y2={floor} stroke="#E8E2D2" strokeWidth={14} /><line x1={cx + 240} y1={cy + 110} x2={cx + 240} y2={floor} stroke="#E8E2D2" strokeWidth={14} />
        {!pr.cribEmpty && <ellipse cx={cx - 40} cy={cy + 50} rx={90} ry={34} fill="#D7C1C9" opacity={0.7} />}
      </g>
      {/* the mobile turning above it */}
      <line x1={cx} y1={OVER.y} x2={cx} y2={0.36 * H} stroke="#C9C2AF" strokeWidth={4} />
      {[0, 1, 2, 3].map(i => { const a = spin + i * Math.PI / 2, x = cx + Math.cos(a) * 130, d = Math.sin(a); return <g key={i} opacity={0.6 + 0.4 * (d + 1) / 2}><line x1={cx} y1={0.36 * H} x2={x} y2={0.38 * H} stroke="#C9C2AF" strokeWidth={3} /><line x1={x} y1={0.38 * H} x2={x} y2={0.43 * H} stroke="#C9C2AF" strokeWidth={2} /><circle cx={x} cy={0.45 * H} r={24 + 6 * d} fill={['#F2C94C', '#D7C1C9', '#F29BB0', '#B8E0A0'][i]} /></g>; })}
      <Chars ctx={ctx} floorY={floor + 60} defaultX={0.22} focus={[cx, cy]} />
    </SceneSvg>
  );
};

/* ------------------------------ LIVING ROOM ------------------------------ */
// params: tv on|static|off, tvHer (+tvAt): she is on the screen, closer each time, sofa, lampOn
export const LivingRoom: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const pr = ctx.params, t = ctx.local / ctx.fps;
  const tv = pr.tv ?? 'static', on = tv !== 'off', her = after(ctx, pr.tvHer, pr.tvAt, 4);
  const floor = 0.8 * H, sx = 0.2 * W, sy = 0.3 * H, sw = 0.5 * W, shh = 0.22 * H;
  const glow = on ? 0.75 + 0.25 * Math.sin(t * 23) * Math.sin(t * 7) : 0;
  return (
    <SceneSvg>
      <Backdrop id="lr-wall" top="#392A25" bottom="#48342E" />
      {/* curtains and a picture frame */}
      <rect x={0.78 * W} y={0.08 * H} width={0.2 * W} height={0.5 * H} fill="#2A2026" />
      <rect x={0.06 * W} y={0.1 * H} width={160} height={120} fill="#67473D" stroke="#4A4130" strokeWidth={10} />
      {/* TV on a low cabinet: its flicker lights the whole room */}
      <rect x={sx - 30} y={sy - 30} width={sw + 60} height={shh + 60} rx={20} fill="#241B19" />
      <defs><clipPath id="lr-scr"><rect x={sx} y={sy} width={sw} height={shh} rx={8} /></clipPath></defs>
      <g clipPath="url(#lr-scr)">
        <rect x={sx} y={sy} width={sw} height={shh} fill={on ? '#DCC3BC' : '#312521'} />
        {tv === 'static' && Array.from({ length: 140 }, (_, i) => { const k = (i * 7919 + ctx.local * 131) % 1000; return <rect key={i} x={sx + (k % 100) / 100 * sw} y={sy + Math.floor(k / 10) / 100 * shh} width={18} height={6} fill={k % 3 ? '#E9EEF5' : '#20242C'} opacity={0.7} />; })}
        {her > 0 && <Her cx={sx + sw / 2} cy={sy + shh * 0.62} size={shh * (0.9 + 0.6 * her)} o={her * 0.9} frame={ctx.local} />}
        {on && Array.from({ length: 12 }, (_, i) => <rect key={i} x={sx} y={sy + i * shh / 12 + (ctx.local % 3)} width={sw} height={3} fill="#000" opacity={0.25} />)}
      </g>
      <rect x={sx - 60} y={sy + shh + 30} width={sw + 120} height={0.1 * H} fill="#2A2420" />
      {on && <Glow id="lr-tv" cx={sx + sw / 2} cy={sy + shh / 2} rx={760} ry={900} color="#B8C6E0" o={0.22 * glow} />}
      {pr.lampOn && <><rect x={0.9 * W} y={0.5 * H} width={8} height={0.3 * H} fill="#60433A" /><path d={`M${0.86 * W} ${0.5 * H} L${0.96 * W} ${0.5 * H} L${0.94 * W} ${0.44 * H} L${0.88 * W} ${0.44 * H} Z`} fill="#E8C88A" /><Glow id="lr-lamp" cx={0.91 * W} cy={0.48 * H} rx={300} color="#FFC870" o={0.25} /></>}
      <rect x={OVER.x} y={floor} width={OVER.w} height={H} fill="#2F231F" />
      {/* the sofa, seen from behind */}
      {pr.sofa !== false && <><rect x={0.1 * W} y={floor - 30} width={0.8 * W} height={170} rx={50} fill="#775145" /><rect x={0.06 * W} y={floor - 60} width={120} height={200} rx={40} fill="#68483E" /><rect x={0.82 * W} y={floor - 60} width={120} height={200} rx={40} fill="#68483E" /></>}
      <Chars ctx={ctx} floorY={floor + 150} defaultX={0.5} focus={[sx + sw / 2, sy + shh / 2]} />
      <rect x={OVER.x} y={OVER.y} width={OVER.w} height={OVER.h} fill="#000" opacity={on ? 0.15 * (1 - glow) : 0.4} />
    </SceneSvg>
  );
};
