import React from 'react';
import { W, H, OVER, C, FONT } from '../design/tokens.ts';
import { SceneSvg, Backdrop, Glow, VGrad, RGrad, Chars, hipForFloor, FIGURE_H } from './common.tsx';
import { ramp, type SceneCtx } from './ctx.ts';
import { EASE, lerp, hashNoise } from '../motion/motion.ts';
import { Stickman, FaceMarks, type Face } from '../rig/Stickman.tsx';
import { POSES } from '../rig/rig.ts';
import { Dust } from '../fx/Atmosphere.tsx';

/* ------------------------------ BATHROOM ------------------------------ */
export const Bathroom: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const { local } = ctx;
  const [h, m] = ctx.sc.clock.split(':').map(Number);
  const cx = 0.80 * W, cy = 0.17 * H, r = 0.045 * W * 1.6;
  const tubTop = 0.70 * H, tubBot = 0.82 * H, floor = 0.74 * H;
  const occupied = ctx.params.tubOccupied || (ctx.sc.spec.chars ?? []).some(c => c.pose === 'sitUp');
  return (
    <SceneSvg>
      <Backdrop id="bt-wall" top="#24305C" bottom="#18204A" />
      {Array.from({ length: 16 }, (_, i) => <line key={`v${i}`} x1={OVER.x + i * 90} y1={OVER.y} x2={OVER.x + i * 90} y2={floor} stroke="#FFFFFF" strokeOpacity={0.06} strokeWidth={3} />)}
      {Array.from({ length: 22 }, (_, i) => <line key={`h${i}`} x1={OVER.x} y1={OVER.y + i * 90} x2={OVER.x + OVER.w} y2={OVER.y + i * 90} stroke="#FFFFFF" strokeOpacity={0.06} strokeWidth={3} />)}
      <Glow id="bt-light" cx={0.45 * W} cy={0.05 * H} rx={700} ry={600} color="#BFD0FF" o={0.16} />
      <rect x={OVER.x} y={0.30 * H} width={OVER.w} height={14} fill="#36447E" />
      <rect x={0.12 * W} y={0.30 * H - 50} width={30} height={50} rx={6} fill="#5A6AA8" /><rect x={0.18 * W} y={0.30 * H - 36} width={46} height={36} rx={8} fill="#7E8CC6" />
      {/* clock shows the HUD time */}
      <circle cx={cx} cy={cy} r={r + 10} fill="#141A3A" />
      <circle cx={cx} cy={cy} r={r} fill="#DADFEA" />
      {Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return <line key={i} x1={cx + Math.sin(a) * r * 0.8} y1={cy - Math.cos(a) * r * 0.8} x2={cx + Math.sin(a) * r * 0.92} y2={cy - Math.cos(a) * r * 0.92} stroke="#3A4060" strokeWidth={4} />; })}
      <line x1={cx} y1={cy} x2={cx + Math.sin(((h % 12) + m / 60) / 12 * Math.PI * 2) * r * 0.5} y2={cy - Math.cos(((h % 12) + m / 60) / 12 * Math.PI * 2) * r * 0.5} stroke="#1B2236" strokeWidth={8} strokeLinecap="round" />
      <line x1={cx} y1={cy} x2={cx + Math.sin(((m + local / 900) / 60) * Math.PI * 2) * r * 0.78} y2={cy - Math.cos(((m + local / 900) / 60) * Math.PI * 2) * r * 0.78} stroke="#1B2236" strokeWidth={5} strokeLinecap="round" />
      <rect x={OVER.x} y={floor} width={OVER.w} height={H} fill="#0C1028" />
      {/* tub back, then occupant, then tub front rim */}
      <rect x={0.08 * W} y={tubTop - 10} width={0.84 * W} height={40} rx={20} fill="#7480AC" />
      {occupied && <Chars ctx={ctx} floorY={floor} place={() => ({ cx: 0.46 * W, cy: tubTop - 30, size: FIGURE_H * 1.15 })} />}
      {!occupied && <Chars ctx={ctx} floorY={floor + 260} defaultX={0.3} />}
      <defs><VGrad id="bt-tub" stops={[[0, '#A4AED6'], [1, '#6E79A6']]} /></defs>
      <rect x={0.08 * W} y={tubTop + 10} width={0.84 * W} height={tubBot - tubTop} rx={36} fill="url(#bt-tub)" />
      <rect x={0.08 * W + 20} y={tubTop + 18} width={0.84 * W - 40} height={14} rx={7} fill="#C9D0EA" opacity={0.6} />
      <rect x={0.86 * W} y={tubTop - 80} width={22} height={80} rx={6} fill="#B0B8D8" /><rect x={0.82 * W} y={tubTop - 84} width={70} height={18} rx={9} fill="#B0B8D8" />
      <rect x={0.14 * W} y={tubBot + 4} width={40} height={30} rx={8} fill="#55608C" /><rect x={0.80 * W} y={tubBot + 4} width={40} height={30} rx={8} fill="#55608C" />
    </SceneSvg>
  );
};

