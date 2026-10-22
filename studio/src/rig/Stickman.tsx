import React from 'react';
import { skeleton, LIMB_W, TORSO_W, type Pose, type V2 } from './rig.ts';
import { C } from '../design/tokens.ts';

export type Face = 'neutral' | 'calm' | 'worried' | 'shock' | 'asleep' | 'scream' | 'smile' | 'doppel' | 'blank';

export interface StickmanProps {
  pose: Pose; size: number; cx: number; cy: number; facing?: 1 | -1; face?: Face; tint?: 'grey' | 'red';
  prop?: 'phone' | 'bandage' | 'none'; color?: string; shade?: string; opacity?: number;
  /** 0..1 sweat drop slide progress (shock face) */
  sweat?: number; phoneGlow?: number; blink?: boolean; rim?: string;
  /** protagonist look from the style kit (keeps the stick-figure identity) */
  variant?: CharacterVariant;
  /** side the face looks to (eye line); defaults to the body facing */
  lookSide?: 1 | -1;
}

export type CharacterVariant = 'hoodie' | 'hair' | 'tall';
export const VARIANT_HEIGHT: Record<CharacterVariant, number> = { hoodie: 1, hair: 1, tall: 1.12 };
const HOOD = '#4B5269', HOOD_SHADE = '#363C50', HAIR = '#2B2431';

const Seg: React.FC<{ a: V2; b: V2; w: number; c: string }> = ({ a, b, w, c }) => (
  <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={c} strokeWidth={w} strokeLinecap="round" />
);

