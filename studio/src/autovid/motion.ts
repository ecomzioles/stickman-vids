// Pure camera-motion math for still-image shots (FREE mode) — no React, no DOM. Unit-tested in tests/autovid-motion.test.ts.
// A still is drawn frame-sized, overscaled (STILL.overscale) and moved inside that overscan so it never shows its edges.

export type CameraMove = 'push-in' | 'pull-out' | 'pan-left' | 'pan-right' | 'tilt-up' | 'tilt-down' | 'whip' | 'shake' | 'orbit' | 'static';

export const STILL = {
  /** Base overscale of every still (the margin all moves happen in). */
  overscale: 1.18,
  /** push-in zoom range (pull-out is the reverse); "slow"/"slight" moves use pushSlow. */
  push: 1.12,
  pushSlow: 1.08,
  /** Push / pull aim point (share of frame height): the upper third, where faces are. INSERTs aim at the centre. */
  faceY: 0.33,
  /** Share of the available overscan a pan / tilt travels across (each side). */
  panReach: 0.8,
  /** Small zoom added under pans / tilts / orbits so they never feel flat. */
  driftZoom: 1.03,
  /** static: 1.0 → 1.03 so nothing is ever frozen. */
  staticZoom: 1.03,
  whip: { seconds: 0.2, reach: 0.9, blurPx: 42, zoomAfter: 1.05 },
  shake: { seconds: 0.4, amplitudePx: 20, zoom: 1.08 },
  orbit: { zoom: 1.08, degrees: 1.2 },
  /** ECU / CU "breathing": ±0.4 % sine. */
  breath: { amount: 0.004, periodSeconds: 2.2 },
  /** sfx impact pop over the first 3 frames: 1.0 → 1.05 → 1.0. */
  pop: { amount: 0.05, frames: 3 },
} as const;

export interface CameraSpec { move: CameraMove; slow: boolean }

/** Map a free-text camera word ("slow push-in", "track", "whip pan", "static then push" …) to a move. Default: slow push-in. */
export function parseCamera(camera?: string | null): CameraSpec {
  const c = (camera ?? '').toLowerCase().replace(/[_\s]+/g, ' ').trim();
  const slow = /\b(slow|slight|gentle|subtle|soft)\b/.test(c);
  const has = (re: RegExp) => re.test(c);
  let move: CameraMove;
  if (!c) return { move: 'push-in', slow: true };
  if (has(/whip/)) move = 'whip';
  else if (has(/shake|handheld|jolt|impact|rumble/)) move = 'shake';
  else if (has(/orbit|arc|circle/)) move = 'orbit';
  else if (has(/pull[- ]?(out|back)|dolly[- ]?out|zoom[- ]?out|push[- ]?out|reveal wide/)) move = 'pull-out';
  else if (has(/pan[- ]?left|track(ing)?[- ]?left|truck[- ]?left/)) move = 'pan-left';
  else if (has(/pan|track|truck/)) move = 'pan-right';
  else if (has(/tilt[- ]?down|pedestal[- ]?down|crane[- ]?down/)) move = 'tilt-down';
  else if (has(/tilt|pedestal|crane/)) move = 'tilt-up';
  else if (has(/push|dolly|zoom/)) move = 'push-in';
  else if (has(/static|locked|still|hold/)) move = 'static';
  else move = 'push-in';
  return { move, slow };
}

export function easeInOutCubic(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}
export function easeOutCubic(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return 1 - Math.pow(1 - x, 3);
}

/** Deterministic pseudo-random in [-1, 1] for (seed, i). */
export function jitter(seed: number, i: number): number {
  const v = Math.sin(seed * 127.1 + i * 311.7) * 43758.5453;
  return (v - Math.floor(v)) * 2 - 1;
}

export interface StillTransform {
  /** Total scale (overscale × move zoom × breathing × pop). */
  scale: number;
  /** transform-origin, as a share of width / height. */
  originX: number;
  originY: number;
  /** Translation in px (applied after scaling). */
  tx: number;
  ty: number;
  /** Degrees (orbit only). */
  rotate: number;
  /** Horizontal motion-blur sigma in px (whip only). */
  blurX: number;
}

export interface StillMotionInput {
  camera?: string | null;
  size?: string | null;
  /** Shot has sound effects → 3-frame impact pop. */
  sfx?: boolean;
  /** Shot number, seeds the shake and picks directions. */
  n: number;
  /** Frame within the shot (including frames already shown under a preceding flash). */
  frame: number;
  /** Total frames of the shot (including those frames). */
  frames: number;
  fps: number;
  width: number;
  height: number;
}

