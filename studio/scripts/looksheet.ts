// npm run looks -- [episodes/x.json] : one still per look (same frames), tiled into out/looks/sheet.png
import path from 'node:path';
import { existsSync, readFileSync, mkdirSync } from 'node:fs';
import { cli } from '../src/cli.ts';
import { loadConfig, ROOT } from '../src/core/config.ts';
import { loadEpisode } from '../src/schema/semantic.ts';
import { outDirFor } from '../src/pipeline/build.ts';
import { placeholderTimeline } from '../src/gallery/galleryEpisode.ts';
import { stills, closeBrowser } from '../src/render/remotion.ts';
import { LOOK_NAMES } from '../src/design/looks.ts';
import { run } from '../src/core/run.ts';
import { ffmpeg } from '../src/core/bins.ts';
import type { EpisodeInput, Timeline } from '../src/timing/timeline.ts';

cli(async (a) => {
  const file = a._[0] ?? 'episodes/example-n1.json';
  const built = path.join(outDirFor(file), 'timeline.json');
  const base: Timeline = existsSync(built) ? JSON.parse(readFileSync(built, 'utf8')) : placeholderTimeline(loadEpisode(path.resolve(file), { bannedTerms: loadConfig().bannedTerms }).episode as unknown as EpisodeInput);
  const ids = String(a.flags.scenes ?? 'hook,rule1,knock').split(',');
  const frames = ids.map(id => { const s = base.scenes.find(x => x.id === id) ?? base.scenes[0]; return s.from + Math.round(s.dur * 0.6); });
  const looks = a.flags.looks ? String(a.flags.looks).split(',') : [...LOOK_NAMES];
  const dir = path.join(ROOT, 'out', 'looks'); mkdirSync(dir, { recursive: true });
  const all: string[] = [];
  for (const look of looks) {
    const tl = { ...base, series: { ...base.series, style: look } };
    const t0 = Date.now();
    all.push(...await stills('Episode', { timeline: tl }, frames, f => path.join(dir, `${look}-f${f}.png`)));
    process.stdout.write(`${look}: ${((Date.now() - t0) / frames.length).toFixed(0)} ms/frame\n`);
  }
  await closeBrowser();
  const cols = frames.length;
  const args = ['-v', 'error', '-y', ...all.flatMap(f => ['-i', f]), '-filter_complex',
    all.map((_, i) => `[${i}]scale=270:480[s${i}]`).join(';') + ';' + all.map((_, i) => `[s${i}]`).join('') +
    `xstack=inputs=${all.length}:layout=${all.map((_, i) => `${(i % cols) * 270}_${Math.floor(i / cols) * 480}`).join('|')}`, path.join(dir, 'sheet.png')];
  await run(ffmpeg(), args, { stage: 'render' });
  process.stdout.write(path.relative(process.cwd(), path.join(dir, 'sheet.png')) + '\n');
});
