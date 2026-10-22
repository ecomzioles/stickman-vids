import React, { createContext, useContext } from 'react';
import { CAMS, shake, lerp, EASE } from '../motion/motion.ts';
import { W, H } from '../design/tokens.ts';
import { inOutSine } from '../ui/anim.ts';

/** Camera state shared with depth layers: scale and translation (CSS px) applied around the origin. */
export interface CamState { s: number; tx: number; ty: number; ox: number; oy: number }
const IDENTITY: CamState = { s: 1, tx: 0, ty: 0, ox: W / 2, oy: H * 0.46 };
const CamCtx = createContext<CamState>(IDENTITY);

/** Camera move at a frame. Every move is eased (the old linear 'creep' rides a sine ease). */
export function camMove(name: string, frame: number, dur: number) {
  const c = CAMS[name] ?? CAMS.slowPush;
  const p = Math.max(0, Math.min(1, frame / Math.max(1, dur)));
  const t = c.ease === 'linear' ? inOutSine(p) : EASE[c.ease](p);
  return { scale: lerp(c.scale0, c.scale1, t), x: lerp(c.x0, c.x1, t), y: lerp(c.y0, c.y1, t) };
}

/** Extra transform for a depth layer z (1 = the plane the camera move is designed for, < 1 farther, > 1 nearer).
 *  The layer ends up scaled by 1 + z (s - 1) and translated by z · t: background drifts less, foreground more. */
export function depthTransform(c: CamState, z: number): { e: number; dx: number; dy: number } {
  const sd = 1 + z * (c.s - 1);
  return { e: sd / c.s, dx: ((z - 1) * c.tx) / c.s, dy: ((z - 1) * c.ty) / c.s };
}

/** Wraps a scene stage: cinematic drift/push/pan plus decaying shake after hits, and provides the camera
 *  state to <Depth> layers so scenes get three-layer parallax from the same move. */
export const Camera: React.FC<{ name: string; local: number; dur: number; shakeFrames?: number[]; shakeAmp?: number; seed?: number; children: React.ReactNode; extraScale?: number; handheld?: number }> = ({ name, local, dur, shakeFrames = [], shakeAmp = 14, seed = 0, children, extraScale = 1, handheld = 0 }) => {
  const c = camMove(name, local, dur);
  // slow 'operator' drift: layered sines, never repeating within a scene
  const t = local + seed;
  const dx = handheld * (Math.sin(t / 37) * 0.6 + Math.sin(t / 13.3) * 0.25), dy = handheld * (Math.sin(t / 43 + 1.3) * 0.6 + Math.sin(t / 17.9) * 0.2);
  let sx = 0, sy = 0, sr = handheld * 0.02 * Math.sin(t / 51);
  for (const f of shakeFrames) {
    const d = local - f;
    if (d >= 0 && d < 12) { const s = shake(d, shakeAmp, 12, seed + f); sx += s.x; sy += s.y; sr += s.r; }
  }
  const s = c.scale * extraScale;
  // parallax follows the designed move and the operator drift (not impact shake)
  const state: CamState = { s, tx: c.x + dx, ty: c.y + dy, ox: IDENTITY.ox, oy: IDENTITY.oy };
  return (
    <div style={{ position: 'absolute', inset: 0, transformOrigin: '50% 46%', transform: `translate(${c.x + dx + sx}px, ${c.y + dy + sy}px) rotate(${sr}deg) scale(${s})` }}>
      <CamCtx.Provider value={state}>{children}</CamCtx.Provider>
    </div>
  );
};

/** An SVG group at depth z inside a scene (bg ≈ 0.35-0.6, mid = 1, fg ≈ 1.3-1.6). */
export const Depth: React.FC<{ z: number; children: React.ReactNode }> = ({ z, children }) => {
  const c = useContext(CamCtx);
  if (z === 1) return <g>{children}</g>;
  const d = depthTransform(c, z);
  return <g transform={`translate(${(c.ox + d.dx).toFixed(2)} ${(c.oy + d.dy).toFixed(2)}) scale(${d.e.toFixed(5)}) translate(${(-c.ox).toFixed(2)} ${(-c.oy).toFixed(2)})`}>{children}</g>;
};