/* ------------------------------ MIRROR ------------------------------ */
export const Mirror: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const { local, dur, params: pr } = ctx;
  const text: string = pr.text ?? 'LEAVE';
  const x0 = 0.10 * W, x1 = 0.90 * W, top = 0.22 * H, bot = 0.72 * H;
  const start = ctx.cueFrames('fx', 'handDraw')[0] ?? Math.round(dur * 0.25);
  const end = Math.max(start + 20, (ctx.sc.wordFrames[ctx.sc.wordFrames.length - 1] ?? ctx.sc.from + dur) - ctx.sc.from);
  const t = Math.max(0, Math.min(1, (local - start) / Math.max(1, end - start)));
  const words = text.split(' ');
  // two balanced lines
  let line1 = text, line2 = '';
  if (words.length > 1) { let best = 1, bd = 1e9; for (let i = 1; i < words.length; i++) { const d = Math.abs(words.slice(0, i).join(' ').length - words.slice(i).join(' ').length); if (d < bd) { bd = d; best = i; } } line1 = words.slice(0, best).join(' '); line2 = words.slice(best).join(' '); }
  const n1 = line1.length, nTot = n1 + line2.length;
  const shown = t * nTot;
  const lineW = 0.70 * W, fs = Math.min(150, lineW / Math.max(n1, line2.length || 1) * 1.55);
  const ly1 = (top + bot) / 2 - (line2 ? fs * 0.55 : -fs * 0.3), ly2 = ly1 + fs * 1.1;
  const reveal1 = Math.min(1, shown / Math.max(1, n1)), reveal2 = line2 ? Math.max(0, Math.min(1, (shown - n1) / line2.length)) : 0;
  const tipX = reveal2 > 0 ? (W - lineW) / 2 + reveal2 * lineW : (W - lineW) / 2 + reveal1 * lineW;
  const tipY = reveal2 > 0 ? ly2 - fs * 0.35 : ly1 - fs * 0.35;
  const writing = t > 0 && t < 1;
  const drip = Math.max(0, (local - end) / 40);
  return (
    <SceneSvg>
      <Backdrop id="mr-wall" top="#202A55" bottom="#141A3A" />
      {Array.from({ length: 16 }, (_, i) => <line key={i} x1={OVER.x + i * 90} y1={OVER.y} x2={OVER.x + i * 90} y2={H} stroke="#fff" strokeOpacity={0.05} strokeWidth={3} />)}
      <defs>
        <clipPath id="mr-clip"><rect x={x0} y={top} width={x1 - x0} height={bot - top} rx={14} /></clipPath>
        <RGrad id="mr-fog" stops={[[0, '#E8EEF8', 0.9], [0.7, '#C8D2E6', 0.82], [1, '#9AA6C4', 0.75]]} />
        <clipPath id="mr-r1"><rect x={(W - lineW) / 2 - 20} y={ly1 - fs} width={(lineW + 40) * reveal1} height={fs * 1.4} /></clipPath>
        <clipPath id="mr-r2"><rect x={(W - lineW) / 2 - 20} y={ly2 - fs} width={(lineW + 40) * reveal2} height={fs * 1.4} /></clipPath>
      </defs>
      <rect x={x0 - 22} y={top - 22} width={x1 - x0 + 44} height={bot - top + 44} rx={22} fill="#0F1430" />
      <g clipPath="url(#mr-clip)">
        <rect x={x0} y={top} width={x1 - x0} height={bot - top} fill="#2A3460" />
        {pr.ghost !== false && <Stickman pose={POSES.stand} size={0.36 * H} cx={0.66 * W} cy={top + 0.36 * H} face="blank" color="#0A0D20" shade="#0A0D20" opacity={0.55} />}
        <rect x={x0} y={top} width={x1 - x0} height={bot - top} fill="url(#mr-fog)" opacity={0.92 - 0.1 * EASE.inOutQuad(ctx.p)} />
        {[line1, line2].map((ln, k) => ln && (
          <g key={k} clipPath={`url(#mr-r${k + 1})`}>
            <text x={W / 2} y={k === 0 ? ly1 : ly2} textAnchor="middle" fontFamily={FONT.marker} fontSize={fs} fill={C.coldInk} opacity={0.88} letterSpacing="0.02em">{ln}</text>
          </g>
        ))}
        {/* drips under the letters */}
        {[0.18, 0.37, 0.55, 0.71, 0.86].map((fx, i) => {
          const len = (40 + 60 * ((hashNoise(i * 9) + 1) / 2)) * Math.min(1, drip + (t >= 1 ? 0.15 : 0));
          const x = (W - lineW) / 2 + fx * lineW;
          const y = (line2 ? ly2 : ly1) + fs * 0.12;
          return t > fx ? <line key={i} x1={x} y1={y} x2={x} y2={y + len} stroke={C.coldInk} strokeWidth={6} strokeLinecap="round" opacity={0.7} /> : null;
        })}
      </g>
      <rect x={x0 + 20} y={top + 10} width={60} height={bot - top - 20} fill="#fff" opacity={0.06} transform={`skewX(-12)`} />
      {/* finger */}
      {writing && <line x1={tipX + 40} y1={tipY + 260} x2={tipX + 6} y2={tipY + 14} stroke={C.stick} strokeWidth={34} strokeLinecap="round" />}
      {/* sink ledge */}
      <rect x={0.06 * W} y={bot + 60} width={0.88 * W} height={40} rx={14} fill="#8E98BD" />
      <rect x={OVER.x} y={bot + 100} width={OVER.w} height={H} fill="#0C1028" />
      <Glow id="mr-g" cx={W / 2} cy={top + 80} rx={520} ry={260} color="#DDE6FF" o={0.18} />
    </SceneSvg>
  );
};

