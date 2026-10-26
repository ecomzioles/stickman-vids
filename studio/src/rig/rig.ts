// src/rig/rig.ts -- stickman skeleton and poses (pure TS, unit-tested and visually checked in the gallery).
// Angles: degrees, 0 = pointing DOWN, +90 = pointing RIGHT (+x), 180 = UP, -90 = LEFT. Absolute per segment.
export type V2 = [number, number];
export interface Pose {
  x: number; y: number;        // hip offset in figure-height units (1 = full standing height)
  rot: number;                 // whole-body rotation about the hip, degrees clockwise
  torso: number;               // hip->neck direction (180 = upright)
  head: number;                // head tilt added to torso direction
  lArm: [number, number]; rArm: [number, number];   // [upper, fore]
  lLeg: [number, number]; rLeg: [number, number];   // [thigh, shin]
}

export const L = { torso: 0.32, neck: 0.025, R: 0.105, upper: 0.18, fore: 0.17, thigh: 0.23, shin: 0.23 };
export const LIMB_W = 0.058, TORSO_W = 0.07;
const rad = (d: number) => (d * Math.PI) / 180;
export const dir = (a: number): V2 => [Math.sin(rad(a)), Math.cos(rad(a))];
const add = (p: V2, d: V2, len: number): V2 => [p[0] + d[0] * len, p[1] + d[1] * len];
export const angleOf = (v: V2) => (Math.atan2(v[0], v[1]) * 180) / Math.PI;

export interface Skeleton { hip: V2; neck: V2; headC: V2; headR: number; lElbow: V2; lHand: V2; rElbow: V2; rHand: V2; lKnee: V2; lFoot: V2; rKnee: V2; rFoot: V2; headAngle: number }

export function skeleton(p: Pose): Skeleton {
  const hip: V2 = [0, 0];
  const neck = add(hip, dir(p.torso), L.torso);
  const headAngle = p.torso + p.head;
  const headC = add(neck, dir(headAngle), L.neck + L.R);
  const lElbow = add(neck, dir(p.lArm[0]), L.upper), lHand = add(lElbow, dir(p.lArm[1]), L.fore);
  const rElbow = add(neck, dir(p.rArm[0]), L.upper), rHand = add(rElbow, dir(p.rArm[1]), L.fore);
  const lKnee = add(hip, dir(p.lLeg[0]), L.thigh), lFoot = add(lKnee, dir(p.lLeg[1]), L.shin);
  const rKnee = add(hip, dir(p.rLeg[0]), L.thigh), rFoot = add(rKnee, dir(p.rLeg[1]), L.shin);
  const sk: Skeleton = { hip, neck, headC, headR: L.R, lElbow, lHand, rElbow, rHand, lKnee, lFoot, rKnee, rFoot, headAngle };
  const c = Math.cos(rad(p.rot)), s = Math.sin(rad(p.rot));
  const rot = (q: V2): V2 => [q[0] * c - q[1] * s, q[0] * s + q[1] * c];
  for (const k of Object.keys(sk) as (keyof Skeleton)[]) if (Array.isArray(sk[k])) (sk as any)[k] = rot(sk[k] as V2);
  sk.headAngle += p.rot;
  return sk;
}

const base = (o: Partial<Pose> = {}): Pose => ({ x: 0, y: 0, rot: 0, torso: 180, head: 0, lArm: [-12, -8], rArm: [12, 8], lLeg: [-5, -2], rLeg: [5, 2], ...o });

