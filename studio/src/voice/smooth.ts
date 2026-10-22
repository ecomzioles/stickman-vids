// src/voice/smooth.ts  (dependency-free; tested)
// Smoothness metric for one narration take (brief §4.8). Two kinds of artefact are counted:
//  1. abrupt level jumps: inside one continuously VOICED stretch, the frame level changes by more than 6 dB
//     within 50 ms WITHOUT a change of articulation (spectral shape within 3 dB per band, pitch within 10 %):
//     a splice, a gain step, a dropped chunk. Natural syllable dynamics (vowel -> nasal, stress) change the
//     spectral shape and are not counted; word onsets/offsets are not voiced on both sides and are not counted.
//  2. pitch discontinuities: two ADJACENT voiced frames (10 ms apart) whose F0 differs by more than 25 %
//     (a stitched take, a model glitch). Frames are only "voiced" when the normalised autocorrelation is
//     high (>= 0.8), so unvoiced consonants and breaths do not produce false F0 values.
// The gate is on the RATE of events (per minute of voiced speech) so that long and short takes compare.
import { fft } from '../audio/dsp.ts';
// Thresholds were calibrated on the two real ElevenLabs takes in out/example-n1 and out/example-n2 and on
// synthetic glitches (tests/unit/voice2-smooth.test.ts): see docs/DEVIATIONS.md for the measured values.

export interface SmoothOpts {
  sr: number;
  /** level jump threshold (dB) and window (s) */
  jumpDb: number; jumpWinSec: number;
  /** relative pitch change between adjacent voiced frames */
  pitchJump: number;
  /** voicing: minimum normalised autocorrelation */
  minNccf: number;
  /** max per-band spectral-shape change (dB) for a level change to count as "same articulation" */
  shapeDb: number;
  /** abruptness: the largest change between two adjacent 10 ms frames inside the jump must exceed this (dB) */
  stepDb: number;
}
export const SMOOTH_DEFAULTS: SmoothOpts = { sr: 16000, jumpDb: 6, jumpWinSec: 0.05, pitchJump: 0.25, minNccf: 0.8, shapeDb: 3, stepDb: 4 };

/** Gate: maximum events per minute of voiced speech (see DEVIATIONS.md for the calibration). */
// Measured (raw takes, 1x): n1 4.0 / 0.0, n2 0.0 / 0.0 events per voiced minute; V1 0.86x-stretched narration:
// n1 3.9 / 15.7, n2 4.7 / 9.3. One event in a 15 s voiced take is 4/min, hence the level allowance of 10.
export const SMOOTH_GATE = { levelJumpsPerMin: 10, pitchJumpsPerMin: 6 };

export interface Frame { t: number; db: number; db10: number; f0: number; nccf: number; voiced: boolean; shape: number[] }
const BANDS = [[80, 500], [500, 1200], [1200, 2500], [2500, 5000], [5000, 7800]];
/** band levels (dB) relative to the frame's total level: the spectral shape, independent of gain */
function shapeOf(x: Float32Array, s: number, sr: number): number[] {
  const n = 512, re = new Float64Array(n), im = new Float64Array(n);
  for (let i = 0; i < n && s + i < x.length; i++) re[i] = x[s + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (n - 1)));
  fft(re, im);
  const e = BANDS.map(([a, b]) => { let acc = 0; for (let k = Math.ceil(a * n / sr); k <= Math.floor(b * n / sr); k++) acc += re[k] * re[k] + im[k] * im[k]; return acc; });
  const tot = e.reduce((a, b) => a + b, 0) + 1e-12;
  return e.map(v => 10 * Math.log10(v / tot + 1e-9));
}
export interface SmoothReport {
  durationSec: number; voicedSec: number;
  levelJumps: number; pitchJumps: number;
  levelJumpsPerMin: number; pitchJumpsPerMin: number;
  /** first event times (s) for inspection */
  levelAt: number[]; pitchAt: number[];
  pass: boolean; thresholds: typeof SMOOTH_GATE & { jumpDb: number; jumpWinSec: number; pitchJump: number; shapeDb: number };
}

