import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT, CODE_VERSION, loadConfig } from '../core/config.ts';
import { StudioError, fail } from '../core/errors.ts';
import { run, sha, writeAtomic } from '../core/run.ts';
import { stage, type StageCtx } from '../core/stage.ts';
import { ffmpeg, ffprobe } from '../core/bins.ts';
import { VoiceLockSchema, type VoiceLock } from '../schema/voiceLock.ts';
import { narrationBlocks, type EpisodeInput } from '../timing/timeline.ts';
import { alignWords, validateTimings, rescaleToAudio, estimateTimings, type TimedWord } from '../timing/align.ts';
import { estimateF0, speechStats, compareFingerprint, type Fingerprint } from '../voice/measure.ts';
import { fakeSynth } from '../voice/fake.ts';
import { VOICE_CHAIN } from '../audio/mix.ts';
import type { Provider, SynthResult } from '../voice/types.ts';
import { composio } from '../voice/providers/composio.ts';
import { elevenlabs } from '../voice/providers/elevenlabs.ts';
import { openai } from '../voice/providers/openai.ts';
import { recorded } from '../voice/providers/recorded.ts';

export const LOCK_FILE = path.join(ROOT, 'voice.lock.json');

let filterList: string | null = null;
function hasFilter(name: string): boolean {
  if (filterList === null) { try { filterList = execFileSync(ffmpeg(), ['-hide_banner', '-filters'], { encoding: 'utf8' }); } catch { filterList = ''; } }
  return new RegExp(`\\s${name}\\s`).test(filterList);
}

export function loadLock(): VoiceLock {
  if (!existsSync(LOCK_FILE)) fail('E_VOICE_LOCK', 'voice', 'voice.lock.json is missing; there is no locked narrator yet', 'Run `npm run voice:pick` to choose and lock the one series voice');
  let raw: unknown;
  try { raw = JSON.parse(readFileSync(LOCK_FILE, 'utf8')); } catch (e) { fail('E_VOICE_LOCK', 'voice', 'voice.lock.json is not valid JSON', 'Restore it from git or re-run `npm run voice:pick`', e); }
  const r = VoiceLockSchema.safeParse(raw);
  if (!r.success) fail('E_VOICE_LOCK', 'voice', 'voice.lock.json is invalid: ' + r.error.issues.slice(0, 5).map(i => `${i.path.join(' › ')}: ${i.message}`).join('; '), 'Fix the listed fields or re-run `npm run voice:pick`');
  return r.data;
}

/** Identity of the voice TAKE: only what the TTS engine receives. Changing tempo or mastering never buys a new take. */
export function voiceHash(ttsText: string, lock: VoiceLock, placeholder: boolean): string {
  const s = lock.settings;
  return sha(ttsText, lock.mode, lock.voiceId, lock.modelId, String(lock.seed), JSON.stringify([s.stability, s.similarity_boost, s.style, s.use_speaker_boost]), placeholder ? 'placeholder' : 'human');
}
/** Cache key of the whole voice stage: the take plus how it is processed. */
export function voiceStageHash(take: string, lock: VoiceLock): string {
  return sha(take, JSON.stringify(lock.master), JSON.stringify(lock.targets), lock.alignment, CODE_VERSION);
}

export function scriptFor(ep: EpisodeInput) {
  const blocks = narrationBlocks(ep);
  // a scene spoken by another character is wrapped in a voice tag; the Kokoro step switches voice for it
  const voiceOf = new Map(ep.scenes.map(sc => [sc.id, (sc as { voice?: string }).voice]));
  const ttsText = blocks.map(b => { const v = voiceOf.get(b.id); return v && v !== 'narrator' ? `<voice name="${v}">${b.parsed.ttsText}</voice>` : b.parsed.ttsText; }).join(' ');
  const spoken = blocks.flatMap(b => b.parsed.spoken);
  return { blocks, ttsText, spoken };
}

/** Teleprompter text for a human narrator (mode "recorded"). */
export function teleprompter(ep: EpisodeInput): string {
  return narrationBlocks(ep).map(b => b.parsed.ttsText.replace(/<break time="[\d.]+s" \/>/g, '[pause]').replace(/([.?!…]) /g, '$1\n')).join('\n\n') + '\n';
}

function providerFor(lock: VoiceLock): Provider {
  switch (lock.mode) { case 'composio': return composio; case 'elevenlabs': return elevenlabs; case 'openai': return openai; case 'recorded': return recorded; }
}

async function probeDuration(file: string): Promise<number> {
  const r = await run(ffprobe(), ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { stage: 'voice', timeoutMs: 30_000 });
  const d = parseFloat(r.stdout.trim());
  if (!(d > 0)) fail('E_AUDIO_DECODE', 'voice', `Could not read the duration of ${path.basename(file)}`, 'The voice file is empty or corrupt; re-run the voice step');
  return d;
}

function f32(file: string, seconds?: number): Float32Array {
  const buf = execFileSync(ffmpeg(), ['-v', 'error', '-i', file, ...(seconds ? ['-t', String(seconds)] : []), '-f', 'f32le', '-ac', '1', '-ar', '16000', '-'], { maxBuffer: 1 << 29 });
  return new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.byteLength / 4));
}

