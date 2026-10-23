import { readFileSync, existsSync, renameSync, statSync, readdirSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { ROOT, CODE_VERSION, loadConfig } from '../core/config.ts';
import { StudioError, fail } from '../core/errors.ts';
import { run, sha, writeAtomic, fileSha } from '../core/run.ts';
import { stage, type StageCtx } from '../core/stage.ts';
import { ffmpeg, ffprobe } from '../core/bins.ts';
import { compileTimeline, DEFAULT_CFG, type EpisodeInput, type Timeline } from '../timing/timeline.ts';
import { DEFAULT_CHUNK_OPTS } from '../timing/captions.ts';

/** Content hash of the given src/ folders (cache keys for stages whose output depends on that code). */
export function codeHash(dirs: string[]): string {
  const parts: string[] = [];
  for (const d of dirs) {
    const dir = path.join(ROOT, 'src', d);
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir).filter(f => f.endsWith('.ts') || f.endsWith('.tsx')).sort()) parts.push(f, readFileSync(path.join(dir, f), 'utf8'));
  }
  return sha(...parts);
}
import type { TimedWord } from '../timing/align.ts';
import { buildStemMixArgs } from '../audio/mix.ts';
const hashNum = (t: string) => { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
import { buildMixArgs, masterTwoPass, measureLoudness, muxArgs } from '../audio/mix.ts';
import { renderVideo, concurrencyFor, closeBrowser, type GlMode } from '../render/remotion.ts';

const fmt = (f: number, fps: number) => { const s = f / fps; return `${String(Math.floor(s / 60)).padStart(2, '0')}:${(s % 60).toFixed(2).padStart(5, '0')}`; };

export function cueTable(tl: Timeline): string {
  const rows: string[] = [];
  for (const s of tl.scenes) rows.push(`${fmt(s.from, tl.fps)}  f${String(s.from).padStart(5)}  ${s.id.padEnd(10)} scene      ${s.scene} cam=${s.cam} clock=${s.clock}${s.clockFlash ? ' FLASH' : ''} ${s.transition !== 'cut' ? 'transition=' + s.transition : ''}`);
  for (const c of tl.cues) rows.push(`${fmt(c.frame, tl.fps)}  f${String(c.frame).padStart(5)}  ${c.sceneId.padEnd(10)} ${c.kind.padEnd(10)} ${Object.entries(c.args).filter(([k]) => k !== 'dockAfterFrames').map(([k, v]) => `${k}=${JSON.stringify(v)}`).join(' ')}`);
  for (const e of tl.sfx) rows.push(`${fmt(e.frame, tl.fps)}  f${String(e.frame).padStart(5)}  ${e.sceneId.padEnd(10)} sfx        ${e.cue} ${e.gainDb}dB`);
  rows.push(`${fmt(tl.poll.from, tl.fps)}  f${String(tl.poll.from).padStart(5)}  __poll     poll       "${tl.poll.spec.question}"`);
  rows.push(`${fmt(tl.teaser.from, tl.fps)}  f${String(tl.teaser.from).padStart(5)}  __teaser   teaser     NIGHT ${tl.teaser.nextNight}`);
  rows.push(`${fmt(tl.totalFrames, tl.fps)}  f${String(tl.totalFrames).padStart(5)}  end`);
  return rows.sort().join('\n') + '\n';
}

export async function timelineStage(ctx: StageCtx, ep: EpisodeInput, words: TimedWord[]): Promise<Timeline> {
  const cfg = loadConfig();
  const tcfg = { ...DEFAULT_CFG, fps: cfg.fps, sceneLeadSec: cfg.sceneLeadSec, minSceneFrames: cfg.limits.minSceneFrames, endHoldSec: cfg.endHoldSec, tailFrames: cfg.sceneTailFrames, chunk: { ...DEFAULT_CHUNK_OPTS, fps: cfg.fps, minFrames: cfg.limits.minCaptionFrames } };
  const out = path.join(ctx.outDir, 'timeline.json');
  // the code that places cues and sounds is part of the key: a fix in src/timing or src/audio rebuilds the timeline
  const h = sha(JSON.stringify(words), JSON.stringify(ep), JSON.stringify(tcfg), CODE_VERSION, codeHash(['timing', 'audio', 'pipeline']));
  await stage(ctx, 'timeline', h, [out, path.join(ctx.outDir, 'cues.txt')], async () => {
    let tl: Timeline;
    try { tl = compileTimeline(ep, words, tcfg, { width: cfg.width, height: cfg.height }); }
    catch (e) {
      const m = (e as Error).message;
      if (/bad anchor/.test(m)) fail('E_TIMELINE_ANCHOR', 'timeline', m, 'Use start, end, w<k> or t<seconds> for "at"');
      if (/timed words/.test(m)) fail('E_ALIGN_COUNT', 'timeline', m, 'Internal: the voice words do not match the script. Re-run with --force voice');
      throw e;
    }
    // self-heal: merge caption chunks shorter than minCaptionFrames into the previous one when it fits
    for (const w of tl.warnings) ctx.log('timeline', 'warn', w);
    await writeAtomic(out, JSON.stringify(tl));
    await writeAtomic(path.join(ctx.outDir, 'cues.txt'), cueTable(tl));
  });
  return JSON.parse(readFileSync(out, 'utf8'));
}

function overridesListing(dir: string): string {
  if (!existsSync(dir)) return '';
  return readdirSync(dir).filter(f => f.endsWith('.wav')).map(f => `${f}:${statSync(path.join(dir, f)).size}`).join(',');
}

/** Spoken sound words ("Knock. Knock.", "Tap.") that a real sound effect plays on top of: the narrator does not say them,
 *  the effect does. Returns [start, end] seconds to silence in the narration. */
export function soundWordMutes(words: { w: string; start: number; end: number }[], sfx: { cue: string; frame: number }[], fps: number): [number, number][] {
  const SOUND_WORD = /^(knock|tap|bang|thud|crunch|creak|thump)$/;
  const hits = sfx.filter(e => ['knock', 'glassTap', 'ironStep', 'thump', 'stomp'].includes(e.cue)).map(e => e.frame / fps);
  const out: [number, number][] = [];
  for (const w of words) {
    if (!SOUND_WORD.test(w.w.toLowerCase())) continue;
    if (!hits.some(t => t > w.start - 0.35 && t < w.end + 0.35)) continue;
    out.push([Math.max(0, w.start - 0.03), w.end + 0.08]);
  }
  return out;
}

export async function audioStage(ctx: StageCtx, tl: Timeline, narrationWavIn: string): Promise<{ master: string; loudness: { i: number; tp: number; lra: number } }> {
  const cfg = loadConfig();
  // the narrator never voices a sound the mix already plays: mute spoken "knock knock" under the real knocks
  let narrationWav = narrationWavIn;
  const wordsFile = path.join(path.dirname(narrationWavIn), 'words.json');
  if (existsSync(wordsFile)) {
    const mutes = soundWordMutes(JSON.parse(readFileSync(wordsFile, 'utf8')), tl.sfx as { cue: string; frame: number }[], tl.fps);
    if (mutes.length) {
      narrationWav = path.join(path.dirname(narrationWavIn), 'narration.muted.wav');
      const expr = mutes.map(([a, b]) => `between(t,${a.toFixed(3)},${b.toFixed(3)})`).join('+');
      await run(ffmpeg(), ['-v', 'error', '-y', '-i', narrationWavIn, '-af', `volume=enable='${expr}':volume=0`, narrationWav], { stage: 'audio' });
      ctx.log('audio', 'info', `muted ${mutes.length} spoken sound word(s) under their sound effects`);
    }
  }
  const sfxDir = path.join(ctx.outDir, 'sfx'), overrideDir = path.join(ROOT, 'public', 'sfx');
  const mixRaw = path.join(ctx.outDir, 'mix_raw.wav'), master = path.join(ctx.outDir, 'master.wav'), rep = path.join(ctx.outDir, 'audio.report.json');
  const h = sha(JSON.stringify(tl.sfx), String(tl.totalFrames), await fileSha(narrationWav), overridesListing(overrideDir), String(cfg.audio.bedGain), CODE_VERSION, codeHash(['audio']));
  await stage(ctx, 'audio', h, [master, rep], async () => {
    // V2 sound: one Foley stem (seeded variants, rooms, door side) + the style kit's ambient bed
    const { renderStem, renderBed, duckEnvelope } = await import('../audio/foley.ts');
    const { writeWav, env: envBuf } = await import('../audio/dsp.ts');
    mkdirSync(sfxDir, { recursive: true });
    const totalSec = tl.totalFrames / tl.fps;
    const seed = hashNum(ctx.outDir);
    const { stem, rows } = renderStem(tl.sfx, totalSec, tl.fps, seed, overrideDir);
    const stemWav = writeWav(path.join(sfxDir, 'stem.wav'), stem);
    const bedKind = (tl.series as { kit?: { bed?: string } }).kit?.bed ?? 'drone';
    const bedBuf = envBuf(renderBed(bedKind, totalSec + 1, seed), duckEnvelope(tl.sfx, tl.fps));
    const bedWav = writeWav(path.join(sfxDir, `bed-${bedKind}.wav`), bedBuf);
    await writeAtomic(path.join(ctx.outDir, 'sfx.report.json'), JSON.stringify({ bed: bedKind, events: rows, repeats: rows.filter(r => r.repeatOfPrevious && r.cue === 'knock').length }, null, 2));
    const files: Record<string, string> = { stem: stemWav, bed: bedWav };
    let bed = cfg.audio.bedGain;
    let L = { i: NaN, tp: NaN, lra: NaN };
    for (let attempt = 0; attempt < 3; attempt++) {
      const tmp = mixRaw.replace(/\.wav$/, `.tmp-${process.pid}.wav`);
      await run(ffmpeg(), buildStemMixArgs({ voiceWav: narrationWav, bedWav: files.bed, stemWav: files.stem, fps: tl.fps, totalFrames: tl.totalFrames, bedGain: bed, outWav: tmp }), { stage: 'audio', timeoutMs: cfg.timeouts.ffmpegMs })
        .catch(e => { throw new StudioError('E_AUDIO_MIX', 'audio', `The audio mix failed: ${(e as Error).message.slice(-600)}`, 'See log.jsonl; run `npm run doctor`', e); });
      renameSync(tmp, mixRaw);
      const tmpM = master.replace(/\.wav$/, `.tmp-${process.pid}.wav`);
      const tp = attempt === 0 ? cfg.targets.truePeakDb : -2.0;
      try { L = masterTwoPass(mixRaw, tmpM, { I: cfg.targets.lufs, TP: tp, LRA: 7 }); }
      catch (e) { throw new StudioError('E_LOUDNORM_JSON', 'audio', (e as Error).message, 'Run `npm run doctor` (ffmpeg loudnorm)', e); }
      renameSync(tmpM, master);
      const okI = Math.abs(L.i - cfg.targets.lufs) <= cfg.targets.lufsTolerance, okTp = L.tp <= -1.0;
      if (okI && okTp) break;
      ctx.log('audio', 'warn', `self-heal: loudness ${L.i} LUFS / peak ${L.tp} dBTP, re-mastering (attempt ${attempt + 2})`);
      if (!okI) bed = Math.max(0.2, bed - 0.1);
      if (attempt === 2) fail(!okI ? 'E_LOUDNESS' : 'E_PEAK', 'audio', `Master is ${L.i} LUFS / ${L.tp} dBTP after 3 attempts`, 'Check public/sfx overrides for very loud files; lower audio.bedGain');
    }
    await writeAtomic(rep, JSON.stringify({ loudness: L, bedGain: bed, events: tl.sfx.length, cues: Object.keys(files) }, null, 2));
  });
  return { master, loudness: JSON.parse(readFileSync(rep, 'utf8')).loudness };
}

export async function renderStage(ctx: StageCtx, tl: Timeline, o: { placeholder: boolean; srcHash: string; concurrency?: number; scale?: number }): Promise<string> {
  const cfg = loadConfig();
  const out = path.join(ctx.outDir, 'video.mp4');
  // scale 2 renders a 2160x3840 master (video_4k.mp4, for YouTube); video.mp4 is always the 1080x1920 file (QA, Instagram, TikTok)
  const scale = o.scale ?? cfg.render.scale ?? 1;
  const out4k = path.join(ctx.outDir, 'video_4k.mp4');
  const h = sha(JSON.stringify(tl), o.srcHash, String(o.placeholder), String(cfg.render.crf), 'bt709', String(scale), CODE_VERSION);
  await stage(ctx, 'render', h, scale > 1 ? [out, out4k] : [out], async () => {
    const glModes: GlMode[] = ['angle', 'swiftshader', 'swangle'];
    let conc = o.concurrency ?? concurrencyFor(cfg.render.concurrency);
    let last: unknown;
    for (let attempt = 0; attempt < 3; attempt++) {
      const tmp = out.replace(/\.mp4$/, `.tmp-${process.pid}.mp4`);
      let lastLog = 0;
      try {
        await renderVideo({ compId: 'Episode', inputProps: { timeline: tl, placeholderVoice: o.placeholder, debug: false }, out: tmp, crf: scale > 1 ? 17 : cfg.render.crf, concurrency: conc, gl: glModes[attempt], scale,
          onProgress: (p, fps) => { if (Date.now() - lastLog > 10_000) { lastLog = Date.now(); ctx.log('render', 'warn', `» ${(p * 100).toFixed(0)}% at ${fps.toFixed(1)} fps, about ${Math.round(((1 - p) * tl.totalFrames) / Math.max(fps, 0.1))} s left`); } } });
        if (scale > 1) {
          renameSync(tmp, out4k);
          await run(ffmpeg(), ['-v', 'error', '-y', '-i', out4k, '-vf', 'scale=1080:1920:flags=lanczos', '-c:v', 'libx264', '-preset', 'medium', '-crf', String(cfg.render.crf), '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', out], { stage: 'render', timeoutMs: cfg.timeouts.ffmpegMs });
        } else renameSync(tmp, out);
        await writeAtomic(path.join(ROOT, 'out', '.render-env.json'), JSON.stringify({ gl: glModes[attempt], concurrency: conc }, null, 2));
        return;
      } catch (e) {
        last = e;
        ctx.log('render', 'warn', `render attempt ${attempt + 1} failed (${(e as Error).message.slice(0, 300)}); retrying with gl=${glModes[attempt + 1] ?? '-'} concurrency=1`);
        conc = 1;
        await closeBrowser();
      }
    }
    throw new StudioError('E_RENDER', 'render', `Rendering failed 3 times: ${(last as Error)?.message?.slice(0, 1200)}`, 'Run `npm run doctor:deep`; then `npm run still -- <episode> --scene <id>` to find the scene that throws', last);
  });
  await closeBrowser();
  return out;
}

export async function probeStreams(file: string): Promise<any> {
  const r = await run(ffprobe(), ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file], { stage: 'qa', timeoutMs: 30_000 });
  return JSON.parse(r.stdout);
}

