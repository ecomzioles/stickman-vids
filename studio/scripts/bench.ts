// Render-speed benchmark: npm run bench -- <galleryScene> [concurrency]
import { renderVideo, closeBrowser } from '../src/render/remotion.ts';
import { GALLERY_EPISODE, placeholderTimeline } from '../src/gallery/galleryEpisode.ts';
const tl = placeholderTimeline(GALLERY_EPISODE);
const id = process.argv[2] ?? 'door';
const sc = tl.scenes.find(s => s.id === id)!;
const t0 = Date.now();
await renderVideo({ compId: 'Gallery', inputProps: { timeline: tl }, out: '/tmp/claude-0/bench.mp4', crf: 18, concurrency: Number(process.argv[3] ?? 3), frameRange: [sc.from, sc.from + 59], gl: (process.argv[4] ?? 'swangle') as any });
const s = (Date.now() - t0) / 1000;
console.log(`${id}: ${s.toFixed(1)} s for 60 frames -> ${(60 / s).toFixed(2)} fps`);
await closeBrowser();
