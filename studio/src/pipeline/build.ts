import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ROOT, loadConfig, CODE_VERSION } from '../core/config.ts';
import { sha, writeAtomic } from '../core/run.ts';
import { fail } from '../core/errors.ts';
import { makeLogger } from '../core/logger.ts';
import type { StageCtx } from '../core/stage.ts';
import { loadEpisode } from '../schema/semantic.ts';
import { doctorLight } from '../doctor.ts';
import { voiceStage, scriptFor, loadLock } from './voiceStage.ts';
import { timelineStage, audioStage, renderStage, muxStage } from './stages.ts';
import { runQa } from '../qa/qa.ts';
import type { EpisodeInput } from '../timing/timeline.ts';

export function epName(file: string) { return path.basename(file).replace(/\.json$/, ''); }
export function outDirFor(file: string) { return path.join(ROOT, 'out', epName(file)); }

/** Content hash of every file the renderer uses (src/, public/, remotion version). */
export function sourceHash(): string {
  const parts: string[] = [];
  const walk = (d: string) => { for (const f of readdirSync(d).sort()) { const p = path.join(d, f); const st = statSync(p); if (st.isDirectory()) walk(p); else parts.push(path.relative(ROOT, p), sha(readFileSync(p))); } };
  walk(path.join(ROOT, 'src')); walk(path.join(ROOT, 'public'));
  const req = createRequire(import.meta.url);
  parts.push((req('remotion/package.json') as { version: string }).version, CODE_VERSION);
  return sha(parts.join('|'));
}

export interface BuildOpts { placeholder?: boolean; allowEstimated?: boolean; force?: string[]; dryRun?: boolean; verbose?: boolean; json?: boolean; skipQa?: boolean; concurrency?: number }

export async function buildEpisode(file: string, o: BuildOpts = {}) {
  const t0 = Date.now();
  doctorLight();
  const cfg = loadConfig();
  const outDir = outDirFor(file);
  const log = makeLogger(outDir, { verbose: o.verbose, json: o.json });
  const placeholder = !!o.placeholder || process.env.NODE_ENV === 'test';
  const { episode, warnings, spokenWords, estSec } = loadEpisode(path.resolve(file), { bannedTerms: cfg.bannedTerms });
  for (const w of warnings) log('validate', 'warn', w);
  log('validate', 'warn', `» ${epName(file)}: ${episode.scenes.length} scenes, ${spokenWords} spoken words, about ${estSec.toFixed(0)} s`);
  const ep = episode as unknown as EpisodeInput;
  const planned: string[] = [];
  const ctx: StageCtx = { outDir, force: new Set(o.force ?? []), log, dryRun: o.dryRun, planned };
  if (o.dryRun) {
    const { ttsText } = scriptFor(ep); const lock = loadLock();
    log('plan', 'warn', `» voice: ${placeholder ? 'placeholder' : lock.mode} · ${ttsText.length} characters (about $${((ttsText.length / 1000) * 0.1).toFixed(2)} if a new take is needed)`);
  }
  const voice = await voiceStage(ctx, ep, { placeholder, allowEstimated: !!o.allowEstimated, epName: epName(file) });
  if (o.dryRun && !existsSync(path.join(outDir, 'voice', 'words.json'))) { log('plan', 'warn', `» would run: voice, timeline, audio, render, mux, qa`); return { outDir, dryRun: true, planned: ['voice', 'timeline', 'audio', 'render', 'mux', 'qa'] }; }
  const tl = await timelineStage(ctx, ep, voice.words);
  const srcHash = sourceHash();
  const [aud, video] = await Promise.all([
    audioStage(ctx, tl, path.join(outDir, 'voice', 'narration.wav')),
    renderStage(ctx, tl, { placeholder: voice.placeholder, srcHash, concurrency: o.concurrency }),
  ]);
  if (o.dryRun) { log('plan', 'warn', `» would run: ${planned.join(', ') || 'nothing (all cached)'}`); return { outDir, dryRun: true, planned }; }
  const meta: Record<string, string> = { title: `${episode.series.tag} — Night ${episode.series.night}`, comment: voice.placeholder ? 'PLACEHOLDER VOICE - TEST ONLY' : `voice=${voice.report.voiceName ?? voice.report.voiceId}` };
  const final = await muxStage(ctx, video, aud.master, meta);
  let qa: { errors: number; warnings: number; gates: any[] } | null = null;
  if (!o.skipQa) {
    qa = await runQa(outDir, { placeholder: voice.placeholder });
    for (const g of qa.gates.filter(x => x.status === 'warn')) log('qa', 'warn', `${g.id} ${g.name}: ${g.value}`);
    for (const g of qa.gates.filter(x => x.status === 'error')) log('qa', 'error', `${g.id} ${g.name}: ${g.value} (needs ${g.threshold})`);
  }
  const publishable = !voice.placeholder && voice.report.publishable && (qa ? qa.errors === 0 : false);
  await writeAtomic(path.join(outDir, 'meta.json'), JSON.stringify({
    episode: epName(file), series: episode.series, poll: episode.poll, final: path.relative(ROOT, final), durationSec: tl.totalFrames / tl.fps,
    loudness: aud.loudness, voice: { placeholder: voice.placeholder, provider: voice.report.provider, voiceId: voice.report.voiceId, voiceName: voice.report.voiceName, f0: voice.report.f0, requests: voice.report.requests },
    qa: qa ? { errors: qa.errors, warnings: qa.warnings } : null, publishable, builtAt: new Date().toISOString(), buildSec: Math.round((Date.now() - t0) / 1000),
  }, null, 2));
  if (qa && qa.errors) fail('E_QA_GATE', 'qa', `${qa.errors} QA gate(s) failed:\n` + qa.gates.filter(g => g.status === 'error').map(g => `  ${g.id} ${g.name}: ${g.value} (needs ${g.threshold})`).join('\n'), 'Open out/<episode>/qa.json and contact.png; fix the listed problems and re-run');
  return { outDir, final, durationSec: tl.totalFrames / tl.fps, loudness: aud.loudness, qa, publishable, sizeMb: statSync(final).size / 1e6, seconds: (Date.now() - t0) / 1000 };
}
