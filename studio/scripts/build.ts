import path from 'node:path';
import { cli } from '../src/cli.ts';
import { fail } from '../src/core/errors.ts';
import { loadConfig } from '../src/core/config.ts';
import { loadEpisode } from '../src/schema/semantic.ts';
import { scriptFor } from '../src/pipeline/voiceStage.ts';
import { buildEpisode, outDirFor } from '../src/pipeline/build.ts';
import type { EpisodeInput } from '../src/timing/timeline.ts';

cli(async (a) => {
  const file = a._[0];
  if (!file) fail('E_USAGE', 'validate', 'No episode file given', 'Usage: npm run build -- episodes/<name>.json');
  const cfg = loadConfig();
  if (a.flags['validate-only']) {
    const r = loadEpisode(path.resolve(file), { bannedTerms: cfg.bannedTerms, writerMode: !!a.flags.writer });
    for (const w of r.warnings) process.stdout.write(`WARN  ${w}\n`);
    process.stdout.write(`OK    ${file}: ${r.episode.scenes.length} scenes, ${r.spokenWords} spoken words, about ${r.estSec.toFixed(0)} s\n`);
    return;
  }
  if (a.flags['script-only']) {
    const r = loadEpisode(path.resolve(file), { bannedTerms: cfg.bannedTerms });
    const s = scriptFor(r.episode as unknown as EpisodeInput);
    process.stdout.write(`${s.ttsText}\n\n${s.spoken.length} spoken words, ${s.ttsText.length} characters, about ${r.estSec.toFixed(0)} s\n`);
    return;
  }
  const force = typeof a.flags.force === 'string' ? a.flags.force.split(',') : a.flags.force ? ['all'] : [];
  const r: any = await buildEpisode(file, {
    placeholder: !!a.flags['allow-placeholder-voice'], allowEstimated: !!a.flags['allow-estimated-timing'], force,
    dryRun: !!a.flags['dry-run'], verbose: !!a.flags.verbose, json: !!a.flags.json, skipQa: !!a.flags['skip-qa'],
    concurrency: a.flags.concurrency ? Number(a.flags.concurrency) : undefined,
  });
  if (a.flags.json) { process.stdout.write(JSON.stringify({ ok: true, ...r }) + '\n'); return; }
  if (r.dryRun) return;
  process.stdout.write(`\n✔ ${path.relative(process.cwd(), r.final)}\n  ${r.durationSec.toFixed(1)} s · ${r.sizeMb.toFixed(1)} MB · ${r.loudness.i} LUFS · QA ${r.qa ? `${r.qa.errors} errors, ${r.qa.warnings} warnings` : 'skipped'} · ${r.publishable ? 'publishable' : 'NOT publishable'} · built in ${r.seconds.toFixed(0)} s\n  Contact sheet: ${path.relative(process.cwd(), path.join(r.outDir, 'contact.png'))}\n`);
}, { errorDir: a => (a._[0] ? outDirFor(a._[0]) : null) });
