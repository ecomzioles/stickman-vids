// src/motion/motion.ts (dependency-free; tested). Pure math used by every animated component.
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const progress = (frame: number, start: number, dur: number) => clamp((frame - start) / Math.max(1, dur));
export const EASE = {
  linear: (t: number) => t,
  inQuad: (t: number) => t * t,
  outQuad: (t: number) => 1 - (1 - t) * (1 - t),
  inOutQuad: (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  inCubic: (t: number) => t * t * t,
  outCubic: (t: number) => 1 - Math.pow(1 - t, 3),
  inOutCubic: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  outBack: (t: number) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  outExpo: (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
} as const;
export type EaseName = keyof typeof EASE;
export const tween = (frame: number, start: number, dur: number, from: number, to: number, e: EaseName = 'outCubic') =>
  lerp(from, to, EASE[e](progress(frame, start, dur)));

/** Closed-form damped spring, no solver, deterministic. Returns 0 -> 1 (may overshoot when underdamped). */
export function spring(frame: number, fps: number, cfg: { stiffness: number; damping: number; mass?: number } = { stiffness: 170, damping: 18 }): number {
  if (frame <= 0) return 0;
  const m = cfg.mass ?? 1, t = frame / fps;
  const w0 = Math.sqrt(cfg.stiffness / m), zeta = cfg.damping / (2 * Math.sqrt(cfg.stiffness * m));
  if (zeta < 1) {
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    return 1 - Math.exp(-zeta * w0 * t) * (Math.cos(wd * t) + (zeta * w0 / wd) * Math.sin(wd * t));
  }
  return 1 - Math.exp(-w0 * t) * (1 + w0 * t);
}
export const SPRINGS = {
  pop:    { stiffness: 260, damping: 16 },  // card/pill entrance, slight overshoot
  snap:   { stiffness: 400, damping: 30 },  // UI chips, near-critical
  soft:   { stiffness: 120, damping: 20 },  // camera settles
  heavy:  { stiffness: 90,  damping: 14 },  // rule card slam
} as const;

/** Deterministic hash noise in [-1,1] for shake; never use Math.random in rendering. */
export function hashNoise(n: number): number { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; }
export function hashStr(s: string): number { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) % 100000; }
export function shake(frame: number, amp: number, decayFrames: number, seed = 0): { x: number; y: number; r: number } {
  const k = Math.max(0, 1 - frame / decayFrames); const a = amp * k * k;
  return { x: hashNoise(frame * 2 + seed) * a, y: hashNoise(frame * 2 + 1 + seed) * a, r: hashNoise(frame * 2 + 2 + seed) * a * 0.04 };
}

export interface CamMove { scale0: number; scale1: number; x0: number; x1: number; y0: number; y1: number; ease: EaseName }
export const CAMS: Record<string, CamMove> = {
  // V10 camera budget (see src/camera/budget.ts): the TOTAL zoom of camera x beat framing x punch x fx stays under 1.16.
  static:   { scale0: 1.00, scale1: 1.00, x0: 0, x1: 0, y0: 0, y1: 0, ease: 'linear' },
  drift:    { scale0: 1.00, scale1: 1.02, x0: 0, x1: 0, y0: 0, y1: -6, ease: 'linear' },
  handheld: { scale0: 1.00, scale1: 1.00, x0: 0, x1: 0, y0: 0, y1: 0, ease: 'linear' },
  slowPush: { scale0: 1.00, scale1: 1.04, x0: 0, x1: 0, y0: 0, y1: -10, ease: 'inOutQuad' },
  pushIn:   { scale0: 1.00, scale1: 1.08, x0: 0, x1: 0, y0: 0, y1: -18, ease: 'inOutCubic' },
  pullOut:  { scale0: 1.08, scale1: 1.00, x0: 0, x1: 0, y0: -12, y1: 0, ease: 'inOutCubic' },
  panLeft:  { scale0: 1.04, scale1: 1.04, x0: 40, x1: -40, y0: 0, y1: 0, ease: 'inOutQuad' },
  panRight: { scale0: 1.04, scale1: 1.04, x0: -40, x1: 40, y0: 0, y1: 0, ease: 'inOutQuad' },
  creep:    { scale0: 1.02, scale1: 1.05, x0: 0, x1: 0, y0: 3, y1: -3, ease: 'linear' },
};
export function camAt(name: string, frame: number, dur: number) {
  const c = CAMS[name] ?? CAMS.slowPush; const t = EASE[c.ease](progress(frame, 0, dur));
  return { scale: lerp(c.scale0, c.scale1, t), x: lerp(c.x0, c.x1, t), y: lerp(c.y0, c.y1, t) };
}

export type Transition = 'cut' | 'fade' | 'dip' | 'whip';
export const TRANSITION_FRAMES: Record<Transition, number> = { cut: 0, fade: 6, dip: 10, whip: 8 };
/** Opacity/offset of the OUTGOING layer and the INCOMING layer at `frame` frames into the transition. */
export function transitionAt(kind: Transition, frame: number) {
  const n = TRANSITION_FRAMES[kind]; if (n === 0) return { outOpacity: 0, inOpacity: 1, inX: 0, outX: 0, dip: 0 };
  const p = progress(frame, 0, n);
  switch (kind) {
    case 'fade': return { outOpacity: 1 - p, inOpacity: p, inX: 0, outX: 0, dip: 0 };
    case 'dip':  return { outOpacity: p < 0.5 ? 1 : 0, inOpacity: p < 0.5 ? 0 : 1, inX: 0, outX: 0, dip: 1 - Math.abs(p * 2 - 1) };
    case 'whip': { const e = EASE.inOutCubic(p); return { outOpacity: 1 - p, inOpacity: p, inX: lerp(1080, 0, e), outX: lerp(0, -1080, e), dip: 0 }; }
  }
  return { outOpacity: 0, inOpacity: 1, inX: 0, outX: 0, dip: 0 };
}