/* ------------------------------ HALLWAY ------------------------------ */
const GRADES: Record<string, { top: string; bottom: string; light: string; floor: string; door: string }> = {
  night: { top: '#1E2652', bottom: '#141A3C', light: '#F2C27A', floor: '#0C1028', door: '#2A2244' },
  warm: { top: '#3A2E2A', bottom: '#241C1A', light: '#FFD08A', floor: '#16100E', door: '#4A3424' },
  sepia: { top: '#4A3A2C', bottom: '#2C2219', light: '#FFDDA0', floor: '#1A140F', door: '#5A4330' },
  cold: { top: '#28344F', bottom: '#18203A', light: '#DCE8FF', floor: '#0C1222', door: '#2E3A5A' },
};
export const Hallway: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const g = GRADES[ctx.params.grade ?? 'night'] ?? GRADES.night;
  const { local } = ctx;
  const floorY = 0.70 * H;
  const walking = (ctx.sc.spec.chars ?? []).some(c => c.anim === 'walk' || c.anim === 'run' || c.pose === 'walk' || c.pose === 'run');
  const running = (ctx.sc.spec.chars ?? []).some(c => c.anim === 'run' || c.pose === 'run');
  const scroll = walking ? local * (running ? 9 : 3.2) : local * 0.4;
  const doorsN = 8;
  const span = 430;
  return (
    <SceneSvg>
      <Backdrop id={`hw-${ctx.sc.id}`} top={g.top} bottom={g.bottom} />
      {/* ceiling lights pools */}
      {Array.from({ length: 5 }, (_, i) => {
        const x = ((i * 520 - scroll * 0.6) % 2600 + 2600) % 2600 - 400;
        return <g key={i}><rect x={x - 70} y={0.08 * H} width={140} height={18} rx={8} fill={g.light} /><Glow id={`hw-l${i}`} cx={x} cy={0.10 * H} rx={300} ry={220} color={g.light} o={0.35} /><Glow id={`hw-f${i}`} cx={x} cy={floorY + 40} rx={260} ry={50} color={g.light} o={0.22} /></g>;
      })}
      {/* doors along the wall (parallax 1.0) */}
      {Array.from({ length: doorsN }, (_, i) => {
        const x = ((i * span - scroll) % (doorsN * span) + doorsN * span) % (doorsN * span) - span;
        return (
          <g key={i}>
            <rect x={x} y={0.30 * H} width={230} height={floorY - 0.30 * H} fill={g.door} stroke="#000" strokeOpacity={0.35} strokeWidth={10} />
            <rect x={x + 30} y={0.33 * H} width={170} height={0.14 * H} rx={4} fill="#000" opacity={0.12} />
            <circle cx={x + 196} cy={0.50 * H} r={10} fill="#C8B488" />
            <text x={x + 115} y={0.30 * H - 24} textAnchor="middle" fontFamily={FONT.mono} fontSize={34} fill="#C8CDE0" opacity={0.7}>{`12${'ABCDEFGH'[i]}`}</text>
            <rect x={x + 10} y={floorY - 6} width={210} height={6} fill={g.light} opacity={0.5} />
          </g>
        );
      })}
      <rect x={OVER.x} y={0.25 * H} width={OVER.w} height={10} fill="#000" opacity={0.25} />
      <rect x={OVER.x} y={floorY} width={OVER.w} height={H} fill={g.floor} />
      <defs><VGrad id={`hw-run-${ctx.sc.id}`} stops={[[0, '#3A2E50', 0.6], [1, '#3A2E50', 0]]} /></defs>
      <polygon points={`${OVER.x},${floorY + 120} ${OVER.x + OVER.w},${floorY + 120} ${OVER.x + OVER.w},${floorY + 300} ${OVER.x},${floorY + 300}`} fill={`url(#hw-run-${ctx.sc.id})`} opacity={0.6} />
      <Chars ctx={ctx} floorY={floorY + 40} defaultX={0.35} walkTravel={walking ? 0.12 : 0.14} />
      <Dust count={16} color={g.light} opacity={0.35} area={{ x: 0, y: 200, w: W, h: 1100 }} seed={5} />
    </SceneSvg>
  );
};

