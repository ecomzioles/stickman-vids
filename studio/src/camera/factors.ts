// src/camera/factors.ts -- the ONE place where every magnification the renderer applies is defined. The renderer
// (Episode.tsx, Camera.tsx, FxLayer.tsx) and the planner (plan.ts) both call these, so the pre-render check and the
// real render can never disagree. Pure and dependency-free.
import { CAMS, lerp, EASE } from '../motion/motion.ts';

const inOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;

/** Scene camera move at a scene-local frame (every move is eased; 'linear' moves ride a sine ease). */
export function camMove(name: string, frame: number, dur: number) {
  const c = CAMS[name] ?? CAMS.slowPush;
  const p = Math.max(0, Math.min(1, frame / Math.max(1, dur)));
  const t = c.ease === 'linear' ? inOutSine(p) : EASE[c.ease](p);
  return { scale: lerp(c.scale0, c.scale1, t), x: lerp(c.x0, c.x1, t), y: lerp(c.y0, c.y1, t) };
}

/** Extra scale from the scene settle, `zoomPunch` fx and knocks (was FxLayer.zoomPunchAt). Local frames. */
export function fxScale(local: number, backdrop: boolean, zoomPunchFrames: number[], knockFrames: number[]): number {
  let s = backdrop ? 1 : 1 + 0.015 * (1 - EASE.outCubic(Math.min(1, local / 9)));          // every cut settles with a 1.5% punch
  for (const f of zoomPunchFrames) { const d = local - f; if (d >= 0 && d < 12) s *= 1 + 0.03 * Math.sin((d / 12) * Math.PI); }  // zoomPunch fx: 3% (was 18%)
  for (const f of knockFrames) { const d = local - f; if (d >= 0 && d < 8) s *= 1 + 0.01 * Math.sin((d / 8) * Math.PI); }          // knock: 1% (was 2.5%)
  return s;
}

/** The punch a beat adds when it starts: 2% on tight beats only (was 6% on every beat). */
export function beatPunch(framingScale: number, sinceBeatStart: number): number {
  return framingScale > 1.04 ? 1 + 0.02 * (1 - EASE.outCubic(Math.min(1, sinceBeatStart / 6))) : 1;
}
