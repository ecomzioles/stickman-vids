// Re-mixes a finished episode's audio without re-rendering the picture: mutes spoken sound words under their
// sound effects (see soundWordMutes), re-masters, and re-muxes final.mp4. Usage: npx tsx scripts/remix.ts hf-007
import path from 'node:path';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { soundWordMutes } from '../src/pipeline/stages.ts';
import { buildStemMixArgs, masterTwoPass } from '../src/audio/mix.ts';
import { ffmpeg } from '../src/core/bins.ts';
import { loadConfig } from '../src/core/config.ts';

const ep = process.argv[2];
const out = path.join(process.cwd(), 'out', ep);
const tl = JSON.parse(readFileSync(path.join(out, 'timeline.json'), 'utf8'));
const words = JSON.parse(readFileSync(path.join(out, 'voice', 'words.json'), 'utf8'));
const mutes = soundWordMutes(words, tl.sfx, tl.fps);
if (!mutes.length) { console.log(`${ep}: nothing to mute`); process.exit(0); }
const narr = path.join(out, 'voice', 'narration.wav'), muted = path.join(out, 'voice', 'narration.muted.wav');
const expr = mutes.map(([a, b]) => `between(t,${a.toFixed(3)},${b.toFixed(3)})`).join('+');
execFileSync(ffmpeg(), ['-v', 'error', '-y', '-i', narr, '-af', `volume=enable='${expr}':volume=0`, muted]);
const bed = readdirSync(path.join(out, 'sfx')).find(f => f.startsWith('bed-'))!;
const rep = JSON.parse(readFileSync(path.join(out, 'audio.report.json'), 'utf8'));
const mix = path.join(out, 'mix_raw.wav'), master = path.join(out, 'master.wav');
execFileSync(ffmpeg(), buildStemMixArgs({ voiceWav: muted, bedWav: path.join(out, 'sfx', bed), stemWav: path.join(out, 'sfx', 'stem.wav'), fps: tl.fps, totalFrames: tl.totalFrames, bedGain: rep.bedGain ?? loadConfig().audio.bedGain, outWav: mix }));
const cfg = loadConfig();
const L = masterTwoPass(mix, master, { I: cfg.targets.lufs, TP: cfg.targets.truePeakDb, LRA: 7 });
if (!existsSync(path.join(out, 'video.mp4'))) throw new Error('video.mp4 missing');
execFileSync(ffmpeg(), ['-v', 'error', '-y', '-i', path.join(out, 'video.mp4'), '-i', master, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-af', 'alimiter=limit=0.82:attack=1:release=50:level=false,apad', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', path.join(out, 'final.mp4')]);
console.log(`${ep}: muted ${mutes.length} sound words, master ${L.i} LUFS / ${L.tp} dBTP, final.mp4 re-muxed`);
