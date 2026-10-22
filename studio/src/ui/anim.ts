// src/ui/anim.ts -- eased interpolation helpers. On-screen motion is always eased; linear only for loops.
import { EASE } from '../motion/motion.ts';

export const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
/** Value at frame f moving from `from` (at frame a) to `to` (at frame b) on an easing curve. */
export function ez(f: number, a: number, b: number, from: number, to: number, e: (t: number) => number = EASE.outCubic): number {
  return from + (to - from) * e(clamp01((f - a) / Math.max(1e-6, b - a)));
}
/** Smooth 0..1 envelope: rises over [a, a+inN], holds, falls over [b-outN, b]. */
export function envelope(f: number, a: number, b: number, inN = 6, outN = 6): number {
  return Math.min(EASE.outCubic(clamp01((f - a) / Math.max(1, inN))), EASE.inOutQuad(clamp01((b - f) / Math.max(1, outN))));
}
export const inOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;
