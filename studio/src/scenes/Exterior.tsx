import React from 'react';
import { W, H, OVER, C } from '../design/tokens.ts';
import { SceneSvg, Backdrop, Glow, Moon, Stars, Skyline, VGrad, RGrad, Chars, LightCone } from './common.tsx';
import { ramp, type SceneCtx } from './ctx.ts';
import { hashNoise, EASE, lerp, hashStr } from '../motion/motion.ts';
import { TallFigure, Stickman } from '../rig/Stickman.tsx';
import { POSES } from '../rig/rig.ts';
import { Dust } from '../fx/Atmosphere.tsx';
import { Creature, CREATURE_H } from './Creature.tsx';

/* ------------------------------ BEDROOM ------------------------------ */
export const Bedroom: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const { params: pr, local } = ctx;
  const lampOnF = ctx.cueFrames('fx', 'lightOn')[0];
  const lampOn = pr.lampOn ? 1 : lampOnF !== undefined ? ramp(local, lampOnF, 4) : 0;
  const dim = pr.dim ?? 0;
  const floorY = 0.60 * H;
  const win = { x: 0.52 * W, y: 0.07 * H, w: 0.41 * W, h: 0.29 * H };
  const bed = { x: 40, y: 1000, w: 560 };
  const chars = ctx.sc.spec.chars ?? [];
  return (
    <SceneSvg>
      <Backdrop id="bd-wall" top="#4E416C" bottom="#3E3359" />
      {/* window: night sky + moon + skyline */}
      <defs>
        <clipPath id="bd-win"><rect x={win.x} y={win.y} width={win.w} height={win.h} /></clipPath>
        <VGrad id="bd-sky" stops={[[0, '#0B1230'], [1, '#22306A']]} />
        <VGrad id="bd-beam" stops={[[0, '#C6BDDB', 0.22], [1, '#C6BDDB', 0]]} />
        <VGrad id="bd-floor" stops={[[0, '#3D3159'], [1, '#251E37']]} />
      </defs>
      <g clipPath="url(#bd-win)">
        <rect x={win.x} y={win.y} width={win.w} height={win.h} fill="url(#bd-sky)" />
        <Stars x={win.x} y={win.y} w={win.w} h={win.h * 0.6} n={26} frame={local} seed={4} />
        {pr.moon !== false && <Moon cx={win.x + win.w * 0.7} cy={win.y + win.h * 0.3} r={0.04 * W} id="bd-moon" />}
        <Skyline x={win.x - 10} baseY={win.y + win.h + 8} w={win.w + 20} seed={9} />
      </g>
      {/* window frame + cross bars */}
      <rect x={win.x - 14} y={win.y - 14} width={win.w + 28} height={win.h + 28} fill="none" stroke="#34294D" strokeWidth={28} rx={4} />
      <line x1={win.x + win.w / 2} y1={win.y} x2={win.x + win.w / 2} y2={win.y + win.h} stroke="#34294D" strokeWidth={14} />
      <line x1={win.x} y1={win.y + win.h / 2} x2={win.x + win.w} y2={win.y + win.h / 2} stroke="#34294D" strokeWidth={14} />
      <rect x={win.x - 34} y={win.y + win.h + 14} width={win.w + 68} height={18} fill="#34294D" />
      {/* moonlight beam onto the floor */}
      <polygon points={`${win.x},${win.y + win.h} ${win.x + win.w},${win.y + win.h} ${win.x + win.w * 0.6},${floorY + 260} ${win.x - win.w * 0.75},${floorY + 260}`} fill="url(#bd-beam)" style={{ mixBlendMode: 'screen' }} />
      {/* framed picture */}
      <rect x={0.14 * W} y={0.20 * H} width={0.26 * W} height={0.10 * H} fill="#665391" stroke="#34294D" strokeWidth={10} />
      <polyline points={`${0.15 * W},${0.29 * H} ${0.21 * W},${0.235 * H} ${0.26 * W},${0.27 * H} ${0.31 * W},${0.225 * H} ${0.39 * W},${0.29 * H}`} fill="none" stroke="#B4A8D0" strokeWidth={6} strokeLinejoin="round" />
      {/* wardrobe */}
      {pr.wardrobe && (
        <g>
          <rect x={-60} y={0.16 * H} width={250} height={floorY - 0.16 * H} fill="#5C4C82" stroke="#3E325B" strokeWidth={6} />
          <line x1={65} y1={0.17 * H} x2={65} y2={floorY - 8} stroke="#3E325B" strokeWidth={5} />
          <circle cx={50} cy={0.39 * H} r={7} fill="#C6BDDB" /><circle cx={80} cy={0.39 * H} r={7} fill="#C6BDDB" />
        </g>
      )}
      {/* floor */}
      <rect x={OVER.x} y={floorY} width={OVER.w} height={H - floorY - OVER.y} fill="url(#bd-floor)" />
      {Array.from({ length: 7 }, (_, i) => <line key={i} x1={OVER.x} y1={floorY + 40 + i * i * 22} x2={OVER.x + OVER.w} y2={floorY + 40 + i * i * 22} stroke="#544477" strokeWidth={2} opacity={0.5} />)}
      <line x1={OVER.x} y1={floorY} x2={OVER.x + OVER.w} y2={floorY} stroke="#6A5699" strokeWidth={4} />
      <ellipse cx={0.5 * W} cy={floorY + 140} rx={0.42 * W} ry={60} fill="#524277" opacity={0.7} />
      {/* bed */}
      <rect x={bed.x - 30} y={870} width={60} height={floorY - 870} rx={10} fill="#534279" />
      <rect x={bed.x} y={bed.y} width={bed.w} height={floorY - bed.y - 10} rx={18} fill="#7863AA" />
      <rect x={bed.x} y={bed.y - 12} width={bed.w} height={40} rx={18} fill="#9584BD" />
      <rect x={bed.x + 20} y={bed.y - 60} width={150} height={66} rx={30} fill="#C6BDDB" />
      <rect x={bed.x + bed.w - 30} y={bed.y + 20} width={30} height={floorY - bed.y - 30} fill="#604E89" />
      {/* nightstand + lamp */}
      <rect x={650} y={1010} width={150} height={floorY - 1010} rx={6} fill="#544477" />
      <rect x={660} y={1060} width={130} height={6} fill="#3E325B" />
      <rect x={719} y={940} width={12} height={70} fill="#352B4C" />
      <polygon points="680,940 770,940 752,880 698,880" fill={lampOn ? '#F7C97A' : '#735EA7'} />
      {lampOn > 0 && <Glow id="bd-lamp" cx={725} cy={920} rx={420} color={C.amber} o={0.55 * lampOn} />}
      {lampOn > 0 && <Glow id="bd-lampf" cx={725} cy={floorY + 40} rx={360} ry={90} color={C.amber} o={0.3 * lampOn} />}
      {/* characters: lying/sitting go on the bed */}
      <Chars ctx={ctx} floorY={floorY} place={(c) => {
        const onBed = c.pose === 'lieAsleep' || c.pose === 'sitUp' || c.poseTo === 'sitUp';
        if (!onBed) return null;
        const size = 0.21 * H * (c.scale ?? 1);
        return { cx: bed.x + 280, cy: bed.y - 4 - (c.pose === 'lieAsleep' && !c.poseTo ? 0.025 * size : 0.025 * size), size };
      }} />
      {chars.length > 0 && chars.some(c => c.pose === 'lieAsleep') && (
        /* blanket over the sleeper */
        <rect x={bed.x + 230} y={bed.y - 30} width={bed.w - 250} height={70} rx={30} fill="#3E4C9A" opacity={1 - ramp(local, ctx.anchor(chars[0].poseAt, 9999), 10) * 0.6} />
      )}
      <Dust count={22} color="#C9D6FF" opacity={0.35} area={{ x: 200, y: 400, w: 700, h: 900 }} seed={hashStr(ctx.sc.id)} />
      {dim > 0 && <rect x={OVER.x} y={OVER.y} width={OVER.w} height={OVER.h} fill="#000" opacity={dim * 0.7} />}
    </SceneSvg>
  );
};

