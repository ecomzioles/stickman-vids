// src/voice/measure.ts  (dependency-free; tested)
// Voice measurement helpers: char->word conversion, word error rate, fundamental frequency (F0),
// speech-rate stats and the voice fingerprint used to prove "one voice across all episodes".
import type { TimedWord } from '../timing/align.ts';

/** Convert provider character-level alignment into word timings. Ignores <tags> and whitespace. */
export function charsToWords(chars: string[], starts: number[], ends: number[]): TimedWord[] {
  const out: TimedWord[] = [];
  let cur = '', s = 0, e = 0, inTag = false;
  const push = () => { if (cur) { out.push({ w: cur, start: s, end: e }); cur = ''; } };
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (c === '<') { push(); inTag = true; continue; }
    if (inTag) { if (c === '>') inTag = false; continue; }
    if (/\s/.test(c)) { push(); continue; }
    if (!cur) s = starts[i];
    cur += c; e = ends[i];
  }
  push();
  return out;
}

const normW = (w: string) => w.toLowerCase().replace(/[^a-z0-9']/g, '');

/** Word error rate between script words and ASR words (0 = identical). */
export function wer(ref: string[], hyp: string[]): number {
  const r = ref.map(normW).filter(Boolean), h = hyp.map(normW).filter(Boolean);
  if (!r.length) return h.length ? 1 : 0;
  let prev = Array.from({ length: h.length + 1 }, (_, j) => j);
  for (let i = 1; i <= r.length; i++) {
    const cur = [i];
    for (let j = 1; j <= h.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (r[i - 1] === h[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[h.length] / r.length;
}

export interface F0Stats { median: number; p10: number; p90: number; voicedSec: number }

/** Autocorrelation pitch tracker for mono float samples. Good enough to fingerprint a narrator (70-400 Hz). */
export function estimateF0(x: Float32Array, sr: number, fmin = 70, fmax = 400): F0Stats {
  const hop = Math.round(0.02 * sr), win = Math.round(0.04 * sr);
  const lo = Math.floor(sr / fmax), hi = Math.ceil(sr / fmin);
  const f0s: number[] = [];
  const c = new Float64Array(hi + 3);
  for (let i = 0; i + win + hi + 2 < x.length; i += hop) {
    let e = 0; for (let k = 0; k < win; k++) e += x[i + k] * x[i + k];
    if (Math.sqrt(e / win) < 0.01) continue;
    let best = 0;
    for (let lag = lo - 1; lag <= hi + 1; lag++) {
      let acc = 0; for (let k = 0; k < win; k++) acc += x[i + k] * x[i + k + lag];
      c[lag] = acc; if (lag >= lo && lag <= hi && acc > best) best = acc;
    }
    // octave-error guard: take the SMALLEST lag that is a local peak within 85% of the best one
    let bestLag = -1;
    for (let lag = lo; lag <= hi; lag++) {
      if (c[lag] >= 0.85 * best && c[lag] >= c[lag - 1] && c[lag] >= c[lag + 1]) { bestLag = lag; break; }
    }
    if (bestLag > 0 && best / (e + 1e-9) > 0.5) f0s.push(sr / bestLag);
  }
  if (!f0s.length) return { median: 0, p10: 0, p90: 0, voicedSec: 0 };
  f0s.sort((a, b) => a - b);
  const q = (p: number) => f0s[Math.min(f0s.length - 1, Math.floor(p * f0s.length))];
  return { median: q(0.5), p10: q(0.1), p90: q(0.9), voicedSec: f0s.length * 0.02 };
}

export interface SpeechStats { wpm: number; maxWordSec: number; minWordSec: number; longestGapSec: number; gapsOver05: number }
export function speechStats(words: TimedWord[]): SpeechStats {
  if (!words.length) return { wpm: 0, maxWordSec: 0, minWordSec: 0, longestGapSec: 0, gapsOver05: 0 };
  const dur = words[words.length - 1].end - words[0].start;
  let longest = 0, over = 0;
  for (let i = 1; i < words.length; i++) { const g = words[i].start - words[i - 1].end; longest = Math.max(longest, g); if (g > 0.5) over++; }
  const d = words.map(w => w.end - w.start);
  return { wpm: (words.length / dur) * 60, maxWordSec: Math.max(...d), minWordSec: Math.min(...d), longestGapSec: longest, gapsOver05: over };
}

export interface Fingerprint { f0Median: number; f0P10: number; f0P90: number; wpm: number }

/** Compare two voice fingerprints; returns human-readable problems (empty = same voice). */
export function compareFingerprint(a: Fingerprint, b: Fingerprint, tolF0 = 0.12, tolSpread = 0.35): string[] {
  const errs: string[] = [];
  if (Math.abs(a.f0Median - b.f0Median) / b.f0Median > tolF0) errs.push(`pitch moved from ${b.f0Median.toFixed(0)} Hz to ${a.f0Median.toFixed(0)} Hz (median)`);
  const sa = a.f0P90 - a.f0P10, sb = b.f0P90 - b.f0P10;
  if (sb > 0 && Math.abs(sa - sb) / sb > tolSpread) errs.push(`pitch variation changed from ${sb.toFixed(0)} Hz to ${sa.toFixed(0)} Hz (p90-p10)`);
  return errs;
}
