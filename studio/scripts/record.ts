// npm run record -- <episode> --results results.json [--series series.json] [--memory memory.json]
// Turns publish results into the dashboard documents (posts/<id>, series/current, runs/log entry, metrics snapshot)
// and writes them as ArtifactData batch ops to out/<ep>/db-ops.json. Pure file in, file out: never calls the network.
import path from 'node:path';
import { readFileSync, existsSync } from 'node:fs';
import { cli } from '../src/cli.ts';
import { fail } from '../src/core/errors.ts';
import { writeAtomic } from '../src/core/run.ts';
import { loadConfig } from '../src/core/config.ts';
import { loadEpisode } from '../src/schema/semantic.ts';
import { outDirFor, epName } from '../src/pipeline/build.ts';

type PlatRes = { id?: string; url?: string; status?: string; error?: string; deferred?: boolean };
const readJson = (f: string | undefined, d: any) => (f && existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : d);

cli(async (a) => {
  const file = a._[0];
  if (!file) fail('E_USAGE', 'publish', 'No episode given', 'Usage: npm run record -- episodes/<name>.json --results <file>');
  const out = outDirFor(file);
  const pub = readJson(path.join(out, 'publish.json'), null);
  if (!pub) fail('E_ASSET_MISSING', 'publish', 'publish.json missing', `npm run publish:prep -- ${file}`);
  const results: Record<string, PlatRes> = readJson(a.flags.results as string, {});
  const prevSeries = readJson(a.flags.series as string, null);
  const memory = readJson(a.flags.memory as string, { facts: [], openThreads: [] });
  const { episode: ep } = loadEpisode(path.resolve(file), { bannedTerms: loadConfig().bannedTerms });
  const id = epName(file);
  const plats: Record<string, unknown> = {};
  for (const [k, r] of Object.entries(results)) plats[k] = { id: r.id ?? null, url: r.url ?? null, status: r.id ? (r.status ?? 'published') : r.deferred ? 'queued' : 'failed', error: r.error ?? null, views: null, updatedAt: Date.now() };
  const ok = Object.values(results).filter(r => r.id).length, tried = Object.values(results).filter(r => !r.deferred).length;
  const status = ok === 0 ? 'failed' : ok < tried ? 'partial' : 'published';
  const now = Date.now();
  const post = {
    episodeId: id, seriesTag: ep.series.tag, night: ep.series.night, part: ep.series.part ?? 1, arc: ep.series.arc ?? 'complete',
    title: pub.youtube.title.replace(/ #shorts$/, ''), hook: pub.hook, poll: pub.poll, durationSec: Math.round(pub.durationSec * 10) / 10,
    thumb: `data:image/jpeg;base64,${pub.thumbJpegBase64}`, status, platforms: plats, createdAt: now, publishedAt: ok ? now : null,
    qa: pub.qa, voice: { f0: pub.voice?.f0?.f0Median ?? null, provider: pub.voice?.provider ?? null }, loudness: pub.loudness?.i ?? null,
    error: status === 'failed' ? Object.values(results).map(r => r.error).filter(Boolean).join('; ').slice(0, 300) : null,
    episode: ep,
  };
  const hist = [...(prevSeries?.history ?? []), { night: ep.series.night, part: ep.series.part ?? 1, title: post.title, episodeId: id, at: now }].slice(-60);
  const series = {
    tag: ep.series.tag, unit: ep.series.unit, premise: memory.premise ?? prevSeries?.premise ?? '', night: ep.series.night, part: ep.series.part ?? 1,
    arc: ep.series.arc ?? 'complete', nextTime: ep.series.nextTime,
    facts: [...(prevSeries?.tag === ep.series.tag ? prevSeries?.facts ?? [] : []), ...(memory.facts ?? [])].slice(-30),
    openThreads: (memory.openThreads ?? prevSeries?.openThreads ?? []).slice(-10),
    lastPoll: { question: ep.poll.question, a: ep.poll.a.label, b: ep.poll.b.label }, winner: null, history: hist, updatedAt: now,
  };
  const dbDir = path.join(out, 'db');
  await writeAtomic(path.join(dbDir, 'post.json'), JSON.stringify(post));
  await writeAtomic(path.join(dbDir, 'series.json'), JSON.stringify(series));
  // ready-made ArtifactData batch entries (add if_version from your earlier read when the document already exists)
  const writes = [
    { op: 'set', collection: 'posts', doc_id: id, file_path: path.join(dbDir, 'post.json') },
    { op: 'set', collection: 'series', doc_id: 'current', file_path: path.join(dbDir, 'series.json') },
  ];
  await writeAtomic(path.join(out, 'db-ops.json'), JSON.stringify({ writes, logLine: `${status === 'failed' ? 'FAILED' : 'Posted'} ${ep.series.tag} Night ${ep.series.night}${ep.series.part && ep.series.part > 1 ? ` part ${ep.series.part}` : ''}: ${Object.entries(results).map(([k, r]) => `${k} ${r.id ? 'ok' : r.deferred ? 'deferred' : 'failed'}`).join(', ')}` }, null, 2));
  process.stdout.write(`db-ops.json ready (${status}): pass its "writes" to one ArtifactData batch, then append "logLine" to runs/log\n`);
});
