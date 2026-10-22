import React from 'react';
import { W, H, OVER, C } from '../design/tokens.ts';
import { SceneSvg, Backdrop, Glow, VGrad, LightCone, Chars } from './common.tsx';
import { ramp, type SceneCtx } from './ctx.ts';
import { EASE, lerp, hashNoise } from '../motion/motion.ts';
import { PlayerArm } from '../rig/Stickman.tsx';
import { Dust } from '../fx/Atmosphere.tsx';

export interface DoorLook { light: 'none' | 'slit' | 'cone'; shadows: number; peephole: number; warm: number; thumb: number; cold: boolean; ajar: number; armReach: number }

/** The front door, front view. Reused by the split scene. */
export const DoorArt: React.FC<{ id: string; look: DoorLook; frame: number; compact?: boolean }> = ({ id, look, frame, compact }) => {
  const x0 = 0.24 * W, x1 = 0.76 * W, yTop = -0.05 * H, yBot = 0.86 * H;
  const dw = x1 - x0;
  const lightC = look.cold ? '#DCE8FF' : C.amber;
  const flicker = 0.92 + 0.08 * Math.sin(frame / 3.1) * hashNoise(Math.floor(frame / 5));
  const gap = look.ajar * dw * 0.55;
  return (
    <g>
      <Backdrop id={`${id}-wall`} top="#1E2550" bottom="#121733" />
      <defs>
        <VGrad id={`${id}-slab`} stops={[[0, '#3E2D20'], [1, '#221810']]} />
        <VGrad id={`${id}-fl`} stops={[[0, '#0D1024'], [1, '#05060F']]} />
      </defs>
      {/* door frame */}
      <rect x={x0 - 40} y={yTop - 40} width={dw + 80} height={yBot - yTop + 40} fill="#141A3A" />
      <rect x={x0 - 22} y={yTop - 22} width={dw + 44} height={yBot - yTop + 22} fill="#0B0E22" />
      {/* light behind an ajar door */}
      {look.ajar > 0 && <rect x={x1 - gap} y={yTop} width={gap} height={yBot - yTop} fill={lightC} opacity={0.9 * flicker} />}
      {/* slab */}
      <g transform={look.ajar > 0 ? `translate(${x0} 0) scale(${1 - look.ajar * 0.55} 1) translate(${-x0} 0)` : undefined}>
        <rect x={x0} y={yTop} width={dw} height={yBot - yTop} fill={`url(#${id}-slab)`} />
        {[[0.1, 0.06, 0.8, 0.36], [0.1, 0.48, 0.8, 0.42]].map(([px, py, pw, ph], k) => (
          <g key={k}>
            <rect x={x0 + dw * px} y={yTop + (yBot - yTop) * py} width={dw * pw} height={(yBot - yTop) * ph} fill="#000" opacity={0.18} rx={6} />
            <rect x={x0 + dw * px + 6} y={yTop + (yBot - yTop) * py + 6} width={dw * pw - 12} height={(yBot - yTop) * ph - 12} fill="none" stroke="#5A4330" strokeWidth={3} rx={4} opacity={0.6} />
          </g>
        ))}
        {/* peephole */}
        <circle cx={0.5 * W} cy={0.13 * H} r={20} fill="#1A120B" stroke="#8C7A5A" strokeWidth={5} />
        <circle cx={0.5 * W} cy={0.13 * H} r={10} fill={look.peephole > 0 ? lightC : '#05060B'} opacity={look.peephole > 0 ? look.peephole : 1} />
        {look.peephole > 0 && <Glow id={`${id}-ph`} cx={0.5 * W} cy={0.13 * H} rx={90} color={lightC} o={0.6 * look.peephole} />}
        {/* handle, deadbolt, chain */}
        <rect x={x1 - 96} y={0.50 * H - 14} width={70} height={22} rx={10} fill="#B8A57E" />
        <circle cx={x1 - 70} cy={0.50 * H - 3} r={20} fill="#9C8A66" />
        <g transform={`rotate(${look.thumb} ${x1 - 70} ${0.43 * H})`}>
          <circle cx={x1 - 70} cy={0.43 * H} r={22} fill="#9C8A66" />
          <rect x={x1 - 76} y={0.43 * H - 18} width={12} height={36} rx={5} fill="#D9C79F" />
        </g>
        <path d={`M${x1 - 20} ${0.38 * H} q -60 40 -120 10`} fill="none" stroke="#A89878" strokeWidth={6} strokeDasharray="10 6" />
      </g>
      {/* floor */}
      <rect x={OVER.x} y={yBot} width={OVER.w} height={H - yBot - OVER.y} fill={`url(#${id}-fl)`} />
      {/* light slit under the door */}
      {look.light !== 'none' && (
        <g opacity={flicker}>
          <rect x={x0 + 8} y={yBot - 6} width={dw - 16} height={7} fill={look.cold ? '#F4F8FF' : C.amberSoft} />
          <Glow id={`${id}-slit`} cx={0.5 * W} cy={yBot} rx={dw * 0.75} ry={40} color={lightC} o={0.75} />
          {look.shadows > 0 && [-0.16, 0.12].map((k, i) => <rect key={i} x={0.5 * W + k * dw - 28} y={yBot - 7} width={56} height={8} fill="#120C06" opacity={look.shadows} />)}
        </g>
      )}
      {look.light === 'cone' && (
        <LightCone id={`${id}-cone`} x0={x0 + 10} x1={x1 - 10} y={yBot} y2={compact ? H + 140 : H + 160} spread={1.9} color={lightC} o={0.7 * flicker * (0.6 + 0.4 * look.warm)} shadows={look.shadows} shadowFeet={[0.5 * W - 0.16 * dw, 0.5 * W + 0.12 * dw]} />
      )}
      {look.armReach > 0 && (
        <PlayerArm from={[W + 120, -80]} to={[lerp(W + 120, x1 - 80, look.armReach), lerp(-80, 0.49 * H, look.armReach)]} width={0.075 * W} />
      )}
    </g>
  );
};

