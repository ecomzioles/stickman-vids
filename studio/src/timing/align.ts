// src/timing/align.ts  (dependency-free; tested)
// Aligns the SCRIPT's spoken words to whatever a provider/ASR returned, tolerating extra, missing,
// merged or split words. Output has exactly one timing per script word, always monotonic.
import { numberToWords, timeToWords } from '../text/spoken.ts';

export interface TimedWord { w: string; start: number; end: number }
export interface AlignResult { words: TimedWord[]; matchRate: number; interpolated: number; lowConfidence: boolean }

const norm = (w: string) => w.toLowerCase().replace(/[^a-z0-9]/g, '');

function lev(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

/** Expand digits/times and hyphenated words in provider output into spoken words, splitting time evenly. */
export function expandHyp(h: TimedWord[]): TimedWord[] {
  const out: TimedWord[] = [];
  for (const t of h) {
    let parts: string[] | null = null;
    const time = /^(\d{1,2}):(\d{2})$/.exec(t.w.trim());
    if (time) parts = timeToWords(+time[1], +time[2]);
    else if (/^\d{1,4}$/.test(t.w.trim())) parts = numberToWords(+t.w.trim());
    else if (/[-‐-―]/.test(t.w)) parts = t.w.split(/[-‐-―]+/).filter(Boolean);
    if (!parts || parts.length <= 1) { out.push({ w: parts?.[0] ?? t.w, start: t.start, end: t.end }); continue; }
    const step = (t.end - t.start) / parts.length;
    parts.forEach((p, i) => out.push({ w: p, start: t.start + i * step, end: t.start + (i + 1) * step }));
  }
  return out;
}

export function alignWords(script: string[], hypIn: TimedWord[]): AlignResult {
  const hyp = expandHyp(hypIn).filter(h => norm(h.w).length > 0);
  const S = script.map(norm), H = hyp.map(h => norm(h.w));
  const n = S.length, m = H.length;
  const MATCH = 3, NEAR = 1, MIS = -2, GAP = -1;
  const score = (a: string, b: string) => {
    if (a === b) return MATCH;
    const d = lev(a, b);
    return d / Math.max(a.length, b.length) <= 0.34 ? NEAR : MIS;
  };
  const D: Int32Array[] = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = 1; i <= n; i++) D[i][0] = i * GAP;
  for (let j = 1; j <= m; j++) D[0][j] = j * GAP;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
    D[i][j] = Math.max(D[i - 1][j - 1] + score(S[i - 1], H[j - 1]), D[i - 1][j] + GAP, D[i][j - 1] + GAP);
  }
  const matched: (number | null)[] = new Array(n).fill(null);
  let i = n, j = m;
  while (i > 0 && j > 0) {
    const sc = score(S[i - 1], H[j - 1]);
    if (D[i][j] === D[i - 1][j - 1] + sc) { if (sc > 0) matched[i - 1] = j - 1; i--; j--; }
    else if (D[i][j] === D[i - 1][j] + GAP) i--;
    else j--;
  }
  const out: TimedWord[] = script.map(w => ({ w, start: NaN, end: NaN }));
  let hit = 0;
  matched.forEach((hj, k) => { if (hj !== null) { out[k].start = hyp[hj].start; out[k].end = hyp[hj].end; hit++; } });
  const lastEnd = hyp.length ? hyp[hyp.length - 1].end : 0;
  let interpolated = 0;
  let k = 0;
  while (k < n) {
    if (!Number.isNaN(out[k].start)) { k++; continue; }
    let e = k; while (e < n && Number.isNaN(out[e].start)) e++;
    const prevEnd = k > 0 ? out[k - 1].end : 0;
    const nextStart = e < n ? out[e].start : Math.max(lastEnd, prevEnd + 0.25 * (e - k));
    const span = Math.max(nextStart - prevEnd, 0.12 * (e - k));
    const weights = script.slice(k, e).map(w => Math.max(2, w.length));
    const tot = weights.reduce((a, b) => a + b, 0);
    let t = prevEnd;
    for (let q = k; q < e; q++) {
      const d = span * weights[q - k] / tot;
      out[q].start = t; out[q].end = t + d; t += d; interpolated++;
    }
    k = e;
  }
  let cursor = 0;
  for (const w of out) {
    w.start = Math.max(w.start, cursor);
    w.end = Math.max(w.end, w.start + 0.02);
    cursor = w.start;
  }
  const matchRate = n ? hit / n : 1;
  return { words: out, matchRate, interpolated, lowConfidence: matchRate < 0.88 };
}

/** Linearly rescale timings so the last word ends at (audioDur - tail) when provider timing is off. */
export function rescaleToAudio(words: TimedWord[], audioDur: number, tailSec = 0.15): TimedWord[] {
  if (!words.length) return words;
  const lastEnd = words[words.length - 1].end;
  const target = Math.max(audioDur - tailSec, 0.1);
  if (Math.abs(lastEnd - target) < 0.05) return words;
  const k = target / lastEnd;
  return words.map(w => ({ w: w.w, start: w.start * k, end: w.end * k }));
}

export function validateTimings(words: TimedWord[], audioDur: number): string[] {
  const errs: string[] = [];
  let prev = -1;
  words.forEach((w, i) => {
    if (!(w.start >= 0) || !(w.end > w.start)) errs.push(`word ${i} "${w.w}" has invalid span ${w.start}-${w.end}`);
    if (w.start < prev - 1e-6) errs.push(`word ${i} "${w.w}" starts before the previous word`);
    if (w.end > audioDur + 0.5) errs.push(`word ${i} "${w.w}" ends ${w.end.toFixed(2)}s after audio length ${audioDur.toFixed(2)}s`);
    prev = w.start;
  });
  return errs;
}

/** Last-resort timing (only with --allow-estimated-timing): spread words over the audio by character count. */
export function estimateTimings(script: string[], audioDur: number, startSec = 0.1): TimedWord[] {
  const usable = Math.max(0.5, audioDur - startSec - 0.2);
  const weights = script.map(w => Math.max(2, w.length) + 1);
  const tot = weights.reduce((a, b) => a + b, 0);
  let t = startSec;
  return script.map((w, i) => { const d = usable * weights[i] / tot; const r = { w, start: t, end: t + d * 0.85 }; t += d; return r; });
}
