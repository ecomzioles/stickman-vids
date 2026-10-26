// src/motion/beats.ts -- in-scene cuts. A long shot is split into beats of ~2.5-3.5 s at the narrator's
// phrase breaks; each beat gets its own framing (wide / medium on the character / tight), and lands with a
// short punch-in, so the picture changes every few seconds like an edited short. Pure and deterministic.
import type { Timeline, TimelineScene } from '../timing/timeline.ts';
import { hashStr } from './motion.ts';

export interface Framing { s: number; fx: number; fy: number; rot: number }
export interface BeatState { framing: Framing; since: number; index: number }

const NO_BEATS = new Set(['black', 'split', 'phone.lock', 'phone.thread', 'phone.photo', 'logbook']);
const MIN_BEAT = 2.0, FORCE_BEAT = 3.0;

/** Frames (absolute) where a new beat starts inside the scene (the scene start is beat 0). */
export function beatStarts(tl: Pick<Timeline, 'chunks' | 'fps'>, sc: TimelineScene): number[] {
  if (NO_BEATS.has(sc.scene)) return [sc.from];
  const fps = tl.fps, out = [sc.from];
  const end = sc.from + sc.dur;
  const chunks = tl.chunks.filter(c => c.sceneId === sc.id);
  for (let i = 0; i < chunks.length; i++) {
    const c = chunks[i], last = out[out.length - 1];
    const gap = (c.fromFrame - last) / fps;
    if (c.fromFrame >= end - fps * 1.2) break;
    const prev = chunks[i - 1];
    const phraseBreak = !!prev && /[.,?!;:]$/.test(prev.tokens[prev.tokens.length - 1]?.text ?? '');
    if ((gap >= MIN_BEAT && phraseBreak) || gap >= FORCE_BEAT) out.push(c.fromFrame);
  }
  return out;
}

/** Framing for beat k of a scene: beat 0 keeps the designed shot; later beats alternate medium and tight
 *  framings on the main character (or the centre), with a slight dutch tilt on tense scenes. */
export function framingFor(sc: TimelineScene, k: number): Framing {
  if (k === 0) return { s: 1, fx: 0.5, fy: 0.46, rot: 0 };
  const seed = hashStr(sc.id);
  const ch = sc.spec.chars?.[0];
  const cx = ch?.x ?? 0.5;
  const tense = !!(sc.spec.ruleChip || sc.spec.knock?.length || /shock|scream|worried/.test(ch?.face ?? ''));
  const close = sc.scene === 'face' || sc.scene === 'hand';
  const kinds = close ? [1.12, 1.0, 1.2] : [1.28, 1.5, 1.18, 1.42];
  const s = kinds[(k + seed) % kinds.length];
  // aim at the character (upper body) or, for close-ups, the eyes
  const fx = close ? 0.5 : Math.max(0.3, Math.min(0.7, cx));
  const fy = close ? 0.38 : 0.5;
  const rot = tense && !close ? ((k + seed) % 2 ? 1.6 : -1.6) : 0;
  return { s, fx, fy, rot };
}

export function beatAt(tl: Pick<Timeline, 'chunks' | 'fps'>, sc: TimelineScene, frame: number): BeatState {
  const starts = beatStarts(tl, sc);
  let k = 0;
  for (let i = 0; i < starts.length; i++) if (frame >= starts[i]) k = i;
  return { framing: framingFor(sc, k), since: frame - starts[k], index: k };
}