/* ------------------------------ WINDOW ------------------------------ */
export const WindowScene: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const { local } = ctx;
  const x = 90, y = 260, w = 900, h = 1180;
  return (
    <SceneSvg>
      <Backdrop id="wn-wall" top="#5A4D41" bottom="#41372F" />
      <defs>
        <clipPath id="wn-clip"><rect x={x} y={y} width={w} height={h} /></clipPath>
        <VGrad id="wn-sky" stops={[[0, '#070C24'], [0.7, '#1D2A62'], [1, '#2A3A7A']]} />
        <VGrad id="wn-cur" x1={0} y1={0} x2={1} y2={0} stops={[[0, '#4E4339'], [0.5, '#705F51'], [1, '#4E4339']]} />
      </defs>
      <g clipPath="url(#wn-clip)">
        <rect x={x} y={y} width={w} height={h} fill="url(#wn-sky)" />
        <Stars x={x} y={y} w={w} h={h * 0.7} n={60} frame={local} seed={11} />
        <Moon cx={x + w * 0.74} cy={y + h * 0.22} r={86} id="wn-moon" />
        <Skyline x={x - 20} baseY={y + h + 10} w={w + 40} seed={21} lit={0.16} />
      </g>
      {/* the tall creature at the glass (params.creature, creatureAt, form); with params.shut only its shadow shows on the curtain */}
      {ctx.params.creature && !ctx.params.shut && (
        <g clipPath="url(#wn-clip)" opacity={ctx.params.creatureAt ? EASE.outCubic(ramp(local, ctx.anchor(ctx.params.creatureAt), 24)) : 1}>
          <Creature cx={x + w * 0.5} footY={y + h * 0.42 + CREATURE_H * 2.4 * 0.875 - (ctx.params.creatureAt ? (1 - EASE.inOutCubic(ramp(local, ctx.anchor(ctx.params.creatureAt), 40))) * 300 : 0)} size={CREATURE_H * 2.4} frame={local} fps={ctx.fps} form={ctx.params.form ?? 'smooth'} tilt={12} />
        </g>
      )}
      <rect x={x - 24} y={y - 24} width={w + 48} height={h + 48} fill="none" stroke="#372F28" strokeWidth={48} />
      <line x1={x + w / 2} y1={y} x2={x + w / 2} y2={y + h} stroke="#372F28" strokeWidth={26} />
      <line x1={x} y1={y + h / 2} x2={x + w} y2={y + h / 2} stroke="#372F28" strokeWidth={26} />
      {/* curtains */}
      <path d={`M${OVER.x} ${y - 120} L${x + 70} ${y - 120} Q${x + 30} ${y + h / 2} ${x + 110} ${y + h + 160} L${OVER.x} ${y + h + 160}Z`} fill="url(#wn-cur)" />
      <path d={`M${OVER.x + OVER.w} ${y - 120} L${x + w - 70} ${y - 120} Q${x + w - 30} ${y + h / 2} ${x + w - 110} ${y + h + 160} L${OVER.x + OVER.w} ${y + h + 160}Z`} fill="url(#wn-cur)" />
      {ctx.params.shut && (
        <g>
          <rect x={x - 30} y={y - 120} width={w + 60} height={h + 280} fill="url(#wn-cur)" />
          {Array.from({ length: 9 }, (_, i) => <line key={i} x1={x + i * (w / 8)} y1={y - 120} x2={x + i * (w / 8) + Math.sin(local / 40 + i) * 6} y2={y + h + 160} stroke="#3F362E" strokeWidth={10} opacity={0.6} />)}
          {ctx.params.creature && (
            <g opacity={0.6 * (ctx.params.creatureAt ? ramp(local, ctx.anchor(ctx.params.creatureAt), 30) : 1)}>
              <ellipse cx={x + w * 0.52} cy={y + h * 0.3} rx={110} ry={190} fill="#1D1915" />
              <path d={`M${x + w * 0.2} ${y + h * 1.1} Q${x + w * 0.52} ${y + h * 0.45} ${x + w * 0.84} ${y + h * 1.1} Z`} fill="#1D1915" />
              {[0, 1, 2, 3].map(j => <line key={j} x1={x + w * (0.24 + j * 0.05)} y1={y + h * 0.62} x2={x + w * (0.22 + j * 0.055)} y2={y + h * 0.36} stroke="#1D1915" strokeWidth={18} strokeLinecap="round" />)}
            </g>
          )}
        </g>
      )}
      <rect x={OVER.x} y={y + h + 24} width={OVER.w} height={40} fill="#372F28" />
      <rect x={OVER.x} y={y + h + 64} width={OVER.w} height={H} fill="#3A312A" />
      <Glow id="wn-sill" cx={x + w * 0.7} cy={y + h + 40} rx={420} ry={60} color="#AFC0FF" o={0.18} />
    </SceneSvg>
  );
};

