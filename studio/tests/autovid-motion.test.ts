import { describe, expect, it } from 'vitest';
import { STILL, easeInOutCubic, jitter, parseCamera, stillTransform, type StillMotionInput, type StillTransform } from '../src/autovid/motion.ts';

const W = 1080, H = 1920, FPS = 30;
const at = (camera: string, frame: number, frames = 30, extra: Partial<StillMotionInput> = {}) =>
  stillTransform({ camera, n: 3, frame, frames, fps: FPS, width: W, height: H, ...extra });

/** True when the transformed frame-sized image still covers the whole frame (CSS: translate · rotate · scale about origin). */
function covers(t: StillTransform): boolean {
  const ox = t.originX * W, oy = t.originY * H;
  const r = (t.rotate * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  // inverse-map each frame corner into image space; it must land inside [0,W]×[0,H]
  for (const [x, y] of [[0, 0], [W, 0], [0, H], [W, H]]) {
    const dx = x - t.tx - ox, dy = y - t.ty - oy;
    const ux = (c * dx + s * dy) / t.scale + ox, uy = (-s * dx + c * dy) / t.scale + oy;
    if (ux < -1e-6 || ux > W + 1e-6 || uy < -1e-6 || uy > H + 1e-6) return false;
  }
  return true;
}

describe('parseCamera', () => {
  it('maps camera words, old and new', () => {
    const m = (c: string) => parseCamera(c).move;
    expect(m('push-in')).toBe('push-in');
    expect(m('slow push-in')).toBe('push-in');
    expect(parseCamera('slow push-in').slow).toBe(true);
    expect(m('pull-out')).toBe('pull-out');
    expect(m('pan-left')).toBe('pan-left');
    expect(m('pan-right')).toBe('pan-right');
    expect(m('track')).toBe('pan-right');
    expect(m('tilt-up')).toBe('tilt-up');
    expect(m('tilt')).toBe('tilt-up');
    expect(m('tilt-down')).toBe('tilt-down');
    expect(m('whip')).toBe('whip');
    expect(m('whip pan')).toBe('whip');
    expect(m('shake')).toBe('shake');
    expect(m('orbit')).toBe('orbit');
    expect(m('static')).toBe('static');
    expect(m('static then push')).toBe('push-in');
    expect(m('')).toBe('push-in');
  });
});

describe('stillTransform', () => {
  const cams = ['push-in', 'slow push-in', 'pull-out', 'pan-left', 'pan-right', 'track', 'tilt-up', 'tilt-down', 'whip', 'shake', 'orbit', 'static'];
  it('never shows the image edges, for any move, size, sfx and frame', () => {
    for (const camera of cams) for (const size of ['ECU', 'CU', 'MS', 'WS', 'INSERT']) for (const sfx of [false, true]) for (const n of [1, 2, 7]) {
      for (let f = 0; f < 40; f++) {
        const t = at(camera, f, 40, { size, sfx, n });
        expect(covers(t), `${camera} ${size} sfx=${sfx} n=${n} f=${f}`).toBe(true);
      }
    }
  });
  it('push-in goes 1.0 → 1.12 (on top of the overscale) toward the upper third; pull-out reverses', () => {
    expect(at('push-in', 0).scale).toBeCloseTo(STILL.overscale, 6);
    expect(at('push-in', 29).scale).toBeCloseTo(STILL.overscale * 1.12, 6);
    expect(at('push-in', 0).originY).toBeCloseTo(STILL.faceY, 6);
    expect(at('pull-out', 0).scale).toBeCloseTo(STILL.overscale * 1.12, 6);
    expect(at('pull-out', 29).scale).toBeCloseTo(STILL.overscale, 6);
  });
  it('eases in and out (slow at both ends, fastest mid-shot)', () => {
    const d = (f: number) => at('push-in', f + 1).scale - at('push-in', f).scale;
    expect(d(14)).toBeGreaterThan(d(0) * 5);
    expect(d(14)).toBeGreaterThan(d(28) * 5);
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5, 9);
  });
  it('pans and tilts travel across the overscan in the right direction', () => {
    expect(at('pan-right', 0).tx).toBeGreaterThan(50);
    expect(at('pan-right', 29).tx).toBeLessThan(-50);
    expect(at('pan-left', 0).tx).toBeLessThan(-50);
    expect(at('pan-left', 29).tx).toBeGreaterThan(50);
    expect(at('tilt-up', 0).ty).toBeLessThan(-100);
    expect(at('tilt-up', 29).ty).toBeGreaterThan(100);
    expect(at('tilt-down', 0).ty).toBeGreaterThan(100);
    expect(at('tilt-down', 29).ty).toBeLessThan(-100);
  });
  it('whip slides in with a horizontal blur over 0.2 s, then settles', () => {
    const a = at('whip', 0), b = at('whip', 6), c = at('whip', 20);
    expect(Math.abs(a.tx)).toBeGreaterThan(60);
    expect(a.blurX).toBeGreaterThan(30);
    expect(b.tx).toBeCloseTo(0, 6);
    expect(b.blurX).toBe(0);
    expect(c.blurX).toBe(0);
    expect(c.scale).toBeGreaterThan(STILL.overscale);
  });
  it('shake jitters deterministically for 0.4 s, then only pushes', () => {
    const a = at('shake', 3, 30, { n: 5 }), a2 = at('shake', 3, 30, { n: 5 }), other = at('shake', 3, 30, { n: 6 });
    expect(a).toEqual(a2);
    expect(a.tx).not.toBeCloseTo(other.tx, 3);
    expect(Math.hypot(at('shake', 1).tx, at('shake', 1).ty)).toBeGreaterThan(1);
    expect(at('shake', 13).tx).toBe(0);
    expect(at('shake', 29).scale).toBeCloseTo(STILL.overscale * STILL.shake.zoom, 6);
    expect(Math.abs(jitter(1, 1))).toBeLessThanOrEqual(1);
  });
  it('static still drifts 1.0 → 1.03 so it is never frozen', () => {
    expect(at('static', 0).scale).toBeCloseTo(STILL.overscale, 6);
    expect(at('static', 29).scale).toBeCloseTo(STILL.overscale * 1.03, 6);
    for (let f = 1; f < 29; f++) expect(at('static', f).scale).toBeGreaterThan(at('static', f - 1).scale);
  });
  it('breathes (±0.4 %) on ECU / CU only', () => {
    const f = 16; // ~quarter period of 2.2 s
    expect(at('static', f, 60, { size: 'ECU' }).scale / at('static', f, 60, { size: 'MS' }).scale).toBeCloseTo(1 + 0.004 * Math.sin((2 * Math.PI * f / 30) / 2.2), 6);
    expect(at('static', f, 60, { size: 'CU' }).scale).not.toBe(at('static', f, 60).scale);
  });
  it('pops 1.0 → 1.05 → 1.0 over the first 3 frames of a shot with sfx', () => {
    const r = (f: number) => at('static', f, 60, { sfx: true }).scale / at('static', f, 60).scale;
    expect(r(0)).toBeCloseTo(1, 9);
    expect(r(1)).toBeCloseTo(1.05, 9);
    expect(r(2)).toBeCloseTo(1.025, 9);
    expect(r(3)).toBeCloseTo(1, 9);
  });
  it('orbit pushes and rotates slightly', () => {
    const t = at('orbit', 29);
    expect(Math.abs(t.rotate)).toBeCloseTo(STILL.orbit.degrees, 6);
    expect(t.scale).toBeCloseTo(STILL.overscale * STILL.orbit.zoom, 6);
  });
});
