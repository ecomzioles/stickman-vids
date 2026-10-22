// src/fx/transitions.ts -- eased transition curves for the played transitions of a pack (pure; tested).
import { EASE, hashNoise } from '../motion/motion.ts';
import type { PlayedTransition } from '../ui/style.ts';

export const PLAYED_FRAMES: Record<PlayedTransition, number> = { cut: 0, fade: 7, dip: 10, whip: 8, glitch: 6, breath: 16 };

export interface TransitionState {
  outOpacity: number; inOpacity: number; outX: number; inX: number;
  /** 0..1 black dip over both layers */
  dip: number;
  /** glitch: slices of the incoming frame offset sideways, RGB fringe strength 0..1 */
  glitch: number; slices: { y: number; h: number; dx: number }[];
}

const NONE: TransitionState = { outOpacity: 0, inOpacity: 1, outX: 0, inX: 0, dip: 0, glitch: 0, slices: [] };

export function playedTransitionAt(kind: PlayedTransition, frame: number, width = 1080, height = 1920): TransitionState {
  const n = PLAYED_FRAMES[kind];
  if (!n || frame >= n || frame < 0) return NONE;
  const p = Math.min(1, Math.max(0, frame / n));
  switch (kind) {
    case 'fade': { const e = EASE.inOutQuad(p); return { ...NONE, outOpacity: 1 - e, inOpacity: e }; }
    case 'dip': {
      // out to black on an ease-in, back up on an ease-out
      const d = p < 0.5 ? EASE.inQuad(p * 2) : 1 - EASE.outQuad((p - 0.5) * 2);
      return { ...NONE, outOpacity: p < 0.5 ? 1 : 0, inOpacity: p < 0.5 ? 0 : 1, dip: d };
    }
    case 'breath': {
      // a slow exhale to near black, a short hold, then the new shot breathes in
      const d = p < 0.42 ? EASE.inOutCubic(p / 0.42) : p < 0.55 ? 1 : 1 - EASE.outCubic((p - 0.55) / 0.45);
      return { ...NONE, outOpacity: p < 0.5 ? 1 : 0, inOpacity: p < 0.5 ? 0 : 1, dip: d * 0.96 };
    }
    case 'whip': { const e = EASE.inOutCubic(p); return { ...NONE, outOpacity: 1 - EASE.inQuad(p), inOpacity: EASE.outQuad(p), inX: width * (1 - e), outX: -width * e }; }
    case 'glitch': {
      // hard cut at the middle with sliced, sideways-offset bands and an RGB fringe that decays
      const g = 1 - EASE.outCubic(p);
      const slices = Array.from({ length: 5 }, (_, k) => {
        const y = ((hashNoise(frame * 13 + k * 7.1) + 1) / 2) * height;
        const h = 30 + ((hashNoise(frame * 3 + k * 2.3) + 1) / 2) * 140;
        return { y, h, dx: hashNoise(frame * 5 + k * 11) * 70 * g };
      });
      return { ...NONE, outOpacity: frame < 2 ? 1 : 0, inOpacity: frame < 2 ? 0 : 1, glitch: g, slices };
    }
  }
  return NONE;
}
