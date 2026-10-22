// src/audio/dsp.ts -- small deterministic DSP toolkit (mono Float32 at 48 kHz), no dependencies.
// Used by the Foley recipes, the beds, the room presets, the SFX stem and the measurements.
// Everything is seeded: the same recipe + variant always renders the same samples.
import { execFileSync } from 'node:child_process';
import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export const SR = 48000;
export type Buf = Float32Array;

// ---------------------------------------------------------------- random
/** mulberry32: small seeded PRNG in [0,1) */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** stable 32-bit hash of a string (FNV-1a) for seeding */
export function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
export const uni = (r: () => number, lo: number, hi: number) => lo + (hi - lo) * r();

// ---------------------------------------------------------------- buffers
export const secs = (s: number) => Math.max(1, Math.round(s * SR));
export const zeros = (s: number) => new Float32Array(secs(s));
export const dbToLin = (db: number) => Math.pow(10, db / 20);
export const linToDb = (x: number) => 20 * Math.log10(Math.max(1e-12, x));

export function peak(x: Buf): number { let p = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > p) p = a; } return p; }
export const peakDb = (x: Buf) => linToDb(peak(x));
export function rms(x: Buf, a = 0, b = x.length): number { let e = 0; for (let i = a; i < b; i++) e += x[i] * x[i]; return Math.sqrt(e / Math.max(1, b - a)); }
export function gain(x: Buf, g: number): Buf { for (let i = 0; i < x.length; i++) x[i] *= g; return x; }
export function normalizePeak(x: Buf, db: number): Buf { const p = peak(x); return p > 0 ? gain(x, dbToLin(db) / p) : x; }
/** add src into dst starting at sample offset (clipped to dst) */
export function addInto(dst: Buf, src: Buf, offset: number, g = 1): void {
  const a = Math.max(0, offset), b = Math.min(dst.length, offset + src.length);
  for (let i = a; i < b; i++) dst[i] += src[i - offset] * g;
}
export function concat(...xs: Buf[]): Buf { const n = xs.reduce((a, x) => a + x.length, 0); const o = new Float32Array(n); let k = 0; for (const x of xs) { o.set(x, k); k += x.length; } return o; }
/** linear fade in/out (seconds) */
export function fade(x: Buf, inSec: number, outSec: number): Buf {
  const a = Math.min(x.length, Math.round(inSec * SR)), b = Math.min(x.length, Math.round(outSec * SR));
  for (let i = 0; i < a; i++) x[i] *= i / a;
  for (let i = 0; i < b; i++) x[x.length - 1 - i] *= i / b;
  return x;
}
/** Equal-power crossfade join of two clips with an overlap of `ms` (12 ms by default: the studio's cut rule). */
export function crossfadeJoin(a: Buf, b: Buf, ms = 12): Buf {
  const n = Math.min(Math.round((ms / 1000) * SR), a.length, b.length);
  const o = new Float32Array(a.length + b.length - n);
  o.set(a.subarray(0, a.length - n), 0);
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; o[a.length - n + i] = a[a.length - n + i] * Math.cos(t * Math.PI / 2) + b[i] * Math.sin(t * Math.PI / 2); }
  o.set(b.subarray(n), a.length);
  return o;
}

// ---------------------------------------------------------------- sources
export function white(n: number, r: () => number): Buf { const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = r() * 2 - 1; return o; }
/** pink noise (Paul Kellet's refined filter), roughly unit-peak */
export function pink(n: number, r: () => number): Buf {
  const o = new Float32Array(n); let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < n; i++) {
    const w = r() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.96900 * b2 + w * 0.1538520;
    b3 = 0.86650 * b3 + w * 0.3104856; b4 = 0.55000 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.0168980;
    o[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
  }
  return o;
}
/** brown (red) noise, leaky integrator */
export function brown(n: number, r: () => number): Buf { const o = new Float32Array(n); let y = 0; for (let i = 0; i < n; i++) { y = 0.995 * y + 0.06 * (r() * 2 - 1); o[i] = y; } return o; }