/* ------------------------------ BUILDING ------------------------------ */
export const Building: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const { params: pr, local, dur } = ctx;
  const rows = pr.rows ?? 7, cols = 5;
  const ww = 0.095 * W * 1.35, wh = 0.045 * H * 1.25, gx = 0.045 * W * 0.9, gy = 0.03 * H;
  const gridW = cols * ww + (cols - 1) * gx;
  const gx0 = (W - gridW) / 2, gy0 = 0.30 * H;
  const lightOnF = ctx.cueFrames('fx', 'lightOn')[0];
  const lightOffF = ctx.cueFrames('fx', 'lightOff')[0];
  const cascadeF = ctx.cueFrames('fx', 'lightCascade')[0] ?? (pr.cascade ? Math.round(dur * 0.15) : undefined);
  // pan from the sky down into the grid
  const pan = lerp(140, -60, EASE.inOutQuad(Math.min(1, local / Math.max(1, dur))));
  const litSet = new Set<string>();
  if (pr.lit === 'all') for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) litSet.add(`${c},${r}`);
  if (Array.isArray(pr.lit)) for (const l of pr.lit) litSet.add(`${l.col},${l.row}`);
  const main = pr.litWindow ?? (lightOnF !== undefined ? { col: 2, row: 3 } : null);
  // cascade order: bottom rows first, seeded shuffle within a row
  const order: string[] = [];
  for (let r = rows - 1; r >= 0; r--) { const rowCells = Array.from({ length: cols }, (_, c) => c).sort((a, b) => hashNoise(a * 7 + r * 13) - hashNoise(b * 7 + r * 13)); for (const c of rowCells) order.push(`${c},${r}`); }
  return (
    <SceneSvg>
      <Backdrop id="bl-sky" top="#060A1E" bottom="#1B2554" />
      <Stars x={OVER.x} y={OVER.y} w={OVER.w} h={600} n={70} frame={local} seed={31} />
      <Moon cx={860} cy={150 + pan * 0.3} r={54} id="bl-moon" />
      <g transform={`translate(0 ${pan})`}>
        <defs><VGrad id="bl-fac" stops={[[0, '#434E68'], [1, '#30394C']]} /></defs>
        <rect x={gx0 - 120} y={gy0 - 160} width={gridW + 240} height={H + 400} fill="url(#bl-fac)" />
        <rect x={gx0 - 140} y={gy0 - 180} width={gridW + 280} height={30} fill="#526080" />
        <rect x={gx0 - 120} y={gy0 - 160} width={8} height={H + 400} fill="#526080" opacity={0.6} />
        {Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => {
          const x = gx0 + c * (ww + gx), y = gy0 + r * (wh + gy);
          const key = `${c},${r}`;
          let lit = litSet.has(key) ? 1 : 0;
          const isMain = main && main.col === c && main.row === r;
          if (isMain) lit = Math.max(lit, lightOnF !== undefined ? ramp(local, lightOnF, 4) : 1);
          if (isMain && lightOffF !== undefined) lit *= 1 - ramp(local, lightOffF, 10);
          if (cascadeF !== undefined) {
            const k = order.indexOf(key); const f0 = cascadeF + k * 2;
            const v = ramp(local, f0, 3); const flick = local - f0 < 3 && local >= f0 ? (hashNoise(local + k) > 0 ? 1 : 0.4) : 1;
            lit = Math.max(lit, v * flick);
          }
          return (
            <g key={key}>
              <rect x={x - 6} y={y - 6} width={ww + 12} height={wh + 12} fill="#293040" />
              <rect x={x} y={y} width={ww} height={wh} fill={lit > 0 ? '#F7C97A' : '#2D3547'} opacity={lit > 0 ? 0.25 + 0.75 * lit : 1} />
              {lit === 0 && <polygon points={`${x},${y} ${x + ww * 0.45},${y} ${x},${y + wh * 0.8}`} fill="#7685A7" opacity={0.18} />}
              {lit > 0 && <rect x={x} y={y + wh - 10} width={ww} height={10} fill="#F2A33C" opacity={lit} />}
              {isMain && lit > 0 && (
                <g opacity={lit}>
                  <rect x={x + ww * 0.18} y={y + wh * 0.45} width={4} height={wh * 0.5} fill="#7A4E1A" />
                  <polygon points={`${x + ww * 0.08},${y + wh * 0.45} ${x + ww * 0.34},${y + wh * 0.45} ${x + ww * 0.28},${y + wh * 0.26} ${x + ww * 0.14},${y + wh * 0.26}`} fill="#8A5A1E" />
                  <Stickman pose={POSES.stand} size={wh * 0.85} cx={x + ww * 0.68} cy={y + wh * 0.62} face="blank" color="#5A3A14" shade="#5A3A14" />
                </g>
              )}
              {lit > 0 && <Glow id={`bl-g${c}-${r}`} cx={x + ww / 2} cy={y + wh / 2} rx={ww * 1.2} ry={wh * 1.4} color={C.amber} o={0.35 * lit} />}
            </g>
          );
        }))}
      </g>
    </SceneSvg>
  );
};