export function doorLookFor(ctx: SceneCtx): DoorLook {
  const pr = ctx.params, local = ctx.local;
  const shadowsAt = pr.shadowsAt ? ctx.anchor(pr.shadowsAt) : 0;
  const knock = ctx.cueFrames('knock');
  const peepF = pr.peephole === 'glow' ? Math.round(ctx.dur * 0.55) : -1;
  const peep = peepF >= 0 ? ramp(local, peepF, 6) * (1 - ramp(local, peepF + 24, 10)) : 0;
  const thumbF = ctx.cueFrames('fx', 'doorOpen')[0];
  const ajar = pr.ajar ?? (thumbF !== undefined ? EASE.inOutCubic(ramp(local, thumbF + 10, 30)) * 0.8 : 0);
  // arm reaches toward the handle twice when params.arm
  let reach = 0;
  if (pr.arm) { const ph = ctx.p; reach = Math.max(0, Math.sin(Math.min(1, ph * 2) * Math.PI)) * (ph < 0.5 ? 1 : 0) + Math.max(0, Math.sin(Math.max(0, ph * 2 - 1) * Math.PI)) * 0.85 * (ph >= 0.5 ? 1 : 0); }
  return {
    light: pr.light ?? 'slit', shadows: pr.shadows ? ramp(local, shadowsAt, 6) : 0, peephole: peep + (knock.length ? 0 : 0),
    warm: pr.warm ?? 1, thumb: pr.thumbTurn ?? (thumbF !== undefined ? 90 * EASE.inOutCubic(ramp(local, thumbF, 12)) : 0),
    cold: !!pr.coldWhite, ajar, armReach: EASE.inOutCubic(reach),
  };
}

export const Door: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => (
  <SceneSvg>
    <DoorArt id={`dr-${ctx.sc.id}`} look={doorLookFor(ctx)} frame={ctx.local} />
    <Dust count={18} color="#F7D9A8" opacity={0.45} area={{ x: 200, y: 1100, w: 700, h: 700 }} seed={7} />
  </SceneSvg>
);

