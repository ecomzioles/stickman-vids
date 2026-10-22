import { describe, it, expect } from 'vitest';
import { alive, glance, flinchEnv, poseChangeT, moodFor } from '../../src/rig/life.ts';
import { POSES } from '../../src/rig/rig.ts';
import { LOOKS, LOOK_NAMES, nextLook, gradeTables, lookOf } from '../../src/design/looks.ts';

describe('procedural acting', () => {
  it('is deterministic and stays close to the held pose', () => {
    const a = alive(POSES.stand, { frame: 40, seed: 2, mood: 'calm' });
    const b = alive(POSES.stand, { frame: 40, seed: 2, mood: 'calm' });
    expect(a).toEqual(b);
    expect(Math.abs(a.torso - 180)).toBeLessThan(3);
    expect(Math.abs(a.head)).toBeLessThan(10);
  });
  it('breathes (the pose changes over time)', () => {
    const f = [0, 20, 40, 60].map(frame => alive(POSES.stand, { frame, seed: 1, mood: 'calm' }).torso);
    expect(new Set(f.map(x => x.toFixed(3))).size).toBeGreaterThan(1);
  });
  it('flinches right after a knock and settles', () => {
    expect(flinchEnv(10, 10)).toBe(0);
    expect(flinchEnv(13, 10)).toBeCloseTo(1, 5);
    expect(flinchEnv(40, 10)).toBe(0);
    const hit = alive(POSES.stand, { frame: 13, seed: 0, mood: 'tense', knocks: [10] });
    const calm = alive(POSES.stand, { frame: 13, seed: 0, mood: 'tense', knocks: [] });
    expect(hit.torso - calm.torso).toBeGreaterThan(5);
  });
  it('anticipates then overshoots a pose change', () => {
    expect(poseChangeT(0, 10)).toBe(0);
    expect(poseChangeT(9, 10)).toBeLessThan(0);
    const peak = Math.max(...Array.from({ length: 30 }, (_, i) => poseChangeT(10 + i, 10)));
    expect(peak).toBeGreaterThan(1);
    expect(poseChangeT(80, 10)).toBeCloseTo(1, 2);
  });
  it('glances stay small and asleep never glances', () => {
    for (let f = 0; f < 300; f += 7) expect(Math.abs(glance(f, 3, 'tense'))).toBeLessThanOrEqual(11);
    expect(glance(50, 1, 'asleep')).toBe(0);
    expect(moodFor('shock', false)).toBe('panic');
    expect(moodFor(undefined, true)).toBe('tense');
  });
});

describe('looks', () => {
  it('every look is complete and grade tables are valid', () => {
    for (const n of LOOK_NAMES) {
      const l = LOOKS[n];
      expect(l.name).toBe(n);
      if (l.grade) for (const v of Object.values(gradeTables(l.grade))) expect(v.split(' ').map(Number).every(x => x >= 0 && x <= 1)).toBe(true);
    }
    expect(lookOf('nope').name).toBe('midnight');
  });
  it('a new story never reuses the current look and avoids recent ones', () => {
    expect(nextLook(['midnight'])).not.toBe('midnight');
    const recent = ['crimson', 'sodium', 'ice', 'toxic'];
    expect(recent).not.toContain(nextLook(recent));
    expect(nextLook(['noir'], 'vhs')).toBe('vhs');
  });
});
