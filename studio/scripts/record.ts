// npm run record -- <episode> --results results.json [--series series.json] [--memory memory.json]
// Turns publish results into the dashboard documents (posts/<id>, series/current, arcs/<slug>, a log line) and writes
// them as one SQL script, out/<ep>/db.sql, for the Supabase connector (execute_sql). Pure file in, file out.
import path from 'node:path';
import { readFileSync, existsSync } from 'node:fs';
import { cli } from '../src/cli.ts';
import { fail } from '../src/core/errors.ts';
import { writeAtomic } from '../src/core/run.ts';
import { loadConfig } from '../src/core/config.ts';
import { loadEpisode } from '../src/schema/semantic.ts';
import { outDirFor, epName } from '../src/pipeline/build.ts';
import { run } from '../src/core/run.ts';
import { ffmpeg } from '../src/core/bins.ts';
import { lookOf } from '../src/design/looks.ts';

/** Dollar-quoted JSONB literal (the tag never appears inside JSON we produce). */
export const jsonb = (o: unknown) => { const t = JSON.stringify(o); if (t.includes('$j$')) throw new Error('unexpected $j$ in data'); return `$j$${t}$j$::jsonb`; };
export const lit = (v: string) => `'${v.replace(/'/g, "''")}'`;
export const slugOf = (tag: string) => tag.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'story';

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
  // a small thumbnail keeps each dashboard row light (~6 KB)
  let thumb: string | null = null;
  const big = path.join(out, 'thumb.jpg'), small = path.join(out, 'db', 'thumb-small.jpg');
  if (existsSync(big)) {
    const { mkdirSync } = await import('node:fs'); mkdirSync(path.dirname(small), { recursive: true });
    await run(ffmpeg(), ['-v', 'error', '-y', '-i', big, '-vf', 'scale=180:-2', '-q:v', '7', small], { stage: 'publish' });
    thumb = `data:image/jpeg;base64,${readFileSync(small).toString('base64')}`;
  }
  const post = {
    episodeId: id, seriesTag: ep.series.tag, night: ep.series.night, part: ep.series.part ?? 1, arc: ep.series.arc ?? 'complete',
    title: pub.youtube.title.replace(/ #shorts$/, ''), hook: pub.hook, poll: pub.poll, durationSec: Math.round(pub.durationSec * 10) / 10,
    thumb, status,
    videoUrl: existsSync(path.join(out, 'preview.mp4')) ? `https://jlsiabmtwkjehvitfzjt.supabase.co/storage/v1/object/public/videos/hf-u9Kq4mZ2vT7xR3pL/${id}/preview.mp4` : null,
    posterUrl: existsSync(path.join(out, 'poster.jpg')) ? `https://jlsiabmtwkjehvitfzjt.supabase.co/storage/v1/object/public/videos/hf-u9Kq4mZ2vT7xR3pL/${id}/poster.jpg` : null, platforms: plats, createdAt: now, publishedAt: ok ? now : null,
    qa: pub.qa, voice: { f0: pub.voice?.f0?.f0Median ?? null, provider: pub.voice?.provider ?? null }, loudness: pub.loudness?.i ?? null,
    error: status === 'failed' ? Object.values(results).map(r => r.error).filter(Boolean).join('; ').slice(0, 300) : null,
    style: lookOf(ep.series.style).name, rules: ep.scenes.filter(x => x.ruleChip).map(x => x.ruleChip!.text), scenes: ep.scenes.length,
    pollOptions: { a: ep.poll.a.label, b: ep.poll.b.label },
  };
  const hist = [...(prevSeries?.history ?? []), { night: ep.series.night, part: ep.series.part ?? 1, title: post.title, episodeId: id, at: now }].slice(-60);
  const series = {
    tag: ep.series.tag, unit: ep.series.unit, premise: memory.premise ?? prevSeries?.premise ?? '', night: ep.series.night, part: ep.series.part ?? 1,
    arc: ep.series.arc ?? 'complete', nextTime: ep.series.nextTime,
    facts: [...(prevSeries?.tag === ep.series.tag ? prevSeries?.facts ?? [] : []), ...(memory.facts ?? [])].slice(-30),
    openThreads: (memory.openThreads ?? prevSeries?.openThreads ?? []).slice(-10),
    lastPoll: { question: ep.poll.question, a: ep.poll.a.label, b: ep.poll.b.label }, winner: null, history: hist, updatedAt: now,
    style: lookOf(ep.series.style).name,
  };
  const dbDir = path.join(out, 'db');
  await writeAtomic(path.join(dbDir, 'post.json'), JSON.stringify(post));
  await writeAtomic(path.join(dbDir, 'series.json'), JSON.stringify(series));
  const slug = slugOf(ep.series.tag);
  const part = { part: ep.series.part ?? 1, episodeId: id, night: ep.series.night, at: now };
  const arcBase = { tag: ep.series.tag, premise: series.premise, style: series.style, unit: ep.series.unit, status: ep.series.arc ?? 'complete', lastPoll: series.lastPoll, updatedAt: now } as Record<string, unknown>;
  for (const k of Object.keys(arcBase)) if (arcBase[k] === '' || arcBase[k] == null) delete arcBase[k];
  const logLine = `${status === 'failed' ? 'FAILED' : 'Posted'} ${ep.series.tag} Night ${ep.series.night}${ep.series.part && ep.series.part > 1 ? ` part ${ep.series.part}` : ''}: ${Object.entries(results).map(([k, r]) => `${k} ${r.id ? 'ok' : r.deferred ? 'queued' : 'failed'}`).join(', ')}`;
  const sql: string[] = [
    `select night.put('posts', ${lit(id)}, ${jsonb(post)}, false);`,
    `select night.put('series', 'current', ${jsonb(series)}, false);`,
    // arcs keep every part: append this one to whatever is stored (no read needed)
    `select night.put('arcs', ${lit(slug)}, ${jsonb(arcBase)} || jsonb_build_object('startedAt', coalesce((select data->'startedAt' from night.docs where collection = 'arcs' and id = ${lit(slug)}), to_jsonb(${now}::bigint)), 'parts', (select coalesce(jsonb_agg(p) filter (where p->>'episodeId' <> ${lit(id)}), '[]'::jsonb) from jsonb_array_elements(coalesce((select data->'parts' from night.docs where collection = 'arcs' and id = ${lit(slug)}), '[]'::jsonb)) p) || jsonb_build_array(${jsonb(part)})), true);`,
    `select night.log(${lit(status === 'failed' ? 'error' : ok < Object.keys(results).length ? 'warn' : 'info')}, ${lit(logLine)});`,
  ];
  // V2: story bible, originality ledger entry and the Story Vault record (when the story engine wrote this episode)
  const { ROOT } = await import('../src/core/config.ts');
  const story = readJson(path.join(ROOT, 'out', id, 'story', 'report.json'), null);
  const bibleDoc = readJson(path.join(ROOT, 'series', 'bible.json'), null);
  const ledgerDoc = readJson(path.join(ROOT, 'series', 'originality.json'), { entries: [] });
  if (bibleDoc) sql.push(`select night.put('bible', 'current', ${jsonb(bibleDoc)}, false);`);
  const le = ledgerDoc.entries.find((e: any) => e.episodeId === id);
  if (le) sql.push(`select night.put('ledger', ${lit(id)}, ${jsonb({ ...le, narration: undefined, narrationChars: le.narration?.length ?? 0 })}, false);`);
  if (story) {
    const draft = readJson(path.join(ROOT, 'out', id, 'story', 'draft.json'), {});
    sql.push(`select night.put('vault', ${lit(id)}, ${jsonb({
      storyId: id, episodeId: id, status: ok ? 'published' : 'failed', slotAt: now, previewUrl: post.videoUrl, stills: post.posterUrl ? [{ sceneId: ep.scenes[0].id, url: post.posterUrl, t: 1.5 }] : [], title: story.title, hook: story.hook?.used,
      hookAlternatives: story.hook?.alternatives ?? [], synopsis: story.synopsis, runtimeSec: post.durationSec, words: story.words,
      scores: story.critic && { hook: story.critic.hookScore, clarity: story.critic.clarityScore, payoff: story.critic.payoffScore, pacing: story.critic.pacingScore },
      critic: story.critic, readerTest: story.reader && { pass: true, answers: story.reader }, kit: story.kit, arcTag: ep.series.tag, part: ep.series.part ?? 1,
      script: ep.scenes.map(x => ({ sceneId: x.id, text: x.vo })), rules: ep.scenes.filter(x => x.ruleChip).map(x => ({ n: x.ruleChip!.n, text: x.ruleChip!.text, payoffScene: ep.scenes.find(y => (y.payoff ?? []).includes(x.ruleChip!.n))?.id ?? null })),
      knocks: ep.scenes.filter(x => x.knock?.length).map(x => ({ sceneId: x.id, cause: x.knock!.map(k => (typeof k === 'string' ? '' : k.cause ?? '')).find(Boolean) ?? '' })),
      canonUsed: draft.canonUsed ?? [], canonAdded: draft.canonAdded ?? [], commentSeeds: story.commentSeeds ?? [], createdAt: now,
    })}, false);`);
  }
  // V2 dashboard pages: originality guard, health checks, monthly costs, sound catalogue
  {
    const { similarityMatrix, repetitiveness } = await import('../src/writer/originality.ts');
    const entries = ledgerDoc.entries ?? [];
    const lock = readJson(path.join(ROOT, 'voice.lock.json'), {});
    sql.push(`select night.put('guard', 'main', ${jsonb({
      repetitiveness: repetitiveness(entries), heatmap: similarityMatrix(entries.slice(0, 20)),
      licenses: [
        { asset: 'Fonts: Montserrat, Bebas Neue, Inter, IBM Plex Mono', source: 'Google Fonts / Fontsource', licence: 'SIL Open Font License 1.1', proof: 'public/fonts', ok: true },
        { asset: 'Font: Permanent Marker', source: 'Google Fonts / Fontsource', licence: 'Apache License 2.0', proof: 'public/fonts', ok: true },
        { asset: 'Sound effects and ambient beds', source: 'generated by src/audio/foley.ts', licence: 'own work', proof: 'source code', ok: true },
        { asset: 'Scenes, characters, grain', source: 'generated by the studio', licence: 'own work', proof: 'source code', ok: true },
        { asset: 'Narrator voice', source: 'ElevenLabs via Composio', licence: lock.notes?.licence ?? 'depends on the ElevenLabs plan behind the Composio account', proof: null, ok: !!lock.notes?.licence },
      ],
      voiceLicenceNote: lock.notes?.licence ?? '', claims: { status: 'not_available', items: [] }, updatedAt: now,
    })}, false);`);
    const qa = pub.qa ?? {};
    sql.push(`select night.put('health', 'main', ${jsonb({
      status: status === 'failed' ? 'error' : (qa.errors ? 'warn' : 'ok'),
      checks: [
        { name: 'Last build QA', ok: !qa.errors, detail: `${qa.errors ?? 0} errors, ${qa.warnings ?? 0} warnings`, at: now },
        { name: 'Loudness', ok: Math.abs((post.loudness ?? -14) + 14) <= 1, detail: `${post.loudness ?? '—'} LUFS`, at: now },
        ...Object.entries(results).map(([k, r]) => ({ name: `Publish ${k}`, ok: !!r.id || !!r.deferred, detail: r.id ? 'posted' : r.deferred ? 'queued for the morning run' : (r.error ?? 'failed').slice(0, 120), at: now })),
      ],
      failed: status === 'failed' ? [{ storyId: id, stage: 'publish', error: post.error, at: now }] : [], updatedAt: now,
    })}, true);`);
    const month = new Date(now).toISOString().slice(0, 7).replace('-', '');
    const vchars = (readJson(path.join(out, 'voice', 'voice.report.json'), {}) as any).characters ?? 0;
    const renderMin = +(((readJson(path.join(out, 'meta.json'), {}) as any).renderSec ?? 0) / 60).toFixed(1);
    const est = +(vchars / 1000 * 0.1).toFixed(3);
    sql.push(`select night.put('costs', '${month}', coalesce((select data from night.docs where collection='costs' and id='${month}'), '{}'::jsonb) || jsonb_build_object(
      'voiceChars', coalesce((select (data->>'voiceChars')::numeric from night.docs where collection='costs' and id='${month}'), 0) + ${vchars},
      'renderMinutes', coalesce((select (data->>'renderMinutes')::numeric from night.docs where collection='costs' and id='${month}'), 0) + ${renderMin},
      'estSpend', coalesce((select (data->>'estSpend')::numeric from night.docs where collection='costs' and id='${month}'), 0) + ${est},
      'byEpisode', coalesce((select data->'byEpisode' from night.docs where collection='costs' and id='${month}'), '{}'::jsonb) || ${jsonb({ [id]: { voiceChars: vchars, renderMinutes: renderMin, est } })},
      'quotas', ${jsonb({ youtube: { used: results.youtube?.id ? 1600 : 0, limit: 10000, period: 'day' } })}), false);`);
    const catalog = readJson(path.join(ROOT, 'out', 'sound-preview', 'catalog.json'), null);
    if (catalog) sql.push(`select night.put('sounds', 'catalog', ${jsonb({ cues: catalog.cues.map((c: any) => ({ cue: c.cue, variants: c.variants.map((v: any) => ({ id: v.id, kind: v.kind, licence: v.licence, previewUrl: null, note: `${v.peakHz} Hz` })), chosen: null })) })}, false);`);
  }
  const sqlText = sql.join('\n');
  await writeAtomic(path.join(out, 'db.sql'), sqlText + '\n');
  process.stdout.write(`db.sql ready (${status}, ${(sql.length / 1024).toFixed(1)} KB): run it with the Supabase execute_sql tool on project jlsiabmtwkjehvitfzjt\n`);
});