/* ------------------------------ DOOR SIDE (perspective) ------------------------------ */
export const DoorSide: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const pr = ctx.params;
  const ang = (pr.angle ?? 40) * EASE.outCubic(ramp(ctx.local, 0, 24));
  const lightC = pr.coldWhite ? '#E4ECFF' : C.amberSoft;
  const hingeX = 0.18 * W, top = 0.12 * H, bot = 0.70 * H;
  const openW = 0.36 * W * Math.sin((ang * Math.PI) / 180) + 30;
  const slabFar = hingeX + 0.34 * W * Math.cos((ang * Math.PI) / 180);
  return (
    <SceneSvg>
      <Backdrop id="ds-wall" top="#1D2450" bottom="#121735" />
      <defs><VGrad id="ds-wedge" x1={0} y1={0} x2={1} y2={0} stops={[[0, lightC, 0.75], [1, lightC, 0]]} /></defs>
      {/* opening with light */}
      <polygon points={`${hingeX},${top} ${hingeX + 0.34 * W},${top + 30} ${hingeX + 0.34 * W},${bot - 20} ${hingeX},${bot}`} fill="#0A0C1C" />
      <polygon points={`${hingeX},${top} ${hingeX + openW},${top + 20} ${hingeX + openW},${bot - 10} ${hingeX},${bot}`} fill={lightC} opacity={0.92} />
      <Glow id="ds-g" cx={hingeX + openW / 2} cy={(top + bot) / 2} rx={420} ry={700} color={lightC} o={0.35} />
      {/* door slab swung toward the camera */}
      <polygon points={`${hingeX},${top} ${slabFar},${top - 80} ${slabFar},${bot + 70} ${hingeX},${bot}`} fill="#3A2A1E" stroke="#1C140C" strokeWidth={6} />
      <circle cx={slabFar - 40} cy={(top + bot) / 2 + 10} r={14} fill="#B8A57E" />
      {/* floor + light wedge */}
      <rect x={OVER.x} y={bot} width={OVER.w} height={H} fill="#0A0D1E" />
      <polygon points={`${hingeX},${bot} ${hingeX + openW},${bot - 10} ${W + 200},${H + 100} ${hingeX + 80},${H + 140}`} fill="url(#ds-wedge)" style={{ mixBlendMode: 'screen' }} />
      <Chars ctx={ctx} floorY={0.80 * H} defaultX={0.72} />
    </SceneSvg>
  );
};

/* ------------------------------ SWITCH ------------------------------ */
export const Switch: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const pr = ctx.params, p = ctx.p;
  const reach = pr.arm === false ? 0 : EASE.inOutCubic(Math.max(0, Math.min(1, (p - 0.15) / 0.3))) * (1 - EASE.inOutCubic(Math.max(0, Math.min(1, (p - 0.7) / 0.25))));
  const px = 0.5 * W, py = 0.56 * H;
  const on = !!pr.on;
  return (
    <SceneSvg>
      <Backdrop id="sw-wall" top="#222A55" bottom="#141936" />
      <Glow id="sw-g" cx={px} cy={py} rx={520} color="#3A4A8C" o={0.35} />
      {/* wall texture */}
      {Array.from({ length: 18 }, (_, i) => <line key={i} x1={OVER.x} y1={OVER.y + i * 130} x2={OVER.x + OVER.w} y2={OVER.y + i * 130 + 40} stroke="#2A3366" strokeWidth={2} opacity={0.25} />)}
      <rect x={px - 0.08 * W - 6} y={py - 0.05 * H + 10} width={0.16 * W + 12} height={0.10 * H + 12} rx={20} fill="#000" opacity={0.35} />
      <rect x={px - 0.08 * W} y={py - 0.05 * H} width={0.16 * W} height={0.10 * H} rx={18} fill="#7E86A0" />
      <rect x={px - 0.08 * W + 6} y={py - 0.05 * H + 6} width={0.16 * W - 12} height={0.10 * H - 12} rx={14} fill="none" stroke="#A3AAC0" strokeWidth={3} />
      <rect x={px - 26} y={py - 60} width={52} height={120} rx={12} fill="#5E6680" />
      <rect x={px - 20} y={on ? py - 54 : py - 4} width={40} height={58} rx={10} fill="#C6CBDA" />
      <circle cx={px} cy={py - 0.05 * H + 22} r={5} fill="#5E6680" /><circle cx={px} cy={py + 0.05 * H - 22} r={5} fill="#5E6680" />
      <PlayerArm from={[W + 160, py + 260]} to={[lerp(W + 160, px + 60, reach), lerp(py + 260, py + 10, reach)]} width={0.075 * W} />
    </SceneSvg>
  );
};

