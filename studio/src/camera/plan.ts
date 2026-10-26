// src/camera/plan.ts -- evaluates, for every frame of an episode, exactly what the renderer will multiply, and
// splits it into continuous takes (a take ends at a scene boundary or where a beat cuts to a different size).
// Pure: runs in milliseconds with no rendering, so a violation is caught before a 15-minute render.
import type { Timeline, TimelineScene } from '../timing/timeline.ts';
import { beatStarts, framingFor } from '../motion/beats.ts';
import { camMove, fxScale, beatPunch } from './factors.ts';
import { checkBudget, BUDGETS, type Budget, type Violation } from './budget.ts';

/** `trace` = TOTAL scale (what the viewer sees); `move` = camera x framing only (the deliberate zoom, without impact punches). */
export interface Take { sceneId: string; startFrame: number; trace: number[]; move: number[] }
export const MAX_IMPACT = 0.05;   // knock / zoomPunch / settle / beat punches may add at most 5% on top of the camera move
export interface SceneStats { sceneId: string; peak: number; cuts: number }

/** Total scale at an absolute frame inside a scene (what Episode.tsx + Camera.tsx + FxLayer.tsx apply together). */
export function totalScaleAt(tl: Pick<Timeline, 'chunks' | 'fps' | 'cues'>, sc: TimelineScene, frame: number): { total: number; move: number; beat: number } {
  const starts = beatStarts(tl, sc);
  let k = 0; for (let i = 0; i < starts.length; i++) if (frame >= starts[i]) k = i;
  const f = framingFor(sc, k);
  const framing = k === 0 ? 1 : f.s;
  const punch = k === 0 ? 1 : beatPunch(f.s, frame - starts[k]);
  const local = frame - sc.from;
  const cues = tl.cues.filter(c => c.sceneId === sc.id);
  const zp = cues.filter(c => c.kind === 'fx' && c.args.name === 'zoomPunch').map(c => c.frame - sc.from);
  const kn = cues.filter(c => c.kind === 'knock').map(c => c.frame - sc.from);
  const cam = camMove(sc.cam, local, sc.dur).scale;
  const move = cam * framing;
  return { total: move * punch * fxScale(local, false, zp, kn), move, beat: k };
}

export function planCameraTrace(tl: Pick<Timeline, 'chunks' | 'fps' | 'cues' | 'scenes'>): Take[] {
  const takes: Take[] = [];
  for (const sc of tl.scenes) {
    let cur: Take | null = null; let lastBeat = -1; let lastSize = -1;
    for (let fr = sc.from; fr < sc.from + sc.dur; fr++) {
      const { total, move, beat } = totalScaleAt(tl, sc, fr);
      const size = beat === 0 ? 1 : framingFor(sc, beat).s;
      if (!cur || (beat !== lastBeat && size !== lastSize)) { cur = { sceneId: sc.id, startFrame: fr, trace: [], move: [] }; takes.push(cur); }
      cur.trace.push(total); cur.move.push(move); lastBeat = beat; lastSize = size;
    }
  }
  return takes;
}

export function checkCameraPlan(tl: Pick<Timeline, 'chunks' | 'fps' | 'cues' | 'scenes'>, budget: Budget = BUDGETS.standard): Violation[] {
  const out: Violation[] = [];
  for (const t of planCameraTrace(tl)) {
    // the deliberate camera move obeys every rule (rate, emphasis, events); the total obeys the ceiling; impacts obey their own small cap
    for (const v of checkBudget(t.move, tl.fps, budget)) out.push({ ...v, frame: v.frame + t.startFrame });
    t.trace.forEach((s, i) => {
      if (s > budget.maxScale + 1e-9) out.push({ rule: 'maxScaleTotal', frame: t.startFrame + i, value: s, limit: budget.maxScale });
      if (s / t.move[i] - 1 > MAX_IMPACT + 1e-9) out.push({ rule: 'impact', frame: t.startFrame + i, value: s / t.move[i] - 1, limit: MAX_IMPACT });
    });
  }
  return out;
}

export function sceneStats(tl: Pick<Timeline, 'chunks' | 'fps' | 'cues' | 'scenes'>): SceneStats[] {
  const takes = planCameraTrace(tl);
  return tl.scenes.map(sc => { const ts = takes.filter(t => t.sceneId === sc.id); return { sceneId: sc.id, peak: Math.max(...ts.flatMap(t => t.trace)), cuts: Math.max(0, ts.length - 1) }; });
}
