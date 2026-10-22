// src/audio/sfx.ts -- synthesised placeholder sound effects, no downloads.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { ffmpeg } from '../core/bins.ts';

export const SR = 48000;
export type SfxCue = 'knock' | 'ding' | 'buzz' | 'whoosh' | 'thump' | 'drone' | 'notify' | 'sent' | 'riser' | 'heartbeat' | 'click';
export const SFX_CUES: SfxCue[] = ['knock', 'ding', 'buzz', 'whoosh', 'thump', 'drone', 'notify', 'sent', 'riser', 'heartbeat', 'click'];

interface Recipe { lavfi: string; af?: string }
const ae = (expr: string, d: number) => `aevalsrc='${expr}':s=${SR}:d=${d}`;

export const RECIPES: Record<SfxCue, Recipe> = {
  knock:     { lavfi: ae('(sin(2*PI*95*t)*exp(-t*26)*0.6+(random(0)*2-1)*exp(-t*220)*0.3)', 0.35), af: 'lowpass=f=2400' },
  ding:      { lavfi: ae('(sin(2*PI*880*t)*exp(-t*3.5)*0.6+sin(2*PI*1760*t)*exp(-t*6)*0.25+sin(2*PI*2640*t)*exp(-t*9)*0.1)', 1.6) },
  buzz:      { lavfi: ae('sgn(sin(2*PI*180*t))*0.22*lt(mod(t,0.34),0.14)*(1-0.4*mod(t,0.34)/0.14)', 0.7), af: 'lowpass=f=1400,afade=t=out:st=0.6:d=0.1' },
  whoosh:    { lavfi: `anoisesrc=d=1.2:c=pink:r=${SR}:a=0.7:seed=7`, af: 'highpass=f=300,lowpass=f=5000,afade=t=in:st=0:d=0.5,afade=t=out:st=0.5:d=0.7,tremolo=f=3:d=0.2' },
  thump:     { lavfi: ae('sin(2*PI*52*t)*exp(-t*14)*0.7+sin(2*PI*104*t)*exp(-t*30)*0.2', 0.5) },
  drone:     { lavfi: ae('0.5*(sin(2*PI*55*t)+0.6*sin(2*PI*58*t)+0.3*sin(2*PI*110.5*t))*(0.7+0.3*sin(2*PI*0.07*t))', 30), af: 'lowpass=f=400,volume=0.6' },
  notify:    { lavfi: ae('if(lt(t,0.11),sin(2*PI*1175*t)*exp(-t*16),sin(2*PI*1568*(t-0.11))*exp(-(t-0.11)*13))*0.35', 0.5) },
  sent:      { lavfi: ae('sin(2*PI*(700*t+1800*t*t))*exp(-t*16)*0.3', 0.25) },
  riser:     { lavfi: ae('sin(2*PI*(70*t+45*t*t))*min(1,t/2.2)*0.45+0.08*(random(0)*2-1)*min(1,t/2.2)', 3), af: 'lowpass=f=1800,afade=t=out:st=2.8:d=0.2' },
  heartbeat: { lavfi: ae('(sin(2*PI*55*t)*exp(-30*mod(t,0.9))*lt(mod(t,0.9),0.2)+0.7*sin(2*PI*50*t)*exp(-30*(mod(t,0.9)-0.22))*gte(mod(t,0.9),0.22)*lt(mod(t,0.9),0.45))*0.7', 3.6) },
  click:     { lavfi: ae('(random(0)*2-1)*exp(-t*900)*0.4', 0.05) },
};

/** Returns the path to the wav for a cue: a user override in overrideDir wins, else a synthesised file in outDir. */
export function ensureSfx(cue: SfxCue, outDir: string, overrideDir?: string): string {
  if (overrideDir) { const o = join(overrideDir, `${cue}.wav`); if (existsSync(o)) return o; }
  mkdirSync(outDir, { recursive: true });
  const out = join(outDir, `${cue}.wav`);
  if (existsSync(out)) return out;
  const r = RECIPES[cue];
  if (!r) throw new Error(`unknown sfx cue "${cue}"`);
  const tmp = join(outDir, `${cue}.tmp-${process.pid}.wav`);
  const args = ['-v', 'error', '-y', '-f', 'lavfi', '-i', r.lavfi, ...(r.af ? ['-af', r.af] : []), '-ac', '1', tmp];
  execFileSync(ffmpeg(), args, { stdio: 'pipe' });
  renameSync(tmp, out);
  return out;
}
