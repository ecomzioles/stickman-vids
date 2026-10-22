import { test, expect } from 'vitest';
import { charsToWords, wer, estimateF0, speechStats, compareFingerprint } from '../../src/voice/measure.ts';

test('charsToWords ignores tags and whitespace', () => {
  const text = 'Hello, world. <break time="0.8s" /> Again';
  const chars = [...text]; const starts = chars.map((_, i) => i * 0.1), ends = chars.map((_, i) => i * 0.1 + 0.08);
  const w = charsToWords(chars, starts, ends);
  expect(w.map(x => x.w)).toEqual(['Hello,', 'world.', 'Again']);
  expect(w[0].start === 0 && Math.abs(w[0].end - 0.58) < 1e-9).toBe(true);
  expect(w.every((x, i) => i === 0 || x.start >= w[i - 1].end)).toBe(true);
});

test('wer', () => {
  expect(wer(['a', 'b', 'c', 'd'], ['a', 'b', 'c', 'd'])).toBe(0);
  expect(wer(['a', 'b', 'c', 'd'], ['a', 'x', 'c', 'd'])).toBe(0.25);
  expect(wer(['a', 'b', 'c', 'd'], ['a', 'b', 'c'])).toBe(0.25);
  expect(wer([], [])).toBe(0);
});

test('F0 estimator recovers a synthetic 110 Hz voice and ranks a 220 Hz voice higher', () => {
  const sr = 16000, n = sr * 2; const mk = (f: number) => { const x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = 0.3 * Math.sin(2 * Math.PI * f * i / sr) + 0.15 * Math.sin(2 * Math.PI * 2 * f * i / sr) + 0.08 * Math.sin(2 * Math.PI * 3 * f * i / sr); return x; };
  const a = estimateF0(mk(110), sr), b = estimateF0(mk(220), sr);
  expect(Math.abs(a.median - 110)).toBeLessThan(4);
  expect(Math.abs(b.median - 220)).toBeLessThan(8);
  expect(compareFingerprint({ f0Median: b.median, f0P10: 0, f0P90: 0, wpm: 140 }, { f0Median: a.median, f0P10: 0, f0P90: 0, wpm: 140 }).length).toBe(1);
});

test('speechStats', () => {
  const w = Array.from({ length: 10 }, (_, i) => ({ w: 'x', start: i * 0.4, end: i * 0.4 + 0.3 }));
  const s = speechStats(w); expect(Math.abs(s.wpm - 10 / 3.9 * 60) < 1e-6).toBe(true); expect(s.gapsOver05).toBe(0);
});
