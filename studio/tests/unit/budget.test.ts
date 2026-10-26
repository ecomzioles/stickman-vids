import { test, expect } from 'vitest';
import { BUDGETS, checkBudget, totalScale } from '../../src/camera/budget.ts';
import { EASE, lerp, progress } from '../../src/motion/motion.ts';

const fps = 30;
// how the CURRENT renderer composes zoom (numbers read from the repo): CAMS.pushIn 1.00->1.30, beat framing up to 1.5, punch +6%
function oldShot(sec: number) {
  const n = Math.round(sec * fps); const tr: number[] = [];
  for (let f = 0; f < n; f++) {
    const cam = lerp(1.0, 1.30, EASE.inOutCubic(progress(f, 0, n)));
    const beat = Math.floor(f / (2.8 * fps));                       // a new beat every ~2.8 s
    const framing = beat === 0 ? 1 : [1.28, 1.5, 1.18, 1.42][beat % 4];
    const since = f - beat * 2.8 * fps; const punch = 1 + 0.06 * (1 - EASE.outCubic(Math.min(1, since / 8)));
    tr.push(totalScale(cam, framing, punch, 1));
  }
  return tr;
}
test('the old zoom stack reaches about 2x and breaks every budget', () => {
  const tr = oldShot(12);
  expect(Math.max(...tr)).toBeGreaterThan(1.9);
  for (const b of Object.values(BUDGETS)) expect(checkBudget(tr, fps, b).length).toBeGreaterThan(0);
});
test('a calm shot (one slow 4 percent push, cuts between sizes) is inside the standard budget', () => {
  const tr: number[] = [];
  for (let f = 0; f < 12 * fps; f++) {
    const cam = lerp(1.0, 1.04, EASE.inOutQuad(progress(f, 0, 12 * fps)));
    const size = f < 4 * fps ? 1.0 : f < 8 * fps ? 1.05 : 1.0;      // cut, not zoom: instant change between fixed sizes
    tr.push(cam * size);
  }
  // an instant cut is a discontinuity of 5 percent: allowed because it is a CUT. Cuts are excluded from the rate check by design,
  // so the checker is run per continuous take.
  const takes = [tr.slice(0, 4 * fps), tr.slice(4 * fps, 8 * fps), tr.slice(8 * fps)];
  for (const t of takes) expect(checkBudget(t, fps, BUDGETS.standard)).toEqual([]);
});
test('one smooth emphasis push inside the limits passes; a long hard hold fails', () => {
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const ok: number[] = [];
  for (let f = 0; f < 20 * fps; f++) {
    const t = f / fps;                                  // 1.04 rest; up to 1.09 over 1 s at t=8, hold 1 s, back over 1 s
    ok.push(t < 8 ? 1.04 : t < 9 ? 1.04 + 0.05 * smooth(t - 8) : t < 10 ? 1.09 : t < 11 ? 1.09 - 0.05 * smooth(t - 10) : 1.04);
  }
  expect(checkBudget(ok, fps, BUDGETS.standard)).toEqual([]);
  const bad: number[] = []; for (let f = 0; f < 20 * fps; f++) bad.push(f > 2 * fps && f < 9 * fps ? 1.12 : 1.0);
  expect(checkBudget(bad, fps, BUDGETS.standard).length).toBeGreaterThan(0);
});
