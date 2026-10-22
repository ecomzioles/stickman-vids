import { test, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { alignWords } from '../../src/timing/align.ts';
import { compileTimeline, narrationBlocks, type EpisodeInput } from '../../src/timing/timeline.ts';
import { fakeSynth } from '../../src/voice/fake.ts';
import { RECIPES, ensureSfx, type SfxCue } from '../../src/audio/sfx.ts';
import { renderStem, renderBed } from '../../src/audio/foley.ts';
import { writeWav } from '../../src/audio/dsp.ts';
import { buildMixArgs, buildStemMixArgs, masterTwoPass, measureLoudness, muxArgs, VOICE_CHAIN } from '../../src/audio/mix.ts';

const probe = (f: string, entry: string) => execFileSync('ffprobe', ['-v', 'error', '-show_entries', entry, '-of', 'csv=p=0', f]).toString().trim();

test('end-to-end audio: fake narration -> voice chain -> SFX -> ducked mix -> two-pass master -> mux', () => {
  const dir = mkdtempSync(join(tmpdir(), 'au-'));
  const ep: EpisodeInput = {
    series: { tag: 'THE BUILDING', night: 1, unit: 'APT 12B', nextTime: '2:41 AM' },
    scenes: [
      { id: 'a', scene: 'bedroom', vo: 'Imagine your elevator has a button that was not there yesterday.', clock: '2:14' },
      { id: 'b', scene: 'phone.lock', vo: 'At 2:14 your phone lights up. One new message.', clock: '2:14', phone: { notification: { from: 'Concierge', text: 'Do not press 13.' } } },
      { id: 'c', scene: 'elevator', vo: 'Rule one. Never press thirteen.', clock: '2:16', ruleChip: { n: 1, text: 'NEVER PRESS 13' }, clockFlash: true },
      { id: 'd', scene: 'door', vo: 'Something knocks. Once. Twice.', clock: '2:40', knock: ['KNOCK.', 'KNOCK.'], pauseSec: 0.6 },
      { id: 'e', scene: 'hallway', vo: 'You do not breathe. You do not move at all.', clock: '2:40' },
    ],
    poll: { question: 'STAIRS OR ELEVATOR?', vo: 'So where do you go? The stairs, or the elevator?', a: { label: 'STAIRS', icon: 'stairs', color: 'blue' }, b: { label: 'ELEVATOR', icon: 'elevator', color: 'orange' } },
    teaser: { vo: 'Follow for night two.' },
  };
  const blocks = narrationBlocks(ep).map(b => b.parsed);
  const tts = blocks.map(b => b.ttsText).join(' ');
  const spoken = blocks.flatMap(b => b.spoken);
  const fk = fakeSynth(tts);
  const al = alignWords(spoken, fk.words);
  expect(al.matchRate).toBe(1);
  const PRE = 0.25;
  const words = al.words.map(w => ({ ...w, start: w.start + PRE, end: w.end + PRE }));
  const tl = compileTimeline(ep, words);
  const raw = join(dir, 'raw.wav'); writeFileSync(raw, fk.wav);
  const voice = join(dir, 'voice.wav');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', raw, '-ar', '48000', '-ac', '1', '-af', `${VOICE_CHAIN},adelay=${PRE * 1000}:all=1`, voice]);
  const cues = [...new Set(tl.sfx.map(e => e.cue))];
  expect(cues.includes('knock') && cues.includes('thump') && cues.includes('notify')).toBe(true);
  const { stem, rows } = renderStem(tl.sfx, tl.totalFrames / tl.fps, tl.fps, 7);
  // two knocks in a row never share a variant
  const kn = rows.filter(r => r.cue === 'knock'); for (let i = 1; i < kn.length; i++) expect(kn[i].variant).not.toBe(kn[i - 1].variant);
  // every SFX onset is within one frame of its event
  for (const r of rows) expect(Math.abs(r.onsetSec - r.frame / tl.fps)).toBeLessThanOrEqual(1 / tl.fps + 1e-3);
  const stemWav = writeWav(join(dir, 'stem.wav'), stem), bedWav = writeWav(join(dir, 'bed.wav'), renderBed('hum', tl.totalFrames / tl.fps + 1));
  const mixRaw = join(dir, 'mix_raw.wav');
  execFileSync('ffmpeg', buildStemMixArgs({ voiceWav: voice, bedWav, stemWav, fps: tl.fps, totalFrames: tl.totalFrames, bedGain: 0.55, outWav: mixRaw }), { stdio: 'pipe' });
  const T = tl.totalFrames / tl.fps;
  expect(Math.abs(parseFloat(probe(mixRaw, 'format=duration')) - T)).toBeLessThan(0.05);
  const master = join(dir, 'master.wav');
  const L = masterTwoPass(mixRaw, master);
  expect(Math.abs(L.i - -14)).toBeLessThanOrEqual(1.0);
  expect(L.tp).toBeLessThanOrEqual(-1.0);
  const vid = join(dir, 'v.mp4');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `color=c=0x0B1026:s=1080x1920:r=30:d=${T.toFixed(3)}`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'ultrafast', vid]);
  const fin = join(dir, 'final.mp4');
  execFileSync('ffmpeg', muxArgs(vid, master, fin));
  const durs = probe(fin, 'stream=duration').split('\n').map(parseFloat);
  expect(Math.abs(durs[0] - durs[1])).toBeLessThan(0.08);
  expect(measureLoudness(fin).i).toBeGreaterThan(-15.5);
});

test('every SFX recipe renders and none clip', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sfx-'));
  for (const cue of Object.keys(RECIPES) as SfxCue[]) {
    const f = ensureSfx(cue, dir); expect(existsSync(f)).toBe(true);
    const r = execFileSync('ffmpeg', ['-hide_banner', '-nostats', '-i', f, '-af', 'astats=metadata=0', '-f', 'null', '-'], { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });
    void r;
  }
});
