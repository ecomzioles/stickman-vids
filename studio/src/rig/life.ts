// src/rig/life.ts -- procedural "acting" layered over any held pose: breathing, weight sway, glances,
// fear tremble and a flinch on every knock. Pure and deterministic (frame + seed), unit-tested.
import type { Pose } from './rig.ts';
import { hashNoise, spring } from '../motion/motion.ts';

export type Mood = 'calm' | 'tense' | 'panic' | 'asleep';

export function moodFor(face: string | undefined, tenseScene: boolean): Mood {
  if (face === 'asleep') return 'asleep';
  if (face === 'shock' || face === 'scream') return 'panic';
  if (face === 'worried' || tenseScene) return 'tense';
  return 'calm';
}

const BREATH_SEC: Record<Mood, number> = { calm: 3.8, tense: 2.5, panic: 1.25, asleep: 4.6 };
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Head glance offset in degrees: holds, then turns quickly to a new target (more often when tense). */
export function glance(frame: number, seed: number, mood: Mood, fps = 30): number {
  if (mood === 'asleep') return 0;
  const segF = Math.round(fps * (mood === 'calm' ? 3.4 : mood === 'tense' ? 1.9 : 1.1));
  const seg = Math.floor((frame + seed * 7) / segF), into = (frame + seed * 7) - seg * segF;
  const amp = mood === 'calm' ? 7 : mood === 'tense' ? 11 : 9;
  const target = (s: number) => (Math.abs(hashNoise(s * 3.7 + seed)) < 0.35 ? 0 : hashNoise(s * 5.1 + seed * 2) * amp);
  const turn = Math.min(1, into / (mood === 'calm' ? 9 : 5));
  return target(seg - 1) + (target(seg) - target(seg - 1)) * smooth(turn);
}

/** 0..1 envelope of a flinch that starts at frame k (fast attack, springy release). */
export function flinchEnv(frame: number, k: number): number {
  const d = frame - k;
  if (d < 0 || d > 22) return 0;
  return d < 3 ? d / 3 : Math.exp(-(d - 3) / 5) * (1 + 0.25 * Math.sin((d - 3) * 0.9));
}

export interface LifeOpts { frame: number; seed: number; mood: Mood; knocks?: number[]; moving?: boolean; fps?: number; /** 0..1 scale on the random glances (an eye line toward a focus damps them) */ glanceScale?: number }

export function alive(p: Pose, o: LifeOpts): Pose {
  const fps = o.fps ?? 30, f = o.frame, s = o.seed;
  const lying = Math.abs(((p.rot % 360) + 360) % 360 - 270) < 30 || Math.abs(p.rot + 90) < 30;
  const q: Pose = { ...p, lArm: [...p.lArm], rArm: [...p.rArm], lLeg: [...p.lLeg], rLeg: [...p.rLeg] };
  const per = BREATH_SEC[o.mood] * fps;
  const br = Math.sin((f / per) * Math.PI * 2 + s);
  const depth = o.mood === 'panic' ? 1.6 : o.mood === 'tense' ? 1.2 : 1;
  if (!o.moving) {
    // breathing: chest lifts, shoulders rise, head counter-moves
    q.torso += 0.9 * br * depth; q.head -= 0.6 * br * depth;
    q.lArm[0] -= 1.8 * br * depth; q.rArm[0] += 1.8 * br * depth;
    q.lArm[1] -= 1.2 * br * depth; q.rArm[1] += 1.2 * br * depth;
    if (!lying) {
      q.y -= 0.0035 * Math.max(0, br) * depth;
      // weight shift sway, slow and never in sync between characters
      q.rot += 0.9 * Math.sin((f / (fps * 2.9)) + s * 1.7);
      q.x += 0.004 * Math.sin((f / (fps * 4.1)) + s);
    }
    q.head += glance(f, s, o.mood, fps) * (o.glanceScale ?? 1);
  }
  if (o.mood === 'panic' || o.mood === 'tense') {
    // a smooth shiver (~2.5 Hz, layered sines), never per-frame noise, which reads as stutter
    const amp = o.mood === 'panic' ? 1.6 : 0.6;
    const n = (k: number) => amp * (Math.sin(f * 0.52 + s * 13 + k * 2.1) * 0.65 + Math.sin(f * 0.21 + s * 7 + k * 1.3) * 0.35);
    q.lArm[1] += n(1); q.rArm[1] += n(2); q.head += n(3) * 0.6; q.torso += n(4) * 0.3;
  }
  for (const k of o.knocks ?? []) {
    const e = flinchEnv(f, k);
    if (e <= 0) continue;
    q.torso += 7 * e; q.head += 6 * e; q.y -= 0.012 * e;
    q.rArm = [q.rArm[0] + 26 * e, q.rArm[1] + 70 * e];
    q.lArm = [q.lArm[0] + 12 * e, q.lArm[1] + 40 * e];
  }
  return q;
}

/** Pose-change progress with anticipation (a small pull-back) and a springy overshoot past the target. */
export function poseChangeT(frame: number, at: number, fps = 30, heavy = false): number {
  const d = frame - at, pre = heavy ? 7 : 4;
  if (d < -pre) return 0;
  if (d < 0) return -0.07 * Math.sin(((d + pre) / pre) * Math.PI * 0.5);
  // whole-body moves (getting up, lying down) are slower and heavier than a gesture
  return -0.07 + 1.07 * spring(d, fps, heavy ? { stiffness: 70, damping: 12, mass: 1.2 } : { stiffness: 190, damping: 15 });
}

/** Head tilt (deg) that points the face UP for this rig: negative head angles raise the face (checked in the pose sheet). */
export const LOOK_UP_SIGN = -1;

export interface EyeLineOpts {
  frame: number; seed: number; mood: Mood; fps?: number;
  /** head centre and body facing of the character, in scene px */
  head: [number, number]; facing: 1 | -1;
  /** what the character should look at (door, phone, hatch, monitor...), in scene px */
  focus?: [number, number] | null;
  /** scene-local frames of knocks: the eyes snap to the focus and hold there */
  knocks?: number[];
}
export interface EyeLine { tilt: number; side: 1 | -1; weight: number }

/** Eye-line bias toward a focal object: a steady pull (weight 0.55) that becomes a full, held look for
 *  two seconds after each knock. Returns the extra head tilt and which side the face looks to. */
export function eyeLine(o: EyeLineOpts): EyeLine {
  const fps = o.fps ?? 30;
  if (!o.focus || o.mood === 'asleep') return { tilt: 0, side: o.facing, weight: 0 };
  let w = 0.55;
  for (const k of o.knocks ?? []) {
    const d = o.frame - k;
    if (d < 0) continue;
    // snaps on within ~4 frames, holds for ~2 s, then relaxes back to the steady pull
    const on = d < 4 ? smooth(d / 4) : d < 2 * fps ? 1 : Math.max(0, 1 - (d - 2 * fps) / fps);
    w = Math.max(w, 0.55 + 0.45 * on);
  }
  const dx = o.focus[0] - o.head[0], dy = o.focus[1] - o.head[1];
  // looking behind the body turns the face (the body keeps its facing)
  const side: 1 | -1 = Math.abs(dx) < 24 ? o.facing : dx > 0 ? 1 : -1;
  const elev = (Math.atan2(-dy, Math.max(40, Math.abs(dx))) * 180) / Math.PI; // + = target above the eyes
  const tilt = LOOK_UP_SIGN * Math.max(-28, Math.min(28, elev * 0.6)) * w;
  return { tilt, side: w > 0.5 ? side : o.facing, weight: w };
}