/* ------------------------------ ELEVATOR ------------------------------ */
export const Elevator: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const pr = ctx.params, local = ctx.local;
  const lightF = ctx.cueFrames('fx', 'lightOn')[0];
  const extra = pr.extra ?? (pr.lightOn ? '13' : undefined);
  const glow = pr.lightOn ? (lightF !== undefined ? ramp(local, lightF, 4) : 1) : 0;
  const openF = ctx.cueFrames('fx', 'doorOpen')[0];
  const open = pr.open ? 1 : openF !== undefined ? EASE.inOutCubic(ramp(local, openF, 30)) : 0;
  const x0 = 0.14 * W, x1 = 0.70 * W, top = 0.20 * H, bot = 0.80 * H;
  const half = (x1 - x0) / 2;
  const pulse = 0.85 + 0.15 * Math.sin(local / 6);
  return (
    <SceneSvg>
      <Backdrop id="el-wall" top="#262E58" bottom="#151A38" />
      <defs>
        <VGrad id="el-met" x1={0} y1={0} x2={1} y2={0} stops={[[0, '#6C7494'], [0.5, '#A3AAC4'], [1, '#5E6686']]} />
      </defs>
      <rect x={x0 - 40} y={top - 40} width={x1 - x0 + 80} height={bot - top + 40} fill="#3A4370" />
      {open > 0 && <rect x={x0} y={top} width={x1 - x0} height={bot - top} fill="#F7C97A" />}
      {open > 0 && <Glow id="el-in" cx={(x0 + x1) / 2} cy={(top + bot) / 2} rx={500} ry={900} color={C.amber} o={0.4 * open} />}
      {[0, 1].map(k => {
        const x = k === 0 ? x0 - open * half * 0.95 : x0 + half + open * half * 0.95;
        return (
          <g key={k}>
            <rect x={x} y={top} width={half} height={bot - top} fill="url(#el-met)" />
            {Array.from({ length: 30 }, (_, i) => <line key={i} x1={x + 6 + i * (half / 30)} y1={top} x2={x + 6 + i * (half / 30)} y2={bot} stroke="#fff" strokeOpacity={0.05} strokeWidth={2} />)}
          </g>
        );
      })}
      <line x1={x0 + half} y1={top} x2={x0 + half} y2={bot} stroke="#2C3356" strokeWidth={open > 0 ? 0 : 4} />
      {/* floor indicator */}
      <rect x={(x0 + x1) / 2 - 90} y={top - 150} width={180} height={80} rx={10} fill="#0A0D1E" />
      <text x={(x0 + x1) / 2} y={top - 88} textAnchor="middle" fontFamily={FONT.mono} fontWeight={600} fontSize={56} fill="#FF6A4A">{pr.floor ?? '12'}</text>
      {/* call panel */}
      <rect x={0.78 * W} y={0.38 * H} width={150} height={0.26 * H} rx={14} fill="#8C94B0" />
      <rect x={0.78 * W + 8} y={0.38 * H + 8} width={134} height={0.26 * H - 16} rx={10} fill="#6E7696" />
      {['12', '11', '10', '9'].map((n, i) => (
        <g key={n}><circle cx={0.78 * W + 75} cy={0.38 * H + 150 + i * 92} r={32} fill="#C6CBDA" /><text x={0.78 * W + 75} y={0.38 * H + 162 + i * 92} textAnchor="middle" fontFamily={FONT.mono} fontSize={30} fill="#2A3050">{n}</text></g>
      ))}
      {extra && (
        <g>
          {glow > 0 && <Glow id="el-13" cx={0.78 * W + 75} cy={0.38 * H + 62} rx={180} color="#FF5A3C" o={0.75 * glow * pulse} />}
          <circle cx={0.78 * W + 75} cy={0.38 * H + 62} r={34} fill={glow > 0 ? '#FFB08A' : '#C6CBDA'} />
          <text x={0.78 * W + 75} y={0.38 * H + 74} textAnchor="middle" fontFamily={FONT.mono} fontWeight={600} fontSize={30} fill={glow > 0 ? '#7A1A0A' : '#2A3050'}>{extra}</text>
        </g>
      )}
      <rect x={OVER.x} y={bot} width={OVER.w} height={H} fill="#0C1028" />
      <rect x={x0 - 40} y={bot} width={x1 - x0 + 80} height={14} fill="#4A5482" />
      {open > 0 && <polygon points={`${x0},${bot} ${x1},${bot} ${x1 + 220},${H + 140} ${x0 - 220},${H + 140}`} fill="#F2A33C" opacity={0.3 * open} style={{ mixBlendMode: 'screen' }} />}
      <Chars ctx={ctx} floorY={0.86 * H} defaultX={0.42} />
    </SceneSvg>
  );
};

