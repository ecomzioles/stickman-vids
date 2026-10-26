import { EASE } from '../motion/motion.ts';
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { W, H } from '../design/tokens.ts';
import { hashNoise } from '../motion/motion.ts';
import type { SceneCtx } from '../scenes/ctx.ts';

/** Full-frame FX drawn above a scene (inside its transition layer, outside the camera). */
export const FxLayer: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const { local } = ctx;
  const fxCues = ctx.cues.filter(c => c.kind === 'fx');
  const out: React.ReactNode[] = [];
  const kinds = new Set(fxCues.map(c => String(c.args.name)));
  for (const c of fxCues) {
    const d = local - (c.frame - ctx.sc.from);
    const name = String(c.args.name);
    if (d < 0) continue;
    if ((name === 'flashRed' || name === 'flash') && d < 10) {
      const peak = Number(c.args.peak ?? (name === 'flashRed' ? 0.25 : 0.6));
      const o = d < 2 ? (d / 2) * peak : peak * (1 - (d - 2) / 8);
      out.push(<AbsoluteFill key={`f${c.frame}`} style={{ background: name === 'flashRed' ? '#E0463C' : String(c.args.color ?? '#FFFFFF'), opacity: Math.max(0, o), mixBlendMode: 'screen' }} />);
    }
    if (name === 'lightFlicker' && d < 18) {
      const pat = [1, 0.3, 1, 0.55, 1, 1];
      out.push(<AbsoluteFill key={`lf${c.frame}`} style={{ background: '#000', opacity: 1 - (pat[Math.floor(d / 3)] ?? 1) }} />);
    }
    if (name === 'vignettePulse' && d < 24) {
      const k = Math.sin((d / 24) * Math.PI) * Number(c.args.strength ?? 0.5);
      out.push(<AbsoluteFill key={`vp${c.frame}`} style={{ background: 'radial-gradient(ellipse at 50% 46%, rgba(0,0,0,0) 30%, rgba(0,0,0,1) 100%)', opacity: k }} />);
    }
    if (name === 'lightning' && d < 40) {
      // double strike: hard white, a dip, a second hit, then a cold afterglow
      const o = d < 2 ? 0.85 : d < 5 ? 0.15 : d < 7 ? 0.7 : 0.45 * Math.exp(-(d - 7) / 6);
      out.push(<AbsoluteFill key={`lt${c.frame}`} style={{ background: '#D6E4FF', opacity: o, mixBlendMode: 'screen' }} />);
    }
    if (name === 'blackout') {
      const hold = Number(c.args.holdFrames ?? 8);
      if (d < hold) out.push(<AbsoluteFill key={`bo${c.frame}`} style={{ background: '#05070F' }} />);
    }
    if (name === 'dipToBlack' && d < 12) out.push(<AbsoluteFill key={`dtb${c.frame}`} style={{ background: '#05070F', opacity: 1 - Math.abs(d / 6 - 1) }} />);
    if (name === 'glitch' && d < 6) {
      for (let k = 0; k < 3; k++) {
        const y = ((hashNoise(c.frame + k * 7 + d) + 1) / 2) * H, h = 40 + ((hashNoise(k + d) + 1) / 2) * 90;
        out.push(<div key={`g${c.frame}-${k}`} style={{ position: 'absolute', left: hashNoise(k * 3 + d) * 16, top: y, width: W, height: h, background: k % 2 ? 'rgba(255,40,60,0.18)' : 'rgba(40,200,255,0.18)', mixBlendMode: 'screen' }} />);
      }
    }
  }
  if (kinds.has('sepia')) out.push(<AbsoluteFill key="sepia" style={{ background: 'rgba(120,90,40,0.22)', mixBlendMode: 'multiply' }} />);
  if (kinds.has('coldWhite')) out.push(<AbsoluteFill key="cw" style={{ background: 'rgba(200,215,255,0.16)', mixBlendMode: 'screen' }} />);
  if (kinds.has('fogIn')) {
    const f = fxCues.find(c => c.args.name === 'fogIn')!; const d = Math.max(0, local - (f.frame - ctx.sc.from));
    out.push(<AbsoluteFill key="fog" style={{ background: 'radial-gradient(ellipse at 50% 80%, rgba(200,210,235,0.35), rgba(200,210,235,0) 70%)', opacity: Math.min(1, d / 30) }} />);
  }
  if (kinds.has('rain')) {
    out.push(<svg key="rain" width={W} height={H} style={{ position: 'absolute', inset: 0 }}>{Array.from({ length: 70 }, (_, i) => { const x = ((hashNoise(i * 3.3) + 1) / 2) * (W + 200) - 100; const y = (((hashNoise(i * 1.7) + 1) / 2) * H + local * 48) % (H + 200) - 100; return <line key={i} x1={x} y1={y} x2={x - 12} y2={y + 70} stroke="#AFC0FF" strokeOpacity={0.35} strokeWidth={2.5} />; })}</svg>);
  }
  return <>{out}</>;
};

/** Frames (scene-local) at which the camera should shake: knocks + explicit shake fx. */
export function shakeFramesFor(ctx: SceneCtx): number[] {
  return [...ctx.cueFrames('knock'), ...ctx.cueFrames('fx', 'shake'), ...ctx.cueFrames('fx', 'zoomPunch')];
}

export function zoomPunchAt(ctx: SceneCtx): number {
  // every cut lands with a small punch-in that settles over 9 frames
  let s = ctx.backdrop ? 1 : 1 + 0.07 * (1 - EASE.outCubic(Math.min(1, ctx.local / 9)));
  for (const f of ctx.cueFrames('fx', 'zoomPunch')) { const d = ctx.local - f; if (d >= 0 && d < 10) s *= 1 + 0.18 * Math.sin((d / 10) * Math.PI); }
  for (const f of ctx.cueFrames('knock')) { const d = ctx.local - f; if (d >= 0 && d < 8) s *= 1 + 0.025 * Math.sin((d / 8) * Math.PI); }
  return s;
}
