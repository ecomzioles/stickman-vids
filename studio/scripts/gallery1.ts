// One still per scene kind (at 55 %) + contact sheet: out/gallery1/contact.png. Dev tool for look work.
import path from 'node:path';
import { mkdirSync, rmSync } from 'node:fs';
import { ROOT } from '../src/core/config.ts';
import { GALLERY_EPISODE, placeholderTimeline } from '../src/gallery/galleryEpisode.ts';
import { stills, closeBrowser } from '../src/render/remotion.ts';
import { contactSheet } from '../src/qa/sheets.ts';

const only = process.argv.slice(2).filter(a => !a.startsWith('--'));
const at = Number((process.argv.find(a => a.startsWith('--at=')) ?? '--at=0.55').slice(5));
const dir = path.join(ROOT, 'out', 'gallery1');
rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
const tl = placeholderTimeline(GALLERY_EPISODE);
const shots = tl.scenes.filter(s => !only.length || only.includes(s.id) || only.includes(s.scene)).map(s => ({ name: `${String(tl.scenes.indexOf(s)).padStart(2, '0')}-${s.id}`, frame: s.from + Math.round(s.dur * at) }));
const files = await stills('Gallery', { timeline: tl }, shots.map(s => s.frame), f => path.join(dir, `${shots.find(s => s.frame === f)!.name}.png`));
await closeBrowser();
await contactSheet(files.sort(), path.join(dir, 'contact.png'), 8);
console.log(`gallery1: ${files.length} -> out/gallery1/contact.png`);
