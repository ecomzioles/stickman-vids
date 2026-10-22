// src/captions/entrance.ts -- caption word entrance curves for the kit's three styles (pure; tested).
// Every style: 2-frame anticipation (a small pull back), then an eased move that overshoots the rest
// value by 8 % (inside the 6-10 % band) and settles. Words enter staggered.
import { EASE } from '../motion/motion.ts';
import type { CaptionEntrance } from '../design/kit.ts';

export const ANTICIPATION_FRAMES = 2;
export const OVERSHOOT = 0.08;
export const STAGGER_FRAMES = 2;
const PEAK_AT = 6, SETTLE_AT = 11;

export interface WordEntrance { opacity: number; scale: number; /** vertical offset in em */ dy: number; /** 0..1 characters shown */ reveal: number; cursor: boolean }

/** Generic anticipate -> overshoot -> settle curve: value at frame f, starting at `from`, resting at 1,
 *  peaking at 1 + overshoot. During anticipation it moves AWAY from 1 by `antic` (fraction of the travel). */
export function settleCurve(f: number, from: number, antic = 0.35, overshoot = OVERSHOOT): number {
  const travel = 1 - from;
  if (f <= 0) return from;
  if (f < ANTICIPATION_FRAMES) return from - travel * antic * EASE.outQuad(f / ANTICIPATION_FRAMES);
  const a = from - travel * antic, peak = 1 + overshoot;
  if (f < PEAK_AT) return a + (peak - a) * EASE.outCubic((f - ANTICIPATION_FRAMES) / (PEAK_AT - ANTICIPATION_FRAMES));
  if (f < SETTLE_AT) return peak + (1 - peak) * EASE.inOutQuad((f - PEAK_AT) / (SETTLE_AT - PEAK_AT));
  return 1;
}

/** Entrance of word `i` (0-based) `f` frames after its chunk appeared. */
export function wordEntrance(style: CaptionEntrance, f: number, i: number, chars = 6): WordEntrance {
  const w = f - i * STAGGER_FRAMES;
  if (w < 0) return { opacity: 0, scale: 1, dy: 0, reveal: 0, cursor: false };
  switch (style) {
    case 'rise': {
      // y travels from +0.42 em to 0 with an 8 % overshoot above the line; value curve maps 0 -> 1
      const v = settleCurve(w, 0, 0.12, OVERSHOOT);
      return { opacity: Math.min(1, 0.45 + 0.55 * EASE.outQuad(Math.min(1, w / 4))), scale: 1, dy: 0.42 * (1 - v), reveal: 1, cursor: false };
    }
    case 'type': {
      // a block cursor blinks for the anticipation frames, then the letters type on fast
      const typeFrames = Math.max(2, Math.ceil(chars / 3));
      const t = w < ANTICIPATION_FRAMES ? 0 : Math.min(1, (w - ANTICIPATION_FRAMES + 1) / typeFrames);
      const s = settleCurve(w, 0.95, 0.4, OVERSHOOT * 0.875);
      return { opacity: 1, scale: s, dy: 0, reveal: EASE.outQuad(t), cursor: t < 1 };
    }
    case 'pop':
    default: {
      const s = settleCurve(w, 0.86, 0.3, OVERSHOOT);
      return { opacity: Math.min(1, 0.6 + 0.4 * EASE.outQuad(Math.min(1, w / 3))), scale: s, dy: 0, reveal: 1, cursor: false };
    }
  }
}