/* ------------------------------ STREET ------------------------------ */
export const Street: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const { params: pr, local, dur } = ctx;
  const kerbY = 0.75 * H;
  const enter = EASE.outCubic(ramp(local, 0, 20));
  const turn = (pr.headTurn ?? 40) * EASE.inOutCubic(ramp(local, dur * 0.35, 60));
  const tallSize = 0.55 * H;
  return (
    <SceneSvg>
      <Backdrop id="st-sky" top="#070B1F" bottom="#18204A" />
      <Stars x={OVER.x} y={OVER.y} w={OVER.w} h={500} n={40} frame={local} seed={41} />
      {/* building base across the street */}
      <rect x={OVER.x} y={0.18 * H} width={OVER.w} height={kerbY - 0.18 * H} fill="#393E4B" />
      {Array.from({ length: 4 }, (_, r) => Array.from({ length: 6 }, (_, c) => (
        <rect key={`${r}-${c}`} x={-20 + c * 200} y={0.22 * H + r * 210} width={120} height={120} fill={(r === 1 && c === 3) ? '#3A2A1E' : '#2E333D'} stroke="#272B34" strokeWidth={10} />
      )))}
      {/* streetlamp */}
      <rect x={884} y={0.30 * H} width={14} height={kerbY - 0.30 * H} fill="#252831" />
      <path d={`M891 ${0.30 * H} q 0 -60 -70 -60 l -40 0`} fill="none" stroke="#252831" strokeWidth={14} />
      <rect x={756} y={0.30 * H - 70} width={60} height={22} rx={8} fill="#F7C97A" />
      <LightCone id="st-cone" x0={760} x1={812} y={0.30 * H - 50} y2={kerbY + 200} spread={9} color="#F2B35A" o={0.32} />
      <Glow id="st-lamp" cx={786} cy={0.30 * H - 55} rx={200} color={C.amber} o={0.6} />
      {/* sidewalk + street */}
      <rect x={OVER.x} y={kerbY - 30} width={OVER.w} height={30} fill="#4F5769" />
      <rect x={OVER.x} y={kerbY} width={OVER.w} height={H} fill="#22262E" />
      <line x1={OVER.x} y1={kerbY} x2={OVER.x + OVER.w} y2={kerbY} stroke="#707B93" strokeWidth={5} />
      {Array.from({ length: 7 }, (_, i) => <rect key={i} x={-60 + i * 200} y={kerbY + 260} width={110} height={12} fill="#5A6377" opacity={0.6} />)}
      <Glow id="st-pool" cx={786} cy={kerbY + 40} rx={360} ry={70} color={C.amber} o={0.3} />
      {/* car silhouette */}
      <g transform={`translate(-40 ${kerbY + 10})`}>
        <path d="M0 120 L40 60 Q70 10 150 10 L300 10 Q360 14 400 60 L470 70 Q500 80 500 120 Z" fill="#2F343F" />
        <path d="M80 60 Q100 26 150 24 L230 24 L230 60Z M245 24 L300 24 Q340 28 370 60 L245 60Z" fill="#50586A" opacity={0.8} />
        <circle cx={110} cy={124} r={36} fill="#171A1F" /><circle cx={400} cy={124} r={36} fill="#171A1F" />
      </g>
      {/* the tall figure */}
      {pr.tall !== false && (
        <g transform={`translate(0 ${(1 - enter) * 260})`}>
          <ellipse cx={680} cy={kerbY + tallSize * 0.02 + 6 - 30} rx={60} ry={10} fill="#000" opacity={0.5} />
          <TallFigure cx={680} cy={kerbY - 30 - tallSize * 0.48} size={tallSize} headTurn={-turn} />
        </g>
      )}
    </SceneSvg>
  );
};
