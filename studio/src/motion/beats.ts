// src/motion/beats.ts -- in-scene cuts. A long shot is split into beats of ~2.5-3.5 s at the narrator's
// phrase breaks; each beat gets its own framing (wide / medium on the character / tight), and lands with a
// short punch-in, so the picture changes every few seconds like an edited short. Pure and deterministic.
import type { Timeline, TimelineScene } from '../timing/timeline.ts';
import { hashStr, CAMS } from './motion.ts';

export interface Framing { s: number; fx: number; fy: number; rot: number }
export interface BeatState { framing: Framing; since: number; index: number }

const NO_BEATS = new Set(['black', 'split', 'phone.lock', 'phone.thread', 'phone.photo', 'logbook']);
// V10: beats are longer (a held frame builds dread; constant re-framing reads as lurching) and a scene under 5 s has one beat.
const MIN_BEAT = 3.5, FORCE_BEAT = 5.0, MIN_SCENE_FOR_BEATS = 5.0;
/** The only magnifications a beat may use. A beat CUTS between these sizes; it never zooms between them (src/camera/budget.ts). */
export const FRAMING_SIZES = { wide: 1.0, medium: 1.05, tight: 1.10 } as const;
/** camera move x beat framing may not exceed this, which leaves room for the 2% beat punch and the 4.5% fx settle under the 1.16 budget. */
export const MAX_CAM_X_FRAMING = 1.078;

/** Frames (absolute) where a new beat starts inside the scene (the scene start is beat 0). */
export function beatStarts(tl: Pick<Timeline, 'chunks' | 'fps'>, sc: TimelineScene): number[] {
  if (NO_BEATS.has(sc.scene) || sc.dur / tl.fps < MIN_SCENE_FOR_BEATS) return [sc.from];
  const fps = tl.fps, out = [sc.from];
  const end = sc.from + sc.dur;
  const chunks = tl.chunks.filter(c => c.sceneId === sc.id);
  for (let i = 0; i < chunks.length; i++) {
    const c = chunks[i], last = out[out.length - 1];
    const gap = (c.fromFrame - last) / fps;
    if (c.fromFrame >= end - fps * 1.5) break;
    const prev = chunks[i - 1];
    const phraseBreak = !!prev && /[.,?!;:]$/.test(prev.tokens[prev.tokens.length - 1]?.text ?? '');
    if ((gap >= MIN_BEAT && phraseBreak) || gap >= FORCE_BEAT) out.push(c.fromFrame);
  }
  return out;
}

/** Framing for beat k of a scene. Beat 0 is always the designed wide shot. Later beats alternate between the fixed sizes:
 *  never the same size twice in a row, never `tight` on consecutive beats, `tight` only on tense scenes or close-ups, and no tilt. */
export function framingFor(sc: TimelineScene, k: number): Framing {
  if (k === 0) return { s: FRAMING_SIZES.wide, fx: 0.5, fy: 0.46, rot: 0 };
  const seed = hashStr(sc.id);
  const ch = sc.spec.chars?.[0];
  const cx = ch?.x ?? 0.5;
  const tense = !!(sc.spec.ruleChip || sc.spec.knock?.length || /shock|scream|worried/.test(ch?.face ?? ''));
  const close = sc.scene === 'face' || sc.scene === 'hand';
  // odd beats are medium; even beats are tight (when the scene earns it) or wide. Neighbours therefore never share a size,
  // and `tight` can never occur on consecutive beats.
  const s = k % 2 === 1 ? FRAMING_SIZES.medium : (tense || close) && (Math.floor(k / 2) + seed) % 3 !== 0 ? FRAMING_SIZES.tight : FRAMING_SIZES.wide;
  // a framing is limited by the scene's own camera move, so a scene that pushes in stays wide (the push IS its zoom)
  const cam = CAMS[sc.cam] ?? CAMS.slowPush; const camMax = Math.max(cam.scale0, cam.scale1);
  const size = Math.max(1, Math.min(s, MAX_CAM_X_FRAMING / camMax));
  const fx = close ? 0.5 : Math.max(0.35, Math.min(0.65, cx));
  const fy = close ? 0.4 : 0.5;
  return { s: size, fx, fy, rot: 0 };
}

export function beatAt(tl: Pick<Timeline, 'chunks' | 'fps'>, sc: TimelineScene, frame: number): BeatState {
  const starts = beatStarts(tl, sc);
  let k = 0;
  for (let i = 0; i < starts.length; i++) if (frame >= starts[i]) k = i;
  return { framing: framingFor(sc, k), since: frame - starts[k], index: k };
}