export const FaceMarks: React.FC<{ face: Face; c: V2; r: number; tilt: number; facing: 1 | -1; sweat?: number; blink?: boolean }> = ({ face, c, r, tilt, facing, sweat = 0, blink }) => {
  const ink = '#12141C', white = '#F7F8FB', red = '#D8332B', drop = '#8EC9FF';
  const f = (dx: number, dy: number): V2 => [c[0] + facing * dx * r, c[1] + dy * r];
  const eyeX = (side: -1 | 1) => 0.12 + side * 0.34;
  const g: React.ReactNode[] = [];
  const dotEye = (side: -1 | 1, k: string) => {
    const p = f(eyeX(side), -0.08);
    return blink
      ? <line key={k} x1={p[0] - r * 0.1} y1={p[1]} x2={p[0] + r * 0.1} y2={p[1]} stroke={ink} strokeWidth={r * 0.07} strokeLinecap="round" />
      : <ellipse key={k} cx={p[0]} cy={p[1]} rx={r * 0.085} ry={r * 0.11} fill={ink} />;
  };
  const bigEye = (side: -1 | 1, pupil: string, k: string) => {
    const p = f(eyeX(side), -0.08);
    return (
      <g key={k}>
        <circle cx={p[0]} cy={p[1]} r={r * 0.24} fill={white} stroke={ink} strokeWidth={r * 0.05} />
        <circle cx={p[0] + facing * r * 0.05} cy={p[1] + r * 0.02} r={r * 0.1} fill={pupil} />
        <circle cx={p[0] + facing * r * 0.08} cy={p[1] - r * 0.03} r={r * 0.03} fill={white} />
      </g>
    );
  };
  const brow = (side: -1 | 1, inner: number, outer: number, k: string) => {
    const x = eyeX(side);
    const p1 = f(x + side * 0.15, outer), p2 = f(x - side * 0.13, inner);
    return <line key={k} x1={p1[0]} y1={p1[1]} x2={p2[0]} y2={p2[1]} stroke={ink} strokeWidth={r * 0.065} strokeLinecap="round" />;
  };
  const mouthLine = (y: number, w0: number, w1: number, k: string) => { const a = f(w0, y), b = f(w1, y); return <line key={k} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={ink} strokeWidth={r * 0.07} strokeLinecap="round" />; };
  switch (face) {
    case 'blank': break;
    case 'neutral': case 'calm':
      g.push(dotEye(-1, 'e1'), dotEye(1, 'e2'), mouthLine(0.42, 0.04, 0.3, 'm')); break;
    case 'worried': {
      g.push(dotEye(-1, 'e1'), dotEye(1, 'e2'), brow(-1, -0.38, -0.3, 'b1'), brow(1, -0.38, -0.3, 'b2'));
      const a = f(0.04, 0.48), b = f(0.3, 0.48), m = f(0.17, 0.4);
      g.push(<path key="m" d={`M${a[0]} ${a[1]} Q${m[0]} ${m[1]} ${b[0]} ${b[1]}`} fill="none" stroke={ink} strokeWidth={r * 0.07} strokeLinecap="round" />);
      break;
    }
    case 'smile': {
      g.push(dotEye(-1, 'e1'), dotEye(1, 'e2'));
      const a = f(0.0, 0.36), b = f(0.34, 0.36), m = f(0.17, 0.56);
      g.push(<path key="m" d={`M${a[0]} ${a[1]} Q${m[0]} ${m[1]} ${b[0]} ${b[1]}`} fill="none" stroke={ink} strokeWidth={r * 0.07} strokeLinecap="round" />);
      break;
    }
    case 'shock': {
      g.push(bigEye(-1, ink, 'e1'), bigEye(1, ink, 'e2'), brow(-1, -0.5, -0.46, 'b1'), brow(1, -0.5, -0.46, 'b2'));
      const m = f(0.17, 0.52); g.push(<ellipse key="m" cx={m[0]} cy={m[1]} rx={r * 0.1} ry={r * 0.15} fill={ink} />);
      const s = f(0.98, -0.42 + sweat * 0.5);
      g.push(<path key="s" d={`M${s[0]} ${s[1] - r * 0.22} q ${r * 0.14} ${r * 0.26} 0 ${r * 0.32} q ${-r * 0.14} ${-r * 0.06} 0 ${-r * 0.32}z`} fill={drop} opacity={0.95} />);
      break;
    }
    case 'asleep':
      for (const side of [-1, 1] as const) { const p = f(eyeX(side), -0.03); g.push(<path key={`a${side}`} d={`M${p[0] - r * 0.15} ${p[1]} q ${r * 0.15} ${r * 0.14} ${r * 0.3} 0`} fill="none" stroke={ink} strokeWidth={r * 0.06} strokeLinecap="round" />); }
      break;
    case 'scream': {
      for (const side of [-1, 1] as const) { const p = f(eyeX(side), -0.1); g.push(<path key={`s${side}`} d={`M${p[0] - r * 0.15} ${p[1] - r * 0.1} l ${r * 0.28} ${r * 0.11} M${p[0] - r * 0.15} ${p[1] + r * 0.13} l ${r * 0.28} ${-r * 0.11}`} stroke={ink} strokeWidth={r * 0.06} strokeLinecap="round" />); }
      const m = f(0.17, 0.5); g.push(<ellipse key="m" cx={m[0]} cy={m[1]} rx={r * 0.2} ry={r * 0.27} fill={ink} />);
      break;
    }
    case 'doppel': {
      g.push(bigEye(-1, red, 'e1'), bigEye(1, ink, 'e2'));
      const m = f(0.17, 0.5); g.push(<ellipse key="m" cx={m[0]} cy={m[1]} rx={r * 0.16} ry={r * 0.2} fill={red} />);
      break;
    }
  }
  return <g transform={`rotate(${(facing * tilt).toFixed(2)} ${c[0].toFixed(2)} ${c[1].toFixed(2)})`}>{g}</g>;
};