/* ------------------------------ CLOSET ------------------------------ */
export const Closet: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const pr = ctx.params, local = ctx.local;
  const openAmt = pr.open ? EASE.inOutCubic(ramp(local, 6, 24)) : 0;
  const x0 = 0.16 * W, x1 = 0.84 * W, top = 0.10 * H, bot = 0.80 * H;
  const half = (x1 - x0) / 2;
  const glow = pr.knobGlow ? 0.6 + 0.4 * Math.sin(local / 5) : 0;
  if (pr.inside) {
    return (
      <SceneSvg>
        <Backdrop id="cl-in" top="#0B0E20" bottom="#05060F" />
        {Array.from({ length: 7 }, (_, i) => (
          <g key={i}><line x1={100 + i * 140} y1={0.12 * H} x2={100 + i * 140} y2={0.16 * H} stroke="#2A3260" strokeWidth={4} />
            <path d={`M${60 + i * 140} ${0.16 * H} l 40 -20 l 40 20 l 10 ${300 + (i % 3) * 60} l -100 0 z`} fill="#141A38" /></g>
        ))}
        <rect x={OVER.x} y={0.12 * H - 6} width={OVER.w} height={10} fill="#2A3260" />
        <Glow id="cl-eye" cx={0.48 * W} cy={0.47 * H} rx={300} color="#E0463C" o={0.18} />
        <Chars ctx={ctx} floorY={0.78 * H} defaultX={0.5} sizeMul={1.6} />
        <Glow id="cl-door" cx={-80} cy={0.5 * H} rx={260} ry={1100} color="#5B7BD6" o={0.25} />
      </SceneSvg>
    );
  }
  return (
    <SceneSvg>
      <Backdrop id="cl-wall" top="#1B2246" bottom="#11152F" />
      <rect x={x0 - 30} y={top - 30} width={x1 - x0 + 60} height={bot - top + 30} fill="#141A3A" />
      <rect x={x0 + half * (1 - openAmt) * 0} y={top} width={x1 - x0} height={bot - top} fill="#05060E" />
      {openAmt > 0 && Array.from({ length: 5 }, (_, i) => <path key={i} d={`M${x0 + 60 + i * 130} ${top + 60} l 40 -20 l 40 20 l 8 ${360 + (i % 2) * 80} l -96 0 z`} fill="#10142C" />)}
      {[0, 1].map(k => {
        const w = half * (1 - openAmt * 0.82);
        const x = k === 0 ? x0 : x1 - w;
        return (
          <g key={k}>
            <rect x={x} y={top} width={w} height={bot - top} fill="#232C58" stroke="#141A3A" strokeWidth={6} />
            <rect x={x + 24} y={top + 30} width={w - 48} height={(bot - top) * 0.42} rx={6} fill="none" stroke="#303B72" strokeWidth={4} />
            <rect x={x + 24} y={top + 60 + (bot - top) * 0.42} width={w - 48} height={(bot - top) * 0.42} rx={6} fill="none" stroke="#303B72" strokeWidth={4} />
            <circle cx={k === 0 ? x + w - 34 : x + 34} cy={(top + bot) / 2} r={12} fill={glow ? '#9CC6FF' : '#8EA2E6'} />
            {glow > 0 && <Glow id={`cl-k${k}`} cx={k === 0 ? x + w - 34 : x + 34} cy={(top + bot) / 2} rx={120} color="#5BB6FF" o={0.7 * glow} />}
          </g>
        );
      })}
      <rect x={OVER.x} y={bot} width={OVER.w} height={H} fill="#0A0D1E" />
      <Chars ctx={ctx} floorY={0.86 * H} defaultX={0.5} />
    </SceneSvg>
  );
};
