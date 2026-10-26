import { test, expect } from 'vitest';
import { EASE, spring, SPRINGS, shake, camAt, tween, transitionAt, TRANSITION_FRAMES, progress } from '../../src/motion/motion.ts';

test('every easing maps 0->0 and 1->1', () => {
  for (const [, fn] of Object.entries(EASE)) { expect(Math.abs(fn(0))).toBeLessThan(1e-9); expect(Math.abs(fn(1) - 1)).toBeLessThan(1e-9); }
});
test('springs settle to 1; pop overshoots, snap barely', () => {
  const peak = (c: any) => Math.max(...Array.from({ length: 60 }, (_, f) => spring(f, 30, c)));
  expect(spring(0, 30)).toBe(0);
  for (const c of Object.values(SPRINGS)) expect(Math.abs(spring(90, 30, c) - 1)).toBeLessThan(0.01);
  expect(peak(SPRINGS.pop) > 1.02 && peak(SPRINGS.pop) < 1.3).toBe(true);
  expect(peak(SPRINGS.snap)).toBeLessThan(1.05);
});
test('shake is deterministic and decays to zero', () => {
  expect(shake(5, 20, 12, 3)).toEqual(shake(5, 20, 12, 3));
  const s = shake(12, 20, 12); expect(Math.abs(s.x) === 0 && Math.abs(s.y) === 0).toBe(true);
});
test('camera moves hit their end values', () => {
  const a = camAt('pushIn', 0, 90), b = camAt('pushIn', 90, 90);
  expect(a.scale).toBe(1); expect(Math.abs(b.scale - 1.08)).toBeLessThan(1e-9);   // V10 budget: pushIn ends at 1.08 (was 1.30)
  expect(camAt('nonsense', 0, 10).scale).toBe(1);
});
test('tween/progress clamp', () => { expect(tween(-5, 0, 10, 3, 7)).toBe(3); expect(tween(50, 0, 10, 3, 7)).toBe(7); expect(progress(5, 0, 0)).toBe(1); });
test('transitions are complete at their last frame', () => {
  for (const k of ['fade', 'dip', 'whip'] as const) { const t = transitionAt(k, TRANSITION_FRAMES[k]); expect(t.inOpacity).toBe(1); expect(t.outOpacity).toBeLessThan(1e-9); expect(t.inX).toBe(0); }
  expect(transitionAt('cut', 0).inOpacity).toBe(1);
});