export function forcedAlign(wav16: string, words: string[]): { words: TimedWord[]; oov: number } {
  let out: string;
  try {
    out = execFileSync('python3', [path.join(ROOT, 'scripts', 'align_ps.py')], { input: JSON.stringify({ wav: wav16, words }), maxBuffer: 64 << 20, timeout: 300_000 }).toString();
  } catch (e: any) {
    const msg = String(e?.stdout ?? '') + String(e?.stderr ?? e?.message ?? '');
    throw new StudioError('E_ALIGN', 'align', `Forced alignment failed: ${msg.slice(-400)}`, 'Install the aligner: `pip install pocketsphinx` (see `npm run doctor`)', e);
  }
  const j = JSON.parse(out);
  if (j.error) throw new StudioError('E_ALIGN', 'align', `Forced alignment failed: ${j.error}`, 'Run `npm run doctor`; make sure pocketsphinx is installed');
  return { words: j.words.map((w: any) => ({ w: w.w, start: w.start, end: w.end })), oov: j.oov.length };
}

export interface VoiceOut { words: TimedWord[]; durationSec: number; report: any; placeholder: boolean }

export async function voiceStage(ctx: StageCtx, ep: EpisodeInput, o: { placeholder: boolean; allowEstimated: boolean; epName: string }): Promise<VoiceOut> {
  const cfg = loadConfig();
  const lock = loadLock();
  const { ttsText, spoken, blocks } = scriptFor(ep);
  const hash = voiceHash(ttsText, lock, o.placeholder);
  const vdir = path.join(ctx.outDir, 'voice');
  await writeAtomic(path.join(vdir, 'script.json'), JSON.stringify({ blocks: blocks.map(b => ({ id: b.id, tts: b.parsed.ttsText, spoken: b.parsed.spoken })), spoken, ttsText, hash }, null, 2));
  await writeAtomic(path.join(vdir, 'script-for-recording.txt'), teleprompter(ep));
  const narration = path.join(vdir, 'narration.wav'), wordsFile = path.join(vdir, 'words.json'), reportFile = path.join(vdir, 'report.json');
  await stage(ctx, 'voice', voiceStageHash(hash, lock), [narration, wordsFile, reportFile], async () => {
    const pre = lock.master.preRollSec;
    let synth: SynthResult;
    if (o.placeholder) {
      const f = fakeSynth(ttsText.replace(/<\/?voice[^>]*>/g, ''));
      synth = { audio: f.wav, ext: 'wav', words: f.words, source: 'provider', requests: 0 };
    } else synth = await providerFor(lock).synth(ttsText, lock, { outDir: ctx.outDir, hash });
    const rawFile = path.join(vdir, `raw.${synth.ext}`);
    if (!existsSync(rawFile) || lock.mode !== 'composio' || o.placeholder) await writeAtomic(rawFile, synth.audio);
    // natural 1x pace: master.tempo stays 1.0 (no time-stretch, which made the voice sound lowered and artificial)
    let srcFile = rawFile;
    const tempo = o.placeholder ? 1 : (lock.master.tempo ?? 1);
    if (Math.abs(tempo - 1) > 0.005) {
      srcFile = path.join(vdir, 'paced.wav');
      const filt = hasFilter('rubberband') ? `rubberband=tempo=${tempo}:pitchq=quality` : `atempo=${tempo}`;
      await run(ffmpeg(), ['-v', 'error', '-y', '-i', rawFile, '-af', filt, '-ar', '48000', '-ac', '1', srcFile], { stage: 'voice' });
    }
    const wav16 = path.join(vdir, 'raw16k.wav');
    await run(ffmpeg(), ['-v', 'error', '-y', '-i', srcFile, '-ac', '1', '-ar', '16000', '-sample_fmt', 's16', wav16], { stage: 'voice' });
    const rawDur = await probeDuration(wav16);
    // ---- alignment chain: provider -> forced (pocketsphinx) -> estimated (flag only)
    let alignmentSource = 'provider', words: TimedWord[] | null = null, matchRate = 0, interpolated = 0, oov = 0;
    if (synth.words?.length) {
      const r = alignWords(spoken, synth.words); words = r.words; matchRate = r.matchRate; interpolated = r.interpolated;
      if (r.lowConfidence) { ctx.log('voice', 'warn', `provider alignment match ${r.matchRate.toFixed(2)} is low; trying forced alignment`); words = null; }
    }
    if (!words) {
      try {
        const fa = forcedAlign(wav16, spoken);
        const r = alignWords(spoken, fa.words); oov = fa.oov;
        words = r.words; matchRate = r.matchRate; interpolated = r.interpolated; alignmentSource = 'forced';
        if (r.matchRate < 0.6) throw new StudioError('E_ALIGN_LOW', 'align', `Forced alignment matched only ${(r.matchRate * 100).toFixed(0)}% of the script`, 'The audio may not contain the script; check voice/raw.* and re-run the voice step');
      } catch (e) {
        if (!o.allowEstimated) throw e;
        ctx.log('voice', 'warn', `forced alignment failed (${(e as Error).message}); using estimated timing`);
        words = estimateTimings(spoken, rawDur); alignmentSource = 'estimated'; matchRate = 0;
      }
    }
    let errs = validateTimings(words, rawDur);
    const lastEnd = words[words.length - 1].end;
    if (lastEnd > rawDur + 0.5) {
      if (lastEnd > rawDur + 3) fail('E_ALIGN', 'align', `Word timings run ${(lastEnd - rawDur).toFixed(1)} s past the audio`, 'Re-run the voice step; if it repeats, check voice/raw.*');
      words = rescaleToAudio(words, rawDur); ctx.log('voice', 'warn', 'rescaled word timings to the real audio length');
      errs = validateTimings(words, rawDur);
    }
    if (errs.length) fail('E_ALIGN', 'align', `Invalid word timings: ${errs.slice(0, 3).join('; ')}`, 'Re-run with --force voice');
    const stats = speechStats(words);
    const [wmin, wmax] = lock.targets.wpm;
    if (!o.placeholder) {
      if (stats.wpm < 115 || stats.wpm > 215) fail('E_VOICE_PACE', 'voice', `The narration pace is ${stats.wpm.toFixed(0)} wpm (allowed 115-215)`, 'Re-run the voice step for a fresh take (--force voice); the narrator reads at natural 1x speed');
      if (stats.wpm < wmin || stats.wpm > wmax) ctx.log('voice', 'warn', `pace ${stats.wpm.toFixed(0)} wpm is outside the ${wmin}-${wmax} target`);
    }
    // ---- voice chain + pre-roll
    const chain = `${lock.master.denoise ? 'afftdn=nr=12:nf=-30,' : ''}${VOICE_CHAIN},adelay=${Math.round(pre * 1000)}:all=1`;
    const tmp = narration.replace(/\.wav$/, `.tmp-${process.pid}.wav`);
    await run(ffmpeg(), ['-v', 'error', '-y', '-i', srcFile, '-ar', '48000', '-ac', '1', '-af', chain, tmp], { stage: 'voice' });
    const { renameSync } = await import('node:fs'); renameSync(tmp, narration);
    const shifted = words.map((w, i) => ({ w: w.w, start: +(w.start + pre).toFixed(4), end: +(w.end + pre).toFixed(4), idx: i }));
    // ---- fingerprint + drift guard
    const f0 = estimateF0(f32(narration, 60), 16000);
    const fp: Fingerprint = { f0Median: +f0.median.toFixed(1), f0P10: +f0.p10.toFixed(1), f0P90: +f0.p90.toFixed(1), wpm: +stats.wpm.toFixed(1) };
    let drift: string[] = [];
    if (!o.placeholder) {
      const [lo, hi] = lock.targets.f0MedianHz;
      if (fp.f0Median < lo * 0.9 || fp.f0Median > hi * 1.1) ctx.log('voice', 'warn', `median pitch ${fp.f0Median} Hz is outside the ${lo}-${hi} Hz target`);
      if (lock.fingerprint) {
        drift = compareFingerprint(fp, lock.fingerprint);
        if (drift.length) fail('E_VOICE_DRIFT', 'voice', `The voice does not match the locked narrator: ${drift.join('; ')}`, 'Do not mix voices. Re-run the voice step for a fresh take (--force voice), or re-pick with `npm run voice:pick -- --replace`');
      } else {
        const lj = JSON.parse(readFileSync(LOCK_FILE, 'utf8'));
        lj.fingerprint = { ...fp, episode: o.epName };
        writeFileSync(LOCK_FILE, JSON.stringify(lj, null, 2) + '\n');
        ctx.log('voice', 'warn', `» first episode with this voice: fingerprint locked (F0 ${fp.f0Median} Hz, ${fp.wpm} wpm)`);
      }
    }
    const report = {
      provider: o.placeholder ? 'placeholder' : lock.mode, voiceId: lock.voiceId, voiceName: lock.voiceName, modelId: lock.modelId,
      requests: synth.requests, characters: ttsText.length, alignmentSource, matchRate: +matchRate.toFixed(3), interpolated, oovWords: oov,
      tempo, wpm: fp.wpm, f0: fp, lockFingerprint: lock.fingerprint, drift, wer: null, werNote: 'no ASR in this environment; forced alignment verifies word order',
      rawDurationSec: +rawDur.toFixed(3), narrationDurationSec: +(rawDur + pre).toFixed(3), placeholder: o.placeholder,
      publishable: !o.placeholder && alignmentSource !== 'estimated', hash,
    };
    await writeAtomic(wordsFile, JSON.stringify(shifted));
    await writeAtomic(reportFile, JSON.stringify(report, null, 2));
    void cfg;
  });
  const words = JSON.parse(readFileSync(wordsFile, 'utf8')) as TimedWord[];
  const report = JSON.parse(readFileSync(reportFile, 'utf8'));
  return { words, durationSec: await probeDuration(narration), report, placeholder: !!report.placeholder };
}