/** Allowed translation range on one axis for scale s around origin o (share), so the image still covers the frame. */
export function safeRange(s: number, o: number, len: number): [number, number] {
  return [-(s - 1) * (1 - o) * len, (s - 1) * o * len];
}

export function stillTransform(inp: StillMotionInput): StillTransform {
  const { move, slow } = parseCamera(inp.camera);
  const { fps, width: W, height: H } = inp;
  const frames = Math.max(1, inp.frames);
  const f = Math.max(0, inp.frame);
  const sec = f / fps;
  const e = easeInOutCubic(frames > 1 ? f / (frames - 1) : 1);
  const size = (inp.size ?? '').toUpperCase();

  let zoom = 1;
  let ox = 0.5;
  let oy = 0.5;
  let tx = 0;
  let ty = 0;
  let rotate = 0;
  let blurX = 0;
  const pushTo = slow ? STILL.pushSlow : STILL.push;
  const aimY = size === 'INSERT' ? 0.5 : STILL.faceY;
  // reach on each axis at the base overscale (centre origin)
  const reachX = ((STILL.overscale - 1) / 2) * W * STILL.panReach;
  const reachY = ((STILL.overscale - 1) / 2) * H * STILL.panReach;
  const dir = inp.n % 2 === 0 ? -1 : 1;

  switch (move) {
    case 'push-in': zoom = 1 + (pushTo - 1) * e; oy = aimY; break;
    case 'pull-out': zoom = pushTo - (pushTo - 1) * e; oy = aimY; break;
    // camera moves right → picture slides left
    case 'pan-right': tx = reachX * (1 - 2 * e); zoom = 1 + (STILL.driftZoom - 1) * e; break;
    case 'pan-left': tx = -reachX * (1 - 2 * e); zoom = 1 + (STILL.driftZoom - 1) * e; break;
    // camera tilts up → picture slides down
    case 'tilt-up': ty = -reachY * (1 - 2 * e); zoom = 1 + (STILL.driftZoom - 1) * e; break;
    case 'tilt-down': ty = reachY * (1 - 2 * e); zoom = 1 + (STILL.driftZoom - 1) * e; break;
    case 'whip': {
      const wf = Math.max(1, Math.round(STILL.whip.seconds * fps));
      const p = Math.min(1, f / wf);
      // fast slide in from the side (ease-out), blur fading with the speed
      tx = dir * reachX * STILL.whip.reach * (1 - easeOutCubic(p));
      blurX = STILL.whip.blurPx * Math.pow(1 - p, 2);
      const rest = frames > wf + 1 ? easeInOutCubic((f - wf) / (frames - 1 - wf)) : 0;
      zoom = 1 + (STILL.whip.zoomAfter - 1) * Math.max(0, rest);
      oy = aimY;
      break;
    }
    case 'shake': {
      const sf = Math.max(1, Math.round(STILL.shake.seconds * fps));
      if (f < sf) {
        const a = STILL.shake.amplitudePx * (W / 1080) * (1 - f / sf);
        tx = a * jitter(inp.n, f * 2);
        ty = a * jitter(inp.n, f * 2 + 1);
      }
      zoom = 1 + (STILL.shake.zoom - 1) * e;
      oy = aimY;
      break;
    }
    case 'orbit':
      zoom = 1 + (STILL.orbit.zoom - 1) * e;
      rotate = dir * STILL.orbit.degrees * e;
      break;
    case 'static': zoom = 1 + (STILL.staticZoom - 1) * e; break;
  }

  let scale = STILL.overscale * zoom;
  if (size === 'ECU' || size === 'CU') scale *= 1 + STILL.breath.amount * Math.sin((2 * Math.PI * sec) / STILL.breath.periodSeconds);
  if (inp.sfx) {
    const P = STILL.pop;
    const pop = f <= 1 ? f : f < P.frames ? (P.frames - f) / (P.frames - 1) : 0;
    scale *= 1 + P.amount * Math.max(0, pop);
  }
  // never show an edge: clamp the translation into what the overscan allows (minus 1 px of safety)
  const [x0, x1] = safeRange(scale, ox, W);
  const [y0, y1] = safeRange(scale, oy, H);
  tx = Math.min(x1 - 1, Math.max(x0 + 1, tx));
  ty = Math.min(y1 - 1, Math.max(y0 + 1, ty));
  return { scale, originX: ox, originY: oy, tx, ty, rotate, blurX };
}

/** CSS transform for a StillTransform (use with transform-origin `${originX*100}% ${originY*100}%`). */
export function stillCss(t: StillTransform): string {
  return `translate(${t.tx.toFixed(3)}px, ${t.ty.toFixed(3)}px) rotate(${t.rotate.toFixed(4)}deg) scale(${t.scale.toFixed(5)})`;
}