export interface Mode { f: number; decay: number; amp: number; phase?: number }
/** sum of exponentially decaying sinusoids (modal synthesis) */
export function modal(n: number, modes: Mode[], offset = 0): Buf {
  const o = new Float32Array(n);
  for (const m of modes) {
    const w = 2 * Math.PI * m.f / SR, d = Math.exp(-m.decay / SR);
    let env = m.amp;
    for (let i = offset; i < n; i++) { o[i] += env * Math.sin(w * (i - offset) + (m.phase ?? 0)); env *= d; if (env < 1e-6) break; }
  }
  return o;
}
/** sine with time-varying frequency f(t) (Hz) and amplitude a(t) */
export function sweep(n: number, f: (t: number) => number, a: (t: number) => number = () => 1): Buf {
  const o = new Float32Array(n); let ph = 0;
  for (let i = 0; i < n; i++) { const t = i / SR; ph += 2 * Math.PI * f(t) / SR; o[i] = a(t) * Math.sin(ph); }
  return o;
}
/** multiply by an envelope function of time (seconds) */
export function env(x: Buf, e: (t: number) => number): Buf { for (let i = 0; i < x.length; i++) x[i] *= e(i / SR); return x; }
export const expDecay = (rate: number, delay = 0) => (t: number) => (t < delay ? 0 : Math.exp(-(t - delay) * rate));

// ---------------------------------------------------------------- filters (RBJ biquads, direct form I)
export type BiquadKind = 'lowpass' | 'highpass' | 'bandpass' | 'peaking' | 'lowshelf' | 'highshelf' | 'notch';
export function biquad(x: Buf, kind: BiquadKind, f: number, q = 0.707, gainDb = 0): Buf {
  const w0 = 2 * Math.PI * Math.min(f, SR * 0.45) / SR, c = Math.cos(w0), s = Math.sin(w0), alpha = s / (2 * q), A = Math.pow(10, gainDb / 40);
  let b0 = 0, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;
  switch (kind) {
    case 'lowpass': b0 = (1 - c) / 2; b1 = 1 - c; b2 = (1 - c) / 2; a0 = 1 + alpha; a1 = -2 * c; a2 = 1 - alpha; break;
    case 'highpass': b0 = (1 + c) / 2; b1 = -(1 + c); b2 = (1 + c) / 2; a0 = 1 + alpha; a1 = -2 * c; a2 = 1 - alpha; break;
    case 'bandpass': b0 = alpha; b1 = 0; b2 = -alpha; a0 = 1 + alpha; a1 = -2 * c; a2 = 1 - alpha; break;
    case 'notch': b0 = 1; b1 = -2 * c; b2 = 1; a0 = 1 + alpha; a1 = -2 * c; a2 = 1 - alpha; break;
    case 'peaking': b0 = 1 + alpha * A; b1 = -2 * c; b2 = 1 - alpha * A; a0 = 1 + alpha / A; a1 = -2 * c; a2 = 1 - alpha / A; break;
    case 'lowshelf': { const sq = 2 * Math.sqrt(A) * alpha; b0 = A * ((A + 1) - (A - 1) * c + sq); b1 = 2 * A * ((A - 1) - (A + 1) * c); b2 = A * ((A + 1) - (A - 1) * c - sq); a0 = (A + 1) + (A - 1) * c + sq; a1 = -2 * ((A - 1) + (A + 1) * c); a2 = (A + 1) + (A - 1) * c - sq; break; }
    case 'highshelf': { const sq = 2 * Math.sqrt(A) * alpha; b0 = A * ((A + 1) + (A - 1) * c + sq); b1 = -2 * A * ((A - 1) + (A + 1) * c); b2 = A * ((A + 1) + (A - 1) * c - sq); a0 = (A + 1) - (A - 1) * c + sq; a1 = 2 * ((A - 1) - (A + 1) * c); a2 = (A + 1) - (A - 1) * c - sq; break; }
  }
  b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const x0 = x[i]; const y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x0; y2 = y1; y1 = y0; x[i] = y0; }
  return x;
}
export const lp = (x: Buf, f: number, q = 0.707) => biquad(x, 'lowpass', f, q);
export const hp = (x: Buf, f: number, q = 0.707) => biquad(x, 'highpass', f, q);
export const bp = (x: Buf, f: number, q = 1) => biquad(x, 'bandpass', f, q);
/** time-varying one-pole lowpass with cutoff fc(t) */
export function lpSweep(x: Buf, fc: (t: number) => number): Buf {
  let y = 0;
  for (let i = 0; i < x.length; i++) { const a = 1 - Math.exp(-2 * Math.PI * fc(i / SR) / SR); y += a * (x[i] - y); x[i] = y; }
  return x;
}
/** ffmpeg aecho equivalent: out = outGain * (inGain*x + sum decay_k * x(t - delay_k)) */
export function echo(x: Buf, inGain: number, outGain: number, delaysMs: number[], decays: number[]): Buf {
  const maxD = Math.round(Math.max(...delaysMs) / 1000 * SR);
  const o = new Float32Array(x.length + maxD);
  for (let i = 0; i < x.length; i++) o[i] += inGain * x[i];
  delaysMs.forEach((d, k) => { const off = Math.round(d / 1000 * SR); for (let i = 0; i < x.length; i++) o[i + off] += decays[k] * x[i]; });
  return gain(o, outGain);
}
/** soft saturation */
export function tanhSat(x: Buf, drive: number): Buf { const n = Math.tanh(drive); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * drive) / n; return x; }

