// src/camera/budget.ts (dependency-free; tested). The camera budget: one number says how much the picture may
// magnify in total, and a pure checker proves a planned shot sequence stays inside it BEFORE anything renders.
export interface Budget {
  maxScale: number;          // hard ceiling on the TOTAL magnification (camera move x beat framing x punch x fx), any frame
  restScale: number;         // ceiling for ordinary (non-emphasis) frames
  maxScalePerSec: number;    // ceiling on how fast the magnification may change (1/s)
  emphasisPerMinute: number; // how many frames-ranges may exceed restScale per minute
  maxEmphasisSec: number;    // longest stretch above restScale
  zoomEventsPer10s: number;  // number of distinct scale changes bigger than eventDelta in any 10 s window
  eventDelta: number;
}
export const BUDGETS = {
  calm:     { maxScale: 1.10, restScale: 1.06, maxScalePerSec: 0.05, emphasisPerMinute: 1, maxEmphasisSec: 2.0, zoomEventsPer10s: 1, eventDelta: 0.02 },
  standard: { maxScale: 1.16, restScale: 1.08, maxScalePerSec: 0.08, emphasisPerMinute: 2, maxEmphasisSec: 2.5, zoomEventsPer10s: 2, eventDelta: 0.02 },
  intense:  { maxScale: 1.24, restScale: 1.12, maxScalePerSec: 0.14, emphasisPerMinute: 4, maxEmphasisSec: 3.0, zoomEventsPer10s: 3, eventDelta: 0.02 },
} as const satisfies Record<string, Budget>;

/** One sample per frame of the TOTAL scale. */
export type Trace = number[];

export interface Violation { rule: string; frame: number; value: number; limit: number }

export function checkBudget(trace: Trace, fps: number, b: Budget): Violation[] {
  const v: Violation[] = [];
  let run = 0, runStart = 0, emphasis = 0;
  for (let f = 0; f < trace.length; f++) {
    const s = trace[f];
    if (s > b.maxScale + 1e-9) v.push({ rule: 'maxScale', frame: f, value: s, limit: b.maxScale });
    if (f > 0) {
      const rate = Math.abs(s - trace[f - 1]) * fps;
      if (rate > b.maxScalePerSec + 1e-9) v.push({ rule: 'rate', frame: f, value: rate, limit: b.maxScalePerSec });
    }
    if (s > b.restScale + 1e-9) { if (run === 0) { runStart = f; emphasis++; } run++; if (run / fps > b.maxEmphasisSec + 1e-9) v.push({ rule: 'emphasisLength', frame: f, value: run / fps, limit: b.maxEmphasisSec }); }
    else run = 0;
  }
  const minutes = Math.max(trace.length / fps / 60, 1 / 60);
  if (emphasis / minutes > b.emphasisPerMinute + 1e-9 && emphasis > b.emphasisPerMinute) v.push({ rule: 'emphasisCount', frame: runStart, value: emphasis / minutes, limit: b.emphasisPerMinute });
  // zoom events: a contiguous period of movement (|delta over 0.5 s| > eventDelta, gaps up to 0.5 s merged) is ONE event
  const w = Math.round(fps / 2); const starts: number[] = []; let inMove = false, quiet = 0;
  for (let f = w; f < trace.length; f++) {
    const moving = Math.abs(trace[f] - trace[f - w]) > b.eventDelta;
    if (moving) { if (!inMove) starts.push(f); inMove = true; quiet = 0; } else if (inMove && ++quiet > w) inMove = false;
  }
  const win = 10 * fps;
  for (let i = 0; i < starts.length; i++) { const n = starts.filter(x => x >= starts[i] && x < starts[i] + win).length; if (n > b.zoomEventsPer10s) { v.push({ rule: 'zoomEvents', frame: starts[i], value: n, limit: b.zoomEventsPer10s }); break; } }
  return v;
}

/** Compose the contributions exactly as the renderer multiplies them. */
export const totalScale = (cam: number, framing: number, punch: number, fx: number) => cam * framing * punch * fx;

/** New framing rule: a beat never changes the magnification by a continuous zoom; it CUTS between fixed sizes. */
export const FRAMING_SIZES = { wide: 1.0, medium: 1.05, tight: 1.10 } as const;
