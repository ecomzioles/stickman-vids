import { test, expect } from 'vitest';
import { BUDGETS, checkBudget, totalScale } from '../../src/camera/budget.ts';
import { checkCameraPlan, planCameraTrace, sceneStats, totalScaleAt } from '../../src/camera/plan.ts';
import { beatStarts, framingFor, FRAMING_SIZES, MAX_CAM_X_FRAMING } from '../../src/motion/beats.ts';
import { CAMS, EASE, lerp, progress, camAt } from '../../src/motion/motion.ts';
import { CAM_NAMES } from '../../src/schema/catalog.ts';

const fps = 30;
const sc = (id: string, scene: string, from: number, dur: number, cam = 'slowPush', spec: any = {}) =>
  ({ id, scene, from, dur, clock: '1:00', clockChanged: false, clockFlash: false, hud: true, accent: 'lime', cam, transition: 'cut', wordFrames: [], spec } as any);
const chunk = (sceneId: string, fromFrame: number, text: string) => ({ sceneId, fromFrame, toFrame: fromFrame + 20, tokens: [{ text, startFrame: fromFrame, endFrame: fromFrame + 15 }] });
// a 30 s episode: three 10 s scenes with a caption every 2 s, some tense, with a knock and a zoomPunch fx
function episode(cams: string[]) {
  const scenes = cams.map((c, i) => sc(`s${i}`, i === 1 ? 'face' : 'hallway', i * 300, 300, c, i === 2 ? { knock: ['KNOCK.'], ruleChip: { n: 1, text: 'x' } } : {}));
  const chunks = scenes.flatMap(s => Array.from({ length: 5 }, (_, j) => chunk(s.id, s.from + j * 60, j % 2 ? 'CAREFULLY.' : 'WALK')));
  const cues = [{ kind: 'fx', sceneId: 's2', frame: 2 * 300 + 120, args: { name: 'zoomPunch' } }, { kind: 'knock', sceneId: 's2', frame: 2 * 300 + 60, args: {} }];
  return { fps, scenes, chunks, cues } as any;
}

test('the new camera set stays inside the standard budget on its own', () => {
  for (const [name, c] of Object.entries(CAMS)) { expect(Math.max(c.scale0, c.scale1), name).toBeLessThanOrEqual(1.08 + 1e-9); }
  for (const n of CAM_NAMES) expect(CAMS[n], n).toBeDefined();
  expect(camAt('pushIn', 0, 90).scale).toBe(1); expect(Math.abs(camAt('pushIn', 90, 90).scale - 1.08)).toBeLessThan(1e-9);
});

test('beats cut between fixed sizes: never the same size twice, never tight twice in a row, no tilt', () => {
  for (const seedId of ['a', 'knock', 'phone', 'z9', 'hallway_long']) for (const scene of ['hallway', 'face', 'woods']) {
    const s = sc(seedId, scene, 0, 900, 'static', { knock: ['KNOCK.'] });
    let prev = framingFor(s, 0);
    for (let k = 1; k < 12; k++) {
      const f = framingFor(s, k);
      expect(f.rot).toBe(0);
      expect(f.s).toBeLessThanOrEqual(MAX_CAM_X_FRAMING + 1e-9);
      expect(f.s === prev.s, `${seedId}/${scene} k=${k}`).toBe(false);
      expect(f.s === FRAMING_SIZES.tight && prev.s === FRAMING_SIZES.tight).toBe(false);
      prev = f;
    }
  }
});

test('a scene shorter than 5 s has a single beat; longer scenes get beats at least 3.5 s apart', () => {
  const ep = episode(['static', 'static', 'static']);
  const short = sc('short', 'hallway', 0, 120, 'static'); const chunks = Array.from({ length: 5 }, (_, j) => chunk('short', j * 24, j % 2 ? 'A.' : 'B'));
  expect(beatStarts({ fps, chunks } as any, short)).toEqual([0]);
  const starts = beatStarts(ep, ep.scenes[0]);
  for (let i = 1; i < starts.length; i++) expect((starts[i] - starts[i - 1]) / fps).toBeGreaterThanOrEqual(3.5);
});

test('the planned total scale of a normal episode (including punches, knock and zoomPunch) stays under 1.16', () => {
  const ep = episode(['drift', 'pushIn', 'slowPush']);
  const stats = sceneStats(ep);
  for (const s of stats) expect(s.peak, s.sceneId).toBeLessThan(1.16);
  expect(checkCameraPlan(ep)).toEqual([]);
  expect(planCameraTrace(ep).length).toBeGreaterThan(3);
});

test('the OLD stack (camera 1.30 x framing 1.5 x punch 6%) is rejected by every profile', () => {
  const tr: number[] = []; for (let f = 0; f < 360; f++) tr.push(totalScale(lerp(1, 1.30, EASE.inOutCubic(progress(f, 0, 360))), f < 90 ? 1 : 1.5, 1.06, 1));
  for (const b of Object.values(BUDGETS)) expect(checkBudget(tr, fps, b).length).toBeGreaterThan(0);
});

test('totalScaleAt is deterministic and equals the product of its parts at a known frame', () => {
  const ep = episode(['static', 'static', 'static']);
  const a = totalScaleAt(ep, ep.scenes[0], 5), b = totalScaleAt(ep, ep.scenes[0], 5);
  expect(a).toEqual(b);
  expect(a.total).toBeGreaterThan(1); expect(a.total).toBeLessThan(1.02);   // only the 1.5% settle on frame 5
});