// ---------------------------------------------------------------- FFT + convolution
function fftInPlace(re: Float64Array, im: Float64Array, inverse: boolean): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (2 * Math.PI / len) * (inverse ? 1 : -1), wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ar = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci, ai = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k + len / 2] = re[i + k] - ar; im[i + k + len / 2] = im[i + k] - ai; re[i + k] += ar; im[i + k] += ai;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
  if (inverse) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}
export function fft(re: Float64Array, im: Float64Array): void { fftInPlace(re, im, false); }
/** linear convolution via overlap-add FFT; output length x.length + h.length - 1 */
export function convolve(x: Buf, h: Buf): Buf {
  const out = new Float32Array(x.length + h.length - 1);
  let n = 1; while (n < 2 * h.length) n <<= 1; n = Math.max(n, 4096);
  const block = n - h.length + 1;
  const hr = new Float64Array(n), hi = new Float64Array(n);
  hr.set(h); fftInPlace(hr, hi, false);
  const xr = new Float64Array(n), xi = new Float64Array(n);
  for (let s = 0; s < x.length; s += block) {
    xr.fill(0); xi.fill(0);
    const m = Math.min(block, x.length - s);
    for (let i = 0; i < m; i++) xr[i] = x[s + i];
    fftInPlace(xr, xi, false);
    for (let i = 0; i < n; i++) { const r = xr[i] * hr[i] - xi[i] * hi[i], im = xr[i] * hi[i] + xi[i] * hr[i]; xr[i] = r; xi[i] = im; }
    fftInPlace(xr, xi, true);
    const lim = Math.min(n, out.length - s);
    for (let i = 0; i < lim; i++) out[s + i] += xr[i];
  }
  return out;
}

// ---------------------------------------------------------------- analysis
/** magnitude spectrum peak frequency and spectral centroid over the first `sec` seconds */
export function spectrum(x: Buf, sec = 0.5, sr = SR): { peakHz: number; centroidHz: number } {
  let n = 1; while (n < Math.min(x.length, sec * sr)) n <<= 1;
  const re = new Float64Array(n), im = new Float64Array(n);
  for (let i = 0; i < Math.min(n, x.length); i++) re[i] = x[i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (n - 1)));
  fftInPlace(re, im, false);
  let best = 0, bi = 0, num = 0, den = 0;
  for (let k = 1; k < n / 2; k++) { const m = Math.hypot(re[k], im[k]); const f = k * sr / n; if (m > best) { best = m; bi = k; } num += f * m; den += m; }
  return { peakHz: bi * sr / n, centroidHz: den > 0 ? num / den : 0 };
}

