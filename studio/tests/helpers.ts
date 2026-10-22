import type { TimedWord } from '../src/timing/align.ts';
export function mulberry32(a: number) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export function fakeTiming(spoken: string[], breaks: Record<number, number> = {}, start = 0.25): TimedWord[] {
  let t = start; const out: TimedWord[] = [];
  spoken.forEach((w, i) => { const d = 0.07 * w.length + 0.05; out.push({ w, start: t, end: t + d }); t += d + 0.08 + (breaks[i] ?? 0); });
  return out;
}
