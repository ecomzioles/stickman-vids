import type { Timeline, TimelineScene, Cue } from '../timing/timeline.ts';

export interface SceneCtx {
  sc: TimelineScene; tl: Timeline;
  /** frame inside the scene (0..dur-1); may exceed dur-1 while the scene is the poll/teaser backdrop */
  local: number; dur: number; p: number; fps: number;
  cues: Cue[];
  params: Record<string, any>;
  /** local frame of the k-th spoken word */
  word: (k: number) => number;
  /** local frame for an anchor string (start, end, w<k>, t<sec>) */
  anchor: (at: string | undefined, fallback?: number) => number;
  /** local frames of cues of a kind (optionally filtered by fx name) */
  cueFrames: (kind: string, name?: string) => number[];
  /** true when rendered as a frozen backdrop for poll/teaser */
  backdrop?: boolean;
}

export function makeCtx(tl: Timeline, sc: TimelineScene, frame: number, backdrop = false): SceneCtx {
  const local = frame - sc.from;
  const cues = tl.cues.filter(c => c.sceneId === sc.id);
  const word = (k: number) => (sc.wordFrames[Math.max(0, Math.min(sc.wordFrames.length - 1, k))] ?? sc.from) - sc.from;
  const anchor = (at: string | undefined, fallback = 0) => {
    if (!at) return fallback;
    if (at === 'start') return 0;
    if (at === 'end') return sc.dur - 1;
    const w = /^w(\d+)$/.exec(at); if (w) return word(+w[1]);
    const t = /^t(\d+(?:\.\d+)?)$/.exec(at); if (t) return Math.min(sc.dur - 1, Math.round(+t[1] * tl.fps));
    return fallback;
  };
  return {
    sc, tl, local, dur: sc.dur, p: Math.max(0, Math.min(1, local / Math.max(1, sc.dur))), fps: tl.fps,
    cues, params: (sc.spec.params ?? {}) as Record<string, any>, word, anchor,
    cueFrames: (kind, name) => cues.filter(c => c.kind === kind && (!name || c.args.name === name)).map(c => c.frame - sc.from),
    backdrop,
  };
}

/** 0 before f, ramps to 1 over n frames. */
export const ramp = (local: number, f: number, n: number) => Math.max(0, Math.min(1, (local - f) / Math.max(1, n)));