export const Stickman: React.FC<StickmanProps> = (p) => {
  const sk = skeleton(p.pose);
  const facing = p.facing ?? 1;
  const v = p.variant;
  const tallK = v ? VARIANT_HEIGHT[v] : 1;
  const S = p.size * tallK;
  // a taller figure keeps its feet on the same floor
  const lift = (S - p.size) * 0.46;
  const tx = (q: V2): V2 => [p.cx + (q[0] + p.pose.x) * S * facing, p.cy - lift + (q[1] + p.pose.y) * S];
  const col = p.color ?? C.stick, shade = p.shade ?? C.stickShade;
  const hip = tx(sk.hip), neck = tx(sk.neck), hc = tx(sk.headC);
  const lw = LIMB_W * S * (v === 'tall' ? 0.8 : 1), tw = TORSO_W * S * (v === 'hoodie' ? 1.45 : v === 'tall' ? 0.85 : 1);
  const rH = tx(sk.rHand);
  const headR = sk.headR * S;
  const look = p.lookSide ?? facing;
  const tilt = sk.headAngle - 180;
  const headRot = `rotate(${(look * tilt).toFixed(2)} ${hc[0].toFixed(2)} ${hc[1].toFixed(2)})`;
  const torsoCol = v === 'hoodie' ? HOOD : col;
  return (
    <g opacity={p.opacity ?? 1}>
      {p.rim && (
        <g opacity={0.55}>
          <Seg a={hip} b={neck} w={tw + S * 0.016} c={p.rim} />
          <circle cx={hc[0]} cy={hc[1]} r={headR + S * 0.008} fill={p.rim} />
        </g>
      )}
      <Seg a={hip} b={tx(sk.lKnee)} w={lw} c={shade} />
      <Seg a={tx(sk.lKnee)} b={tx(sk.lFoot)} w={lw} c={shade} />
      <Seg a={neck} b={tx(sk.lElbow)} w={lw} c={v === 'hoodie' ? HOOD_SHADE : shade} />
      <Seg a={tx(sk.lElbow)} b={tx(sk.lHand)} w={lw} c={shade} />
      <Seg a={hip} b={neck} w={tw} c={torsoCol} />
      {v === 'hoodie' && <Seg a={[hip[0] * 0.75 + neck[0] * 0.25, hip[1] * 0.75 + neck[1] * 0.25]} b={[hip[0] * 0.55 + neck[0] * 0.45, hip[1] * 0.55 + neck[1] * 0.45]} w={tw * 0.55} c={HOOD_SHADE} />}
      <Seg a={hip} b={tx(sk.rKnee)} w={lw} c={col} />
      <Seg a={tx(sk.rKnee)} b={tx(sk.rFoot)} w={lw} c={col} />
      <Seg a={neck} b={hc} w={lw} c={col} />
      {v === 'hoodie' && (
        <g transform={headRot}>
          {/* hood: a fabric shell behind the head, open at the face */}
          <ellipse cx={hc[0] - look * headR * 0.22} cy={hc[1] - headR * 0.02} rx={headR * 1.26} ry={headR * 1.24} fill={HOOD} />
          <path d={`M${hc[0] - look * headR * 1.3} ${hc[1] + headR * 0.2} Q${hc[0] - look * headR * 1.1} ${hc[1] + headR * 1.35} ${hc[0] + look * headR * 0.2} ${hc[1] + headR * 1.3} L${hc[0] + look * headR * 0.3} ${hc[1] + headR * 0.7} Z`} fill={HOOD} />
          <line x1={hc[0] + look * headR * 0.15} y1={hc[1] + headR * 1.0} x2={hc[0] + look * headR * 0.2} y2={hc[1] + headR * 1.55} stroke="#C9CCD1" strokeWidth={S * 0.008} strokeLinecap="round" opacity={0.8} />
        </g>
      )}
      <circle cx={hc[0]} cy={hc[1]} r={headR} fill={col} />
      {v === 'hoodie' && (
        <g transform={headRot}>
          {/* hood rim over the top and back of the head */}
          <path d={`M${hc[0] + look * headR * 0.62} ${hc[1] - headR * 0.92} A${headR * 1.12} ${headR * 1.12} 0 0 ${look > 0 ? 0 : 1} ${hc[0] - look * headR * 0.86} ${hc[1] + headR * 0.86}`} fill="none" stroke={HOOD_SHADE} strokeWidth={headR * 0.3} strokeLinecap="round" />
        </g>
      )}
      {v === 'hair' && (
        <g transform={headRot}>
          {/* simple hair: a cap over the crown and back, a short fringe toward the face */}
          <path d={`M${hc[0] + look * headR * 0.78} ${hc[1] - headR * 0.5}
            Q${hc[0] + look * headR * 0.55} ${hc[1] - headR * 1.22} ${hc[0] - look * headR * 0.25} ${hc[1] - headR * 1.08}
            Q${hc[0] - look * headR * 1.22} ${hc[1] - headR * 0.8} ${hc[0] - look * headR * 1.05} ${hc[1] + headR * 0.45}
            Q${hc[0] - look * headR * 0.82} ${hc[1] - headR * 0.1} ${hc[0] - look * headR * 0.42} ${hc[1] - headR * 0.42}
            Q${hc[0] + look * headR * 0.15} ${hc[1] - headR * 0.6} ${hc[0] + look * headR * 0.78} ${hc[1] - headR * 0.5} Z`} fill={HAIR} />
          <ellipse cx={hc[0] - look * headR * 0.1} cy={hc[1] - headR * 0.82} rx={headR * 0.34} ry={headR * 0.12} fill="#FFFFFF" opacity={0.12} />
        </g>
      )}
      {/* soft top highlight on the head for depth */}
      {v !== 'hair' && <ellipse cx={hc[0] - look * headR * 0.25} cy={hc[1] - headR * 0.35} rx={headR * 0.55} ry={headR * 0.35} fill="#FFFFFF" opacity={0.10} />}
      <FaceMarks face={p.face ?? 'neutral'} c={hc} r={headR} tilt={tilt} facing={look} sweat={p.sweat} blink={p.blink} />
      {p.prop === 'phone' && (
        <g>
          {p.phoneGlow ? <circle cx={rH[0]} cy={rH[1] - S * 0.06} r={S * 0.22} fill="#9CC6FF" opacity={0.12 * p.phoneGlow} /> : null}
          <rect x={rH[0] - S * 0.032} y={rH[1] - S * 0.1} width={S * 0.064} height={S * 0.115} rx={S * 0.012} fill="#1B1D26" stroke="#9CC6FF" strokeWidth={S * 0.007} />
          <rect x={rH[0] - S * 0.024} y={rH[1] - S * 0.092} width={S * 0.048} height={S * 0.095} rx={S * 0.008} fill="#7FB4FF" opacity={0.55 * (p.phoneGlow ?? 1)} />
        </g>
      )}
      <Seg a={neck} b={tx(sk.rElbow)} w={lw} c={v === 'hoodie' ? HOOD : col} />
      <Seg a={tx(sk.rElbow)} b={rH} w={lw} c={col} />
      {(p.tint === 'red' || p.prop === 'bandage') && (
        <g>
          <circle cx={rH[0]} cy={rH[1]} r={S * 0.032} fill="#E8E2D6" />
          <circle cx={rH[0]} cy={rH[1]} r={S * 0.013} fill="#D8332B" />
        </g>
      )}
    </g>
  );
};