/** 10 ms frames with level (dB re full scale), F0 and voicing from the normalised autocorrelation. */
export function analyseFrames(x: Float32Array, o: Partial<SmoothOpts> = {}): Frame[] {
  const p = { ...SMOOTH_DEFAULTS, ...o };
  const sr = p.sr, hop = Math.round(0.01 * sr), win = Math.round(0.03 * sr);
  const lo = Math.floor(sr / 320), hi = Math.ceil(sr / 65);
  const frames: Frame[] = [];
  const c = new Float64Array(hi + 2);
  for (let s = 0; s + win + hi + 1 < x.length; s += hop) {
    let e0 = 0; for (let k = 0; k < win; k++) e0 += x[s + k] * x[s + k];
    const db = 10 * Math.log10(e0 / win + 1e-12);
    let e10 = 0; for (let k = hop; k < 2 * hop; k++) e10 += x[s + k] * x[s + k];
    const db10 = 10 * Math.log10(e10 / hop + 1e-12);
    let best = 0;
    if (db > -60) {
      // running energy of the lagged window for the normalisation
      let el = 0; for (let k = 0; k < win; k++) el += x[s + lo - 1 + k] * x[s + lo - 1 + k];
      for (let lag = lo - 1; lag <= hi + 1; lag++) {
        let acc = 0; for (let k = 0; k < win; k++) acc += x[s + k] * x[s + k + lag];
        const v = acc / Math.sqrt(e0 * el + 1e-12);
        c[lag] = v; if (lag >= lo && lag <= hi && v > best) best = v;
        const out = x[s + lag], inn = x[s + lag + win];
        el += inn * inn - out * out;
      }
    }
    let f0 = 0;
    if (best >= p.minNccf) {
      // octave guard: smallest lag that is a local peak within 92 % of the best one
      for (let lag = lo; lag <= hi; lag++) {
        if (c[lag] >= 0.92 * best && c[lag] >= c[lag - 1] && c[lag] >= c[lag + 1]) {
          const a = c[lag - 1], b = c[lag], d = c[lag + 1], den = a - 2 * b + d;
          const off = den !== 0 ? 0.5 * (a - d) / den : 0;
          f0 = sr / (lag + Math.max(-0.5, Math.min(0.5, off))); break;
        }
      }
    }
    frames.push({ t: s / sr, db, db10, f0, nccf: best, voiced: f0 > 0, shape: f0 > 0 ? shapeOf(x, s, sr) : [] });
  }
  // voiced also requires speech-level energy (25 dB under the loud frames)
  const loud = frames.filter(f => f.db > -60).map(f => f.db).sort((a, b) => a - b);
  const ref = loud.length ? loud[Math.floor(loud.length * 0.9)] : 0;
  for (const f of frames) if (f.db < ref - 25) { f.voiced = false; f.f0 = 0; }
  return frames;
}

export function smoothness(x: Float32Array, o: Partial<SmoothOpts> = {}): SmoothReport {
  const p = { ...SMOOTH_DEFAULTS, ...o };
  const fr = analyseFrames(x, p);
  const span = Math.max(1, Math.round(p.jumpWinSec / 0.01));
  const levelAt: number[] = [], pitchAt: number[] = [];
  let lastL = -1e9, lastP = -1e9;
  for (let i = 0; i < fr.length; i++) {
    if (!fr[i].voiced) continue;
    // level: any voiced frame j within 50 ms with all frames in between voiced
    for (let j = i + 1; j <= Math.min(fr.length - 1, i + span); j++) {
      if (!fr[j].voiced) break;
      const same = Math.max(...fr[i].shape.map((v, b) => Math.abs(v - fr[j].shape[b]))) < p.shapeDb && Math.max(fr[i].f0, fr[j].f0) / Math.min(fr[i].f0, fr[j].f0) < 1.1;
      let step = 0; for (let k = i; k < j; k++) step = Math.max(step, Math.abs(fr[k + 1].db10 - fr[k].db10));
      if (Math.abs(fr[j].db - fr[i].db) > p.jumpDb && same && step > p.stepDb) { if (fr[i].t - lastL > 0.1) { levelAt.push(+fr[i].t.toFixed(2)); lastL = fr[i].t; } break; }
    }
    const n = fr[i + 1];
    if (n?.voiced) {
      const r = Math.max(n.f0, fr[i].f0) / Math.min(n.f0, fr[i].f0) - 1;
      if (r > p.pitchJump && fr[i].t - lastP > 0.1) { pitchAt.push(+fr[i].t.toFixed(2)); lastP = fr[i].t; }
    }
  }
  const voicedSec = fr.filter(f => f.voiced).length * 0.01;
  const perMin = (n: number) => +(n / Math.max(voicedSec / 60, 1 / 60)).toFixed(2);
  const lj = perMin(levelAt.length), pj = perMin(pitchAt.length);
  return {
    durationSec: +(x.length / p.sr).toFixed(2), voicedSec: +voicedSec.toFixed(2),
    levelJumps: levelAt.length, pitchJumps: pitchAt.length, levelJumpsPerMin: lj, pitchJumpsPerMin: pj,
    levelAt: levelAt.slice(0, 20), pitchAt: pitchAt.slice(0, 20),
    pass: lj <= SMOOTH_GATE.levelJumpsPerMin && pj <= SMOOTH_GATE.pitchJumpsPerMin,
    thresholds: { ...SMOOTH_GATE, jumpDb: p.jumpDb, jumpWinSec: p.jumpWinSec, pitchJump: p.pitchJump, shapeDb: p.shapeDb },
  };
}
