// npm run publish:prep -- episodes/x.json
// Writes out/<ep>/publish.json: per-platform title/caption/tags, cover frame, file info and a small
// JPEG thumbnail (base64) for the dashboard. Refuses unpublishable builds (placeholder voice, failed QA).
import path from 'node:path';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { cli } from '../src/cli.ts';
import { fail } from '../src/core/errors.ts';
import { writeAtomic } from '../src/core/run.ts';
import { ffmpeg } from '../src/core/bins.ts';
import { loadConfig } from '../src/core/config.ts';
import { loadEpisode } from '../src/schema/semantic.ts';
import { outDirFor, epName } from '../src/pipeline/build.ts';
import type { Timeline } from '../src/timing/timeline.ts';

const NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

cli(async (a) => {
  const file = a._[0];
  if (!file) fail('E_USAGE', 'publish', 'No episode given', 'Usage: npm run publish:prep -- episodes/<name>.json');
  const out = outDirFor(file);
  const metaFile = path.join(out, 'meta.json');
  if (!existsSync(metaFile)) fail('E_ASSET_MISSING', 'publish', 'This episode has not been built', `npm run build -- ${file}`);
  const meta = JSON.parse(readFileSync(metaFile, 'utf8'));
  if (meta.voice?.placeholder) fail('E_VOICE_PLACEHOLDER', 'publish', 'This build uses the placeholder voice', 'The placeholder voice may only be used for tests; rebuild with the real voice');
  if (!meta.publishable && !a.flags['allow-qa-warnings']) fail('E_QA_GATE', 'publish', 'The build did not pass QA', `Open ${path.relative(process.cwd(), path.join(out, 'qa.json'))}`);
  const { episode: ep } = loadEpisode(path.resolve(file), { bannedTerms: loadConfig().bannedTerms });
  const tl: Timeline = JSON.parse(readFileSync(path.join(out, 'timeline.json'), 'utf8'));
  const final = path.join(out, 'final.mp4');
  const hook = (ep.scenes[0].vo.split(/(?<=[.?!…])\s/)[0] ?? ep.scenes[0].vo).replace(/\{([^|}]*)\|[^}]*\}/g, '$1').trim();
  const n = ep.series.night, part = ep.series.part;
  const label = part && part > 1 ? `Night ${n} · Part ${part}` : `Night ${n}`;
  // rule cards are all caps; keep names the narration capitalises mid-sentence (Sam, row J)
  const names = new Set<string>();
  for (const sc of ep.scenes) for (const m of String((sc as any).vo ?? '').matchAll(/[^.!?]\s+([A-Z][\w']*)/g)) names.add(m[1].toLowerCase());
  const caseRule = (t: string) => t.toLowerCase().replace(/[\w']+/g, w => names.has(w) ? w[0].toUpperCase() + w.slice(1) : w);
  const rules = ep.scenes.filter(s => s.ruleChip).map(s => `Rule ${s.ruleChip!.n}: ${cap(caseRule(s.ruleChip!.text))}`);
  const poll = `${ep.poll.a.label} or ${ep.poll.b.label}?`;
  const horror = (ep.series as { format?: string }).format === 'horror';
  const tags = ['horror', 'scary stories', 'creepy', 'stickman', horror ? 'horror story' : 'rules horror', 'animated horror', 'shorts', ep.series.tag.toLowerCase()];
  // story tags from the places and things in this episode (scene kinds + the story tag), then reach tags
  const TOPIC: Record<string, string> = { hallway: '#hotel', elevator: '#elevator', ward: '#hospital', church: '#church', car: '#roadtrip', woods: '#forest', cabin: '#cabin',
    looming: '#cryptid', tracks: '#cryptid', lighthouse: '#lighthouse', basement: '#basement', attic: '#attic', nursery: '#babymonitor', kitchen: '#home', street: '#nightwalk',
    building: '#apartment', bathroom: '#mirror', mirror: '#mirror', 'phone.thread': '#textmessage', 'phone.lock': '#phone', door: '#knocking' };
  const topic = [...new Set(ep.scenes.map(s => TOPIC[s.scene]).filter(Boolean))].slice(0, 3);
  const storyTag = '#' + String(ep.series.tag ?? '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24);
  const hashtags = [...new Set(['#horror', '#scarystories', '#creepy', '#stickman', horror ? '#horrorstory' : '#rules', '#animation', '#storytime', ...topic, ...(storyTag.length > 3 ? [storyTag] : []), '#fyp', '#shorts'])];
  const fitTitle = (base: string, suffix: string, max: number) => {
    base = base.replace(/[.…,]+$/, '');
    if ((base + suffix).length <= max) return base + suffix;
    const words = base.split(' '); let t = '';
    for (const w of words) { if ((t ? t + ' ' + w : w).length + suffix.length + 1 > max) break; t = t ? t + ' ' + w : w; }
    return t.replace(/[,;:]+$/, '') + '…' + suffix;
  };
  const longSuffix = ` | ${ep.series.tag} ${label}`;
  const ytTitle = (hook.length + longSuffix.length <= 92 ? fitTitle(hook, longSuffix, 92) : fitTitle(hook, ` | ${label}`, 92)) + ' #shorts';
  const body = [hook, '', ...(rules.length ? [...rules, ''] : []), `Comment: ${poll}`, ep.series.arc === 'continues' ? `${label} continues tomorrow. Follow so you don't miss it.` : 'New night every day. Follow for the next one.'].join('\n');
  // cover: the first rule card or knock (most striking), else 1.2 s
  const herSting = tl.sfx.find(x => (x as { cueRef?: string }).cueRef?.startsWith('her:'));
  const c = tl.cues.find(x => x.kind === 'ruleChip') ?? (herSting ? { frame: herSting.frame + 6 } : undefined) ?? tl.cues.find(x => x.kind === 'knock');
  const coverMs = Math.round(((c ? c.frame + 18 : 36) / tl.fps) * 1000);
  const thumb = path.join(out, 'thumb.jpg');
  execFileSync(ffmpeg(), ['-v', 'error', '-y', '-ss', (coverMs / 1000).toFixed(2), '-i', final, '-frames:v', '1', '-vf', 'scale=240:-2', '-q:v', '6', thumb]);
  const pub = {
    episode: epName(file), series: ep.series, hook, poll, durationSec: meta.durationSec,
    file: final, fileName: `${epName(file)}.mp4`, mimetype: 'video/mp4', sizeBytes: statSync(final).size, coverMs,
    youtube: { title: ytTitle, description: `${body}\n\n${hashtags.join(' ')}`, tags, categoryId: '24', privacyStatus: 'public' },
    instagram: { caption: `${hook}\n\n${rules.length ? rules.join('\n') + '\n\n' : ''}Comment: ${poll}\n\n${hashtags.filter(h => h !== '#shorts').join(' ')} #reels #explore`, share_to_feed: true, thumb_offset: coverMs },
    tiktok: { caption: `${hook} ${poll} ${hashtags.filter(h => h !== '#shorts').join(' ')} #fyp`.slice(0, 2200), video_cover_timestamp_ms: coverMs },
    thumbJpegBase64: readFileSync(thumb).toString('base64'),
    qa: meta.qa, loudness: meta.loudness, voice: meta.voice, builtAt: meta.builtAt,
    numberWord: NUM[n] ?? String(n),
  };
  await writeAtomic(path.join(out, 'publish.json'), JSON.stringify(pub, null, 2));
  process.stdout.write(`publish.json ready: "${ytTitle}" (${(pub.sizeBytes / 1e6).toFixed(1)} MB, cover at ${coverMs} ms, thumb ${(pub.thumbJpegBase64.length / 1024).toFixed(0)} kB)\n`);
});