/** The very tall thin figure with an all-black head. headTurn in degrees. */
export const TallFigure: React.FC<{ cx: number; cy: number; size: number; headTurn?: number; opacity?: number }> = ({ cx, cy, size, headTurn = 0, opacity = 1 }) => {
  const rim = '#4A5688', body = '#070914';
  const hr = size * 0.045;
  const topY = cy - size * 0.5, hipY = cy + size * 0.02, footY = cy + size * 0.5;
  const w = size * 0.016;
  const limb = (x1: number, y1: number, x2: number, y2: number, k: string) => (
    <g key={k}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={rim} strokeWidth={w * 2.2} strokeLinecap="round" />
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={body} strokeWidth={w} strokeLinecap="round" />
    </g>
  );
  const hx = cx + size * 0.004 * headTurn / 10;
  return (
    <g opacity={opacity}>
      {limb(cx, topY + hr, cx, hipY, 't')}
      {limb(cx - size * 0.01, hipY, cx - size * 0.02, footY, 'l1')}
      {limb(cx + size * 0.01, hipY, cx + size * 0.02, footY, 'l2')}
      {limb(cx, topY + hr * 1.6, cx - size * 0.03, topY + size * 0.45, 'a1')}
      {limb(cx, topY + hr * 1.6, cx + size * 0.03, topY + size * 0.45, 'a2')}
      <g transform={`rotate(${headTurn} ${hx} ${topY})`}>
        <ellipse cx={hx} cy={topY} rx={hr * 0.85} ry={hr * 1.15} fill={body} stroke={rim} strokeWidth={w * 0.8} />
        <circle cx={hx + hr * 0.25} cy={topY - hr * 0.25} r={hr * 0.2} fill="#F4F6FF" opacity={0.9} />
      </g>
    </g>
  );
};

/** Player's first-person arm: a grey capsule from an edge toward a target point. */
export const PlayerArm: React.FC<{ from: V2; to: V2; width: number; color?: string }> = ({ from, to, width, color = C.stick }) => (
  <g>
    <line x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} stroke="#000" strokeOpacity={0.35} strokeWidth={width + 10} strokeLinecap="round" />
    <line x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} stroke={color} strokeWidth={width} strokeLinecap="round" />
  </g>
);
