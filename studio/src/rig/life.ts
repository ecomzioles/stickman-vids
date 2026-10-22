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

export interface LifeOpts { frame: number; seed: number; mood: Mood; knocks?: number[]; moving?: boolean; fps?: number }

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
    q.head += glance(f, s, o.mood, fps);
  }
  if (o.mood === 'panic' || o.mood === 'tense') {
    const amp = o.mood === 'panic' ? 2.4 : 0.9;
    const n = (k: number) => hashNoise(f * 1.9 + s * 13 + k) * amp;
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
