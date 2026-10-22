// Renders every scene kind and UI state to out/gallery/*.png plus a contact sheet.
import path from 'node:path';
import { mkdirSync } from 'node:fs';
import { ROOT } from '../src/core/config.ts';
import { GALLERY_EPISODE, placeholderTimeline } from '../src/gallery/galleryEpisode.ts';
import { stills, closeBrowser } from '../src/render/remotion.ts';
import { contactSheet } from '../src/qa/sheets.ts';

const only = process.argv.slice(2).filter(a => !a.startsWith('--'));
const debug = process.argv.includes('--debug');
const dir = path.join(ROOT, 'out', 'gallery');
mkdirSync(dir, { recursive: true });
const tl = placeholderTimeline(GALLERY_EPISODE);
const shots: { name: string; frame: number }[] = [];
for (const s of tl.scenes) {
  if (only.length && !only.includes(s.id)) continue;
  for (const [k, p] of [['a', 0.15], ['b', 0.55], ['c', 0.95]] as const) shots.push({ name: `${s.id}-${k}`, frame: s.from + Math.round(s.dur * p) });
}
if (!only.length || only.includes('poll')) shots.push({ name: 'poll', frame: tl.poll.from + 40 });
if (!only.length || only.includes('teaser')) shots.push({ name: 'teaser', frame: tl.teaser.from + 40 });
const t0 = Date.now();
const files = await stills('Gallery', { timeline: tl, debug }, shots.map(s => s.frame), f => path.join(dir, `${shots.find(s => s.frame === f)!.name}.png`));
if (!only.length || only.includes('poses')) files.push(...await stills('PoseSheet', {}, [7], () => path.join(dir, 'poses.png')));
await closeBrowser();
await contactSheet(files, path.join(dir, 'contact.png'), 6);
console.log(`gallery: ${files.length} stills in ${((Date.now() - t0) / 1000).toFixed(1)}s -> out/gallery/contact.png`);