export const POSES: Record<string, Pose> = {
  stand: base(),
  standHoldPhone: base({ torso: 178, head: 14, rArm: [62, 150], lArm: [-10, -6] }),
  sitUp: base({ torso: 172, head: -4, lArm: [-20, -10], rArm: [40, 120], lLeg: [84, 4], rLeg: [92, 10] }),
  lieAsleep: base({ rot: -90, torso: 180, lArm: [-14, -6], rArm: [20, 10] }),
  crouchHide: base({ y: 0.26, torso: 158, head: 18, lArm: [100, 40], rArm: [92, 30], lLeg: [112, -14], rLeg: [118, -4] }),
  reachForward: base({ torso: 176, rArm: [88, 92], lArm: [-14, -8] }),
  pointUp: base({ torso: 180, rArm: [160, 175], lArm: [-12, -8] }),
  lookUp: base({ torso: 182, head: 26 }),
  grabThroat: base({ torso: 178, rArm: [20, 150], lArm: [-12, -8] }),
  coverMouth: base({ torso: 178, rArm: [40, 165], lArm: [-14, -10] }),
  coverFace: base({ torso: 172, head: 10, lArm: [30, 170], rArm: [50, 175] }),
  armsUp: base({ torso: 180, lArm: [-155, -170], rArm: [155, 170] }),
  hunch: base({ torso: 158, head: 18, lArm: [-10, -4], rArm: [10, 4] }),
  // sitting on a chair or pew: thighs forward, shins straight down
  sit: base({ y: 0.16, torso: 176, head: 2, lArm: [-6, 40], rArm: [8, 46], lLeg: [86, -86], rLeg: [94, -94] }),
  kneel: base({ y: 0.23, torso: 176, head: 6, lLeg: [0, -90], rLeg: [90, 0], lArm: [-8, 10], rArm: [20, 60] }),
};

/** Cycles: phase in [0,1). Returns a full pose (hip bob included). */
export function walkPose(phase: number, run = false): Pose {
  const a = Math.sin(phase * 2 * Math.PI), b = Math.sin(phase * 2 * Math.PI + Math.PI);
  const amp = run ? 42 : 24, kneeBend = run ? 55 : 22, arm = run ? 45 : 20;
  const bend = (ph: number) => Math.max(0, Math.cos(phase * 2 * Math.PI + ph)) * kneeBend;
  const lT = amp * a, rT = amp * b;
  return base({
    y: -Math.abs(Math.sin(phase * 2 * Math.PI)) * (run ? 0.03 : 0.012),
    torso: 180 - (run ? 8 : 2),
    lLeg: [lT, lT - bend(0)], rLeg: [rT, rT - bend(Math.PI)],
    lArm: [arm * b, arm * b + (run ? 55 : 10)], rArm: [arm * a, arm * a + (run ? 55 : 10)],
  });
}

export function lerpPose(a: Pose, b: Pose, t: number): Pose {
  const l = (x: number, y: number) => x + (y - x) * t;
  const ang = (x: number, y: number) => { const d = ((y - x + 540) % 360) - 180; return x + d * t; };
  const pair = (x: [number, number], y: [number, number]): [number, number] => [ang(x[0], y[0]), ang(x[1], y[1])];
  return { x: l(a.x, b.x), y: l(a.y, b.y), rot: ang(a.rot, b.rot), torso: ang(a.torso, b.torso), head: ang(a.head, b.head),
    lArm: pair(a.lArm, b.lArm), rArm: pair(a.rArm, b.rArm), lLeg: pair(a.lLeg, b.lLeg), rLeg: pair(a.rLeg, b.rLeg) };
}

/** Two-bone IK: arm angles [upper, fore] so the hand reaches `to` from shoulder `from` (figure units). */
export function aimArm(from: V2, to: V2, bendSign: 1 | -1 = 1): [number, number] {
  const dx = to[0] - from[0], dy = to[1] - from[1];
  const d = Math.min(Math.hypot(dx, dy), L.upper + L.fore - 1e-4);
  const base = angleOf([dx, dy]);
  const cosA = (L.upper ** 2 + d ** 2 - L.fore ** 2) / (2 * L.upper * d);
  const A = (Math.acos(Math.max(-1, Math.min(1, cosA))) * 180) / Math.PI;
  const upper = base + bendSign * A;
  const elbow = add(from, dir(upper), L.upper);
  const fore = angleOf([from[0] + dx * (d / Math.hypot(dx, dy) || 1) - elbow[0], from[1] + dy * (d / Math.hypot(dx, dy) || 1) - elbow[1]]);
  return [upper, fore];
}

export function poseByName(name: string, frame = 0, speedFrames?: number): Pose {
  if (name === 'walk') return walkPose(((frame / (speedFrames ?? 28)) % 1 + 1) % 1);
  if (name === 'run') return walkPose(((frame / (speedFrames ?? 16)) % 1 + 1) % 1, true);
  return POSES[name] ?? POSES.stand;
}