export async function muxStage(ctx: StageCtx, video: string, master: string, meta: Record<string, string>): Promise<string> {
  const out = path.join(ctx.outDir, 'final.mp4');
  const h = sha(await fileSha(video), await fileSha(master), JSON.stringify(meta));
  await stage(ctx, 'mux', h, [out], async () => {
    const tmp = out.replace(/\.mp4$/, `.tmp-${process.pid}.mp4`);
    await run(ffmpeg(), muxArgs(video, master, tmp, meta), { stage: 'mux' });
    const p = await probeStreams(tmp);
    const dv = parseFloat(p.streams.find((s: any) => s.codec_type === 'video')?.duration), da = parseFloat(p.streams.find((s: any) => s.codec_type === 'audio')?.duration);
    if (Math.abs(dv - da) > 0.08) {
      ctx.log('mux', 'warn', `self-heal: A/V durations ${dv} vs ${da}; padding/trimming audio`);
      const fixed = master.replace(/\.wav$/, '.fit.wav');
      await run(ffmpeg(), ['-v', 'error', '-y', '-i', master, '-af', `apad=whole_dur=${dv},atrim=0:${dv}`, fixed], { stage: 'mux' });
      await run(ffmpeg(), muxArgs(video, fixed, tmp, meta), { stage: 'mux' });
      const p2 = await probeStreams(tmp);
      const dv2 = parseFloat(p2.streams.find((s: any) => s.codec_type === 'video')?.duration), da2 = parseFloat(p2.streams.find((s: any) => s.codec_type === 'audio')?.duration);
      if (Math.abs(dv2 - da2) > 0.08) fail('E_AV_DURATION', 'mux', `Audio ${da2}s and video ${dv2}s differ after fixing`, 'Re-run with --force audio');
    }
    renameSync(tmp, out);
    // 4K delivery file for YouTube (same audio), when the render made a 4K master
    const v4 = path.join(path.dirname(video), 'video_4k.mp4');
    if (existsSync(v4)) {
      const out4 = path.join(ctx.outDir, 'final_4k.mp4');
      await run(ffmpeg(), [...muxArgs(v4, master, out4.replace(/\.mp4$/, '.tmp.mp4'), meta).slice(0, -1), out4.replace(/\.mp4$/, '.tmp.mp4')], { stage: 'mux' });
      renameSync(out4.replace(/\.mp4$/, '.tmp.mp4'), out4);
    }
  });
  return out;
}
