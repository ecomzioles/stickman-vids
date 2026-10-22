// src/voice/post.ts -- the light voice post chain (brief §4.5) and take preparation.
//   HP 70 Hz · low-shelf +1.5 dB at 140 Hz · de-ess · 2:1 compression · very small room (wet 7 %, 0.4 s tail,
//   synthetic IR through ffmpeg afir) · 12 ms fades at every cut. No pitch, formant or time tricks.
// The take is trimmed to ~40 ms of leading silence so the first word lands within 0.3 s of frame 0.
import { existsSync } from 'node:fs';
import { SR, rng, zeros, lp, writeWav, readMono, type Buf } from '../audio/dsp.ts';

/** EQ + de-ess + 2:1 compressor (ffmpeg filter chain, mono 48 kHz). */
export const VOICE_EQ_COMP = [
  'highpass=f=70:p=2',
  'lowshelf=f=140:g=1.5:t=q:w=0.8',
  'deesser=i=0.35:m=0.5:f=0.5:s=o',
  'acompressor=threshold=-20dB:ratio=2:attack=10:release=140:knee=4:makeup=1.6',
].join(',');
export const VOICE_ROOM = { wet: 0.07, tailSec: 0.4 };
export const CUT_FADE_SEC = 0.012;
export const KEEP_LEAD_SEC = 0.04;
/** bump when the chain changes (part of the voice stage cache key) */
export const VOICE_POST_VERSION = 'v2.1';

/** The V1 chain, kept only so `voice:ab` can compare against it. */
export const VOICE_CHAIN_V1 = 'highpass=f=70,equalizer=f=3000:t=q:w=1.4:g=0.8,deesser=i=0.25:m=0.5:f=0.5,acompressor=threshold=-18dB:ratio=1.8:attack=12:release=160:makeup=1.5,alimiter=limit=0.9';

/**
 * Small-room impulse response: a few early reflections (2-14 ms, walls of a ~3 m room) and a diffuse
 * tail that falls 60 dB in `tailSec`, darkening with time (air + soft furnishing). No direct sound
 * (the dry path carries it). Normalised to unit energy so `wet` is the energy ratio of the reverb.
 */
export function smallRoomIr(tailSec = VOICE_ROOM.tailSec, seed = 7): Buf {
  const r = rng(seed); const h = zeros(tailSec);
  const early = [[2.3, 0.55], [4.1, 0.42], [6.7, 0.33], [9.2, 0.25], [11.8, 0.2], [13.9, 0.16]];
  for (const [ms, a] of early) { const i = Math.round(ms / 1000 * SR); if (i < h.length) h[i] += a * (r() < 0.5 ? -1 : 1); }
  const k = 6.91 / tailSec;
  for (let i = Math.round(0.004 * SR); i < h.length; i++) { const t = i / SR; h[i] += 0.35 * (r() * 2 - 1) * Math.exp(-k * t) * Math.min(1, (t - 0.004) / 0.01); }
  lp(h, 5200);
  let e = 0; for (let i = 0; i < h.length; i++) e += h[i] * h[i];
  const g = 1 / Math.sqrt(e); for (let i = 0; i < h.length; i++) h[i] *= g;
  return h;
}

/** Writes the unit-energy IR (its peak is about 0.07, so 16-bit PCM keeps it exact enough: tail at -60 dB is 30x the LSB). */
export function ensureRoomIr(file: string): string {
  if (!existsSync(file)) writeWav(file, smallRoomIr());
  return file;
}

/** Seconds of leading silence before the first sound above `thresholdDb` (5 ms frames). */
export function leadingSilenceSec(x: Buf, sr = SR, thresholdDb = -42): number {
  const w = Math.round(0.005 * sr), thr = Math.pow(10, thresholdDb / 20);
  for (let s = 0; s + w <= x.length; s += w) { let e = 0; for (let i = s; i < s + w; i++) e += x[i] * x[i]; if (Math.sqrt(e / w) > thr) return s / sr; }
  return 0;
}
/** Where to cut the take: keep ~40 ms before the first sound. */
export function trimStartSec(file: string): number {
  const x = readMono(file, SR);
  return Math.max(0, +(leadingSilenceSec(x) - KEEP_LEAD_SEC).toFixed(3));
}

/** ffmpeg args: raw take -> trimmed 48 kHz mono take with a 12 ms fade at the cut (input for alignment and post). */
export function takeArgs(raw: string, out: string, trimSec: number): string[] {
  return ['-v', 'error', '-y', '-i', raw, '-af', `aresample=${SR},aformat=sample_fmts=flt:channel_layouts=mono,atrim=start=${trimSec},asetpts=N/SR/TB,afade=t=in:d=${CUT_FADE_SEC}`, '-ar', String(SR), '-ac', '1', out];
}

/** ffmpeg args: take -> post chain (EQ/de-ess/comp -> dry + 7 % small room) -> pre-roll -> narration.wav */
export function postArgs(take: string, ir: string, out: string, o: { preRollSec: number; denoise?: boolean; chain?: string; wet?: number }): string[] {
  const chain = o.chain ?? VOICE_EQ_COMP, wet = o.wet ?? VOICE_ROOM.wet;
  const fc = [
    `[0:a]aformat=sample_fmts=flt:channel_layouts=mono,${o.denoise ? 'afftdn=nr=12:nf=-30,' : ''}${chain},asplit=2[dry][send]`,
    `[1:a]aresample=${SR},aformat=sample_fmts=flt:channel_layouts=mono[ir]`,
    `[send][ir]afir=gtype=none:irgain=1[room]`,
    `[dry][room]amix=inputs=2:weights=${(1 - wet).toFixed(3)} ${wet.toFixed(3)}:normalize=0:duration=first,adelay=${Math.round(o.preRollSec * 1000)}:all=1,alimiter=limit=0.95:level=false:latency=true[out]`,
  ];
  return ['-v', 'error', '-y', '-i', take, '-i', ir, '-filter_complex', fc.join(';'), '-map', '[out]', '-ar', String(SR), '-ac', '1', out];
}
