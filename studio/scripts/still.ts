// npm run still -- episodes/x.json --scene rule1 --at 0.5 [--debug]   (uses the built timeline, or placeholder timing)
import path from 'node:path';
import { existsSync, readFileSync, mkdirSync } from 'node:fs';
import { cli } from '../src/cli.ts';
import { fail } from '../src/core/errors.ts';
import { loadConfig, ROOT } from '../src/core/config.ts';
import { loadEpisode } from '../src/schema/semantic.ts';
import { outDirFor } from '../src/pipeline/build.ts';
import { placeholderTimeline } from '../src/gallery/galleryEpisode.ts';
import { stills, closeBrowser } from '../src/render/remotion.ts';
import type { EpisodeInput, Timeline } from '../src/timing/timeline.ts';

cli(async (a) => {
  const file = a._[0]; if (!file) fail('E_USAGE', 'render', 'No episode given', 'Usage: npm run still -- episodes/x.json --scene <id> --at 0.5');
  const built = path.join(outDirFor(file), 'timeline.json');
  const tl: Timeline = existsSync(built) ? JSON.parse(readFileSync(built, 'utf8')) : placeholderTimeline(loadEpisode(path.resolve(file), { bannedTerms: loadConfig().bannedTerms }).episode as unknown as EpisodeInput);
  const at = a.flags.at ? Number(a.flags.at) : 0.5;
  let frames: number[];
  if (a.flags.frame) frames = [Number(a.flags.frame)];
  else if (a.flags.scene) { const s = tl.scenes.find(x => x.id === a.flags.scene); if (!s) fail('E_USAGE', 'render', `No scene "${a.flags.scene}"`, `Scenes: ${tl.scenes.map(x => x.id).join(', ')}`); frames = [s.from + Math.round(s.dur * at)]; }
  else frames = tl.scenes.map(s => s.from + Math.round(s.dur * at));
  const dir = path.join(ROOT, 'out', 'stills'); mkdirSync(dir, { recursive: true });
  const files = await stills('Episode', { timeline: tl, debug: !!a.flags.debug }, frames, f => path.join(dir, `${path.basename(file, '.json')}-f${f}.png`));
  await closeBrowser();
  process.stdout.write(files.map(f => path.relative(process.cwd(), f)).join('\n') + '\n');
});