/* ------------------------------ STAIRWELL ------------------------------ */
export const Stairwell: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const pr = ctx.params, local = ctx.local;
  const flickF = ctx.cueFrames('fx', 'lightFlicker')[0] ?? ctx.cueFrames('fx', 'lightOff')[0];
  let light = 1;
  if (pr.flicker && flickF !== undefined) { const d = local - flickF; if (d >= 0 && d < 24) light = [1, 0.25, 1, 0.3, 0.9, 0.2, 1][Math.floor(d / 3.4)] ?? 1; }
  const steps = 12;
  return (
    <SceneSvg>
      <Backdrop id="sw-bg" top="#252C4A" bottom="#11152A" />
      <g opacity={0.45 + 0.55 * light}>
        <rect x={0.40 * W} y={0.06 * H} width={160} height={50} rx={10} fill="#DCE8FF" />
        <Glow id="sw-em" cx={0.40 * W + 80} cy={0.08 * H} rx={560} ry={500} color="#B8CCFF" o={0.4} />
      </g>
      <text x={0.14 * W} y={0.26 * H} fontFamily={FONT.display} fontSize={220} fill="#3A4470" opacity={0.8}>{pr.landing ?? '12'}</text>
      {/* steps: stacked diagonals climbing to the upper right */}
      {Array.from({ length: steps }, (_, i) => {
        const x = -60 + i * 96, y = 0.86 * H - i * 92;
        return <g key={i}><rect x={x} y={y} width={W} height={92} fill={i % 2 ? '#3A4266' : '#343C5E'} /><rect x={x} y={y} width={W} height={10} fill="#5A6490" opacity={0.6 * light + 0.2} /></g>;
      })}
      <line x1={-60} y1={0.80 * H - 140} x2={W + 120} y2={0.80 * H - 140 - (W + 180) * 0.96} stroke="#8C94B4" strokeWidth={14} strokeLinecap="round" />
      {Array.from({ length: 7 }, (_, i) => <line key={i} x1={40 + i * 170} y1={0.80 * H - 140 - (100 + i * 170) * 0.96} x2={40 + i * 170} y2={0.86 * H - (i * 170 / 96) * 92 + 40} stroke="#6C7494" strokeWidth={6} />)}
      {/* door at the bottom-left */}
      <rect x={-40} y={0.62 * H} width={220} height={0.26 * H} fill="#2A2244" stroke="#141A3A" strokeWidth={10} />
      <rect x={20} y={0.65 * H} width={100} height={60} fill="#B8CCFF" opacity={0.15} />
      <rect x={OVER.x} y={0.88 * H} width={OVER.w} height={H} fill="#0C1028" />
      <Chars ctx={ctx} floorY={0.88 * H} defaultX={0.45} />
      <rect x={OVER.x} y={OVER.y} width={OVER.w} height={OVER.h} fill="#000" opacity={(1 - light) * 0.6} />
      <Dust count={14} color="#DCE8FF" opacity={0.3} area={{ x: 200, y: 100, w: 700, h: 900 }} seed={17} />
    </SceneSvg>
  );
};

