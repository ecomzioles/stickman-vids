// src/audio/mix.ts -- voice + ducked drone bed + scheduled SFX -> master -> mux
import { execFileSync, spawnSync } from 'node:child_process';
import { ffmpeg } from '../core/bins.ts';

export interface MixEvent { cue: string; frame: number; gainDb: number }
export interface MixInput {
  voiceWav: string; droneWav: string; sfxFiles: Record<string, string>; events: MixEvent[];
  fps: number; totalFrames: number; bedGain?: number; outWav: string;
}

export const VOICE_CHAIN = 'highpass=f=70,lowshelf=f=140:g=1.5,deesser=i=0.25:m=0.5:f=0.5,acompressor=threshold=-18dB:ratio=2:attack=12:release=160:makeup=1.5,aecho=1:1:23|41:0.07|0.05,alimiter=limit=0.9';
export const VOICE_CHAIN_NO_DEESSER = VOICE_CHAIN.replace('deesser=i=0.25:m=0.5:f=0.5,', '');

/** V2 mix: voice + kit bed (ducked under the voice by sidechain, pre-shaped for duckBefore) + one rendered Foley stem. */
export function buildStemMixArgs(m: { voiceWav: string; bedWav: string; stemWav: string; fps: number; totalFrames: number; bedGain: number; outWav: string }): string[] {
  const T = (m.totalFrames / m.fps).toFixed(3);
  const f = [
    `[0:a]aresample=48000,aformat=channel_layouts=stereo,apad=whole_dur=${T},atrim=0:${T},asetpts=N/SR/TB,asplit=2[vo][vosc]`,
    `[1:a]aresample=48000,atrim=0:${T},asetpts=N/SR/TB,aformat=channel_layouts=stereo,volume=${m.bedGain}[bed]`,
    `[bed][vosc]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=450:makeup=1[ducked]`,
    `[2:a]aresample=48000,aformat=channel_layouts=stereo,apad=whole_dur=${T},atrim=0:${T}[fx]`,
    `[vo][ducked][fx]amix=inputs=3:normalize=0:duration=first,atrim=0:${T},alimiter=limit=0.9[mix]`,
  ];
  return ['-v', 'error', '-y', '-i', m.voiceWav, '-i', m.bedWav, '-i', m.stemWav, '-filter_complex', f.join(';'), '-map', '[mix]', '-ar', '48000', m.outWav];
}

export function buildMixArgs(m: MixInput): string[] {
  const T = (m.totalFrames / m.fps).toFixed(3);
  const cues = [...new Set(m.events.map(e => e.cue))].filter(c => m.sfxFiles[c]);
  const args: string[] = ['-v', 'error', '-y', '-i', m.voiceWav, '-stream_loop', '-1', '-i', m.droneWav];
  cues.forEach(c => args.push('-i', m.sfxFiles[c]));
  const idx = (c: string) => 2 + cues.indexOf(c);
  const f: string[] = [];
  f.push(`[0:a]aresample=48000,aformat=channel_layouts=stereo,apad=whole_dur=${T},atrim=0:${T},asetpts=N/SR/TB,asplit=2[vo][vosc]`);
  f.push(`[1:a]aresample=48000,atrim=0:${T},asetpts=N/SR/TB,aformat=channel_layouts=stereo,volume=${m.bedGain ?? 0.55}[bed]`);
  f.push(`[bed][vosc]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=450:makeup=1[ducked]`);
  const labels: string[] = ['[vo]', '[ducked]'];
  // each event needs its own copy of the cue input: split per cue
  const evs = m.events.filter(e => m.sfxFiles[e.cue] && (e.frame / m.fps) < Number(T) - 0.05);
  const perCue = new Map<string, number>();
  evs.forEach(e => perCue.set(e.cue, (perCue.get(e.cue) ?? 0) + 1));
  const splitLabels = new Map<string, string[]>();
  for (const [c, n] of perCue) {
    const ls = Array.from({ length: n }, (_, k) => `[s_${c}_${k}]`);
    splitLabels.set(c, ls);
    f.push(`[${idx(c)}:a]aresample=48000,aformat=channel_layouts=stereo${n > 1 ? `,asplit=${n}` : ''}${ls.join('')}`);
  }
  const used = new Map<string, number>();
  evs.forEach((e, k) => {
    const ms = Math.max(0, Math.round((e.frame / m.fps) * 1000));
    const u = used.get(e.cue) ?? 0; used.set(e.cue, u + 1);
    f.push(`${splitLabels.get(e.cue)![u]}adelay=${ms}|${ms},volume=${e.gainDb}dB[e${k}]`);
    labels.push(`[e${k}]`);
  });
  f.push(`${labels.join('')}amix=inputs=${labels.length}:normalize=0:duration=longest,atrim=0:${T},alimiter=limit=0.9[mix]`);
  args.push('-filter_complex', f.join(';'), '-map', '[mix]', '-ar', '48000', m.outWav);
  return args;
}

export interface Loudness { i: number; tp: number; lra: number }
export function measureLoudness(file: string): Loudness {
  const r = spawnSync(ffmpeg(), ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 64 << 20 });
  const out = r.stderr ?? '';
  const summary = out.slice(out.lastIndexOf('Summary:'));
  const grab = (re: RegExp) => { const m = [...summary.matchAll(re)].pop(); return m ? parseFloat(m[1]) : NaN; };
  return { i: grab(/I:\s+(-?\d+(?:\.\d+)?) LUFS/g), lra: grab(/LRA:\s+(-?\d+(?:\.\d+)?) LU/g), tp: grab(/Peak:\s+(-?\d+(?:\.\d+)?) dBFS/g) };
}

/** Two-pass loudnorm (linear) to -14 LUFS / -1.5 dBTP. Returns the loudness of the result. */
export function masterTwoPass(inWav: string, outWav: string, t = { I: -14, TP: -1.5, LRA: 7 }): Loudness {
  const p1 = spawnSync(ffmpeg(), ['-hide_banner', '-nostats', '-i', inWav, '-af', `loudnorm=I=${t.I}:TP=${t.TP}:LRA=${t.LRA}:print_format=json`, '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 64 << 20 });
  const m = /\{[\s\S]*?"target_offset"[\s\S]*?\}/.exec(p1.stderr ?? '');
  if (!m) throw new Error('loudnorm pass 1 produced no JSON: ' + (p1.stderr ?? '').slice(-400));
  const j = JSON.parse(m[0]);
  const af = `loudnorm=I=${t.I}:TP=${t.TP}:LRA=${t.LRA}:measured_I=${j.input_i}:measured_TP=${j.input_tp}:measured_LRA=${j.input_lra}:measured_thresh=${j.input_thresh}:offset=${j.target_offset}:linear=true:print_format=summary`;
  execFileSync(ffmpeg(), ['-v', 'error', '-y', '-i', inWav, '-af', af, '-ar', '48000', outWav], { stdio: 'pipe' });
  return measureLoudness(outWav);
}

export function muxArgs(videoMp4: string, audioWav: string, out: string, meta: Record<string, string> = {}): string[] {
  const md = Object.entries(meta).flatMap(([k, v]) => ['-metadata', `${k}=${v}`]);
  return ['-v', 'error', '-y', '-i', videoMp4, '-i', audioWav, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2', ...md, '-movflags', '+faststart', '-shortest', out];
}