/** ITU-R BS.1770-4 integrated loudness (LUFS) of a mono signal (gated). Mono is counted as one channel. */
export function lufs(x: Buf, sr = SR): number {
  const y = Float32Array.from(x);
  // K-weighting (coefficients derived for any sample rate, Brecher/BS.1770 analog prototypes)
  const shelf = (() => { const f0 = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196; const K = Math.tan(Math.PI * f0 / sr), Vh = Math.pow(10, G / 20), Vb = Math.pow(Vh, 0.4996667741545416); const a0 = 1 + K / Q + K * K; return { b: [(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0], a: [2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0] }; })();
  const hpk = (() => { const f0 = 38.13547087602444, Q = 0.5003270373238773; const K = Math.tan(Math.PI * f0 / sr); const a0 = 1 + K / Q + K * K; return { b: [1, -2, 1], a: [2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0] }; })();
  for (const c of [shelf, hpk]) { let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < y.length; i++) { const x0 = y[i]; const o = c.b[0] * x0 + c.b[1] * x1 + c.b[2] * x2 - c.a[0] * y1 - c.a[1] * y2; x2 = x1; x1 = x0; y2 = y1; y1 = o; y[i] = o; } }
  const blk = Math.round(0.4 * sr), hop = Math.round(0.1 * sr);
  const z: number[] = [];
  for (let s = 0; s + blk <= y.length; s += hop) { let e = 0; for (let i = s; i < s + blk; i++) e += y[i] * y[i]; z.push(e / blk); }
  const L = (m: number) => -0.691 + 10 * Math.log10(Math.max(1e-20, m));
  const abs = z.filter(m => L(m) > -70);
  if (!abs.length) return -Infinity;
  const rel = L(abs.reduce((a, b) => a + b, 0) / abs.length) - 10;
  const g = abs.filter(m => L(m) > rel);
  return L(g.reduce((a, b) => a + b, 0) / g.length);
}

/** onset times (s): first sample after which short-term energy rises >= riseDb above the preceding 30 ms and exceeds floorDb */
export function onsets(x: Buf, o: { floorDb?: number; riseDb?: number; minGapSec?: number; sr?: number } = {}): number[] {
  const sr = o.sr ?? SR, w = Math.round(0.002 * sr), floor = dbToLin(o.floorDb ?? -50), rise = dbToLin(o.riseDb ?? 12), gap = Math.round((o.minGapSec ?? 0.05) * sr);
  const e: number[] = [];
  for (let s = 0; s + w <= x.length; s += w) e.push(rms(x, s, s + w));
  const out: number[] = []; let last = -1e9;
  for (let k = 15; k < e.length; k++) {
    let prev = 0; for (let j = k - 15; j < k; j++) prev = Math.max(prev, e[j]);
    if (e[k] > floor && e[k] > rise * Math.max(prev, 1e-9) && k * w - last > gap) {
      let s = k * w; const thr = Math.max(floor, prev) * 1.5;
      for (let i = k * w; i < (k + 1) * w; i++) if (Math.abs(x[i]) > thr) { s = i; break; }
      out.push(s / sr); last = k * w;
    }
  }
  return out;
}

// ---------------------------------------------------------------- I/O
/** 16-bit PCM WAV (mono or interleaved stereo) */
export function wavBytes(x: Buf, sr = SR, channels = 1): Uint8Array {
  const n = x.length, data = new Int16Array(n);
  for (let i = 0; i < n; i++) { const v = Math.max(-1, Math.min(1, x[i])); data[i] = Math.round(v * 32767); }
  const h = new ArrayBuffer(44), dv = new DataView(h);
  const wr = (o: number, s: string) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  wr(0, 'RIFF'); dv.setUint32(4, 36 + data.byteLength, true); wr(8, 'WAVE'); wr(12, 'fmt ');
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, channels, true); dv.setUint32(24, sr, true);
  dv.setUint32(28, sr * 2 * channels, true); dv.setUint16(32, 2 * channels, true); dv.setUint16(34, 16, true); wr(36, 'data'); dv.setUint32(40, data.byteLength, true);
  const out = new Uint8Array(44 + data.byteLength); out.set(new Uint8Array(h), 0); out.set(new Uint8Array(data.buffer), 44);
  return out;
}
/** atomic write of a mono 16-bit wav */
export function writeWav(file: string, x: Buf, sr = SR): string {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}`;
  writeFileSync(tmp, wavBytes(x, sr)); renameSync(tmp, file);
  return file;
}
/** decode any audio file to mono Float32 via ffmpeg */
export function readMono(file: string, sr = SR, ffmpegBin = 'ffmpeg'): Buf {
  const buf = execFileSync(ffmpegBin, ['-v', 'error', '-i', file, '-f', 'f32le', '-ac', '1', '-ar', String(sr), '-'], { maxBuffer: 1 << 30 });
  return new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + Math.floor(buf.byteLength / 4) * 4));
}