/* ------------------------------ FACE (extreme close-up) ------------------------------ */
export const FaceScene: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const c = (ctx.sc.spec.chars ?? [])[0];
  const face = (c?.face ?? 'shock') as Face;
  const r = 0.31 * W, cx = 0.5 * W, cy = 0.46 * H;
  const sweat = ((ctx.local % 60) / 60);
  const breathe = Math.sin(ctx.local / 14) * 4;
  return (
    <SceneSvg>
      <Backdrop id="fc-bg" top="#1C2450" bottom="#0B1026" />
      <Glow id="fc-rim" cx={cx + r * 0.9} cy={cy - r * 0.6} rx={r * 1.8} color="#7F9CFF" o={0.25} />
      <path d={`M${cx - r * 1.5} ${H + 140} Q${cx - r * 1.3} ${cy + r * 1.55} ${cx} ${cy + r * 1.45} Q${cx + r * 1.3} ${cy + r * 1.55} ${cx + r * 1.5} ${H + 140} Z`} fill={C.stickShade} />
      <rect x={cx - r * 0.16} y={cy + r * 0.8} width={r * 0.32} height={r * 0.8} fill={C.stick} />
      <g transform={`translate(0 ${breathe})`}>
        <circle cx={cx} cy={cy} r={r} fill={C.stick} />
        <ellipse cx={cx - r * 0.3} cy={cy - r * 0.4} rx={r * 0.5} ry={r * 0.3} fill="#fff" opacity={0.1} />
        <FaceMarks face={face} c={[cx - r * 0.17, cy]} r={r} tilt={0} facing={1} sweat={face === 'shock' ? sweat : 0} blink={(ctx.local % 80) < 3 && face !== 'shock'} />
      </g>
      <Glow id="fc-phone" cx={cx} cy={H} rx={r * 1.6} ry={r} color="#9CC6FF" o={0.18} />
    </SceneSvg>
  );
};

/* ------------------------------ HAND (bandaged) ------------------------------ */
export const Hand: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const rot = -32 + Math.sin(ctx.local / 40) * 4;
  const cx = 0.5 * W, cy = 0.40 * H;
  return (
    <SceneSvg>
      <Backdrop id="hd-bg" top="#151B3C" bottom="#080B1C" />
      <Glow id="hd-g" cx={cx} cy={cy} rx={720} color="#5A6CC0" o={0.28} />
      <g transform={`rotate(${rot} ${cx} ${cy + 200})`}>
        {/* forearm */}
        <line x1={cx} y1={1.35 * H} x2={cx} y2={cy + 120} stroke={C.stickShade} strokeWidth={150} strokeLinecap="round" />
        <line x1={cx - 40} y1={1.35 * H} x2={cx - 40} y2={cy + 160} stroke="#fff" strokeOpacity={0.08} strokeWidth={30} strokeLinecap="round" />
        {/* fist: rounded block with knuckles and a thumb */}
        <rect x={cx - 150} y={cy - 150} width={300} height={260} rx={90} fill={C.stick} />
        {[0, 1, 2, 3].map(k => <circle key={k} cx={cx - 105 + k * 70} cy={cy - 150} r={42} fill={C.stick} />)}
        {[0, 1, 2].map(k => <line key={k} x1={cx - 70 + k * 70} y1={cy - 170} x2={cx - 70 + k * 70} y2={cy - 105} stroke="#A9ADB4" strokeWidth={6} strokeLinecap="round" />)}
        <path d={`M${cx - 150} ${cy - 30} q -70 -10 -60 -90 q 10 -40 60 -30`} fill={C.stickShade} />
        <ellipse cx={cx - 40} cy={cy - 90} rx={90} ry={40} fill="#fff" opacity={0.08} />
        {/* bandage wraps the wrist */}
        <rect x={cx - 92} y={cy + 90} width={184} height={170} rx={18} fill="#ECE6DA" />
        {Array.from({ length: 6 }, (_, i) => <line key={i} x1={cx - 92} y1={cy + 112 + i * 26} x2={cx + 92} y2={cy + 100 + i * 26} stroke="#C8C0B0" strokeWidth={3} />)}
        <circle cx={cx + 8} cy={cy + 172} r={0.05 * W} fill="#D8332B" stroke="#8E1A14" strokeWidth={8} />
        <circle cx={cx - 4} cy={cy + 160} r={14} fill="#F07060" opacity={0.7} />
      </g>
    </SceneSvg>
  );
};

/* ------------------------------ BLACK ------------------------------ */
export const Black: React.FC<{ ctx: SceneCtx }> = () => (
  <SceneSvg bg="#05070F">
    <Glow id="bk-g" cx={W / 2} cy={H / 2} rx={600} color="#1A2148" o={0.25} blend={false} />
  </SceneSvg>
);

export { hipForFloor, lerp };
