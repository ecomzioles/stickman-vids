// Generates deterministic film-grain tiles into public/grain (no downloads). Run by postinstall.
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(ROOT, 'public', 'grain'); mkdirSync(dir, { recursive: true });
function rng(a: number) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const W = 540, H = 960;
for (let k = 0; k < 8; k++) {
  const f = path.join(dir, `g${k}.png`);
  if (existsSync(f) && !process.argv.includes('--force')) continue;
  const png = new PNG({ width: W, height: H }); const r = rng(1000 + k);
  for (let i = 0; i < W * H; i++) { const v = Math.round(128 + (r() + r() + r() - 1.5) * 120); const c = Math.max(0, Math.min(255, v)); png.data[i * 4] = c; png.data[i * 4 + 1] = c; png.data[i * 4 + 2] = c; png.data[i * 4 + 3] = 255; }
  writeFileSync(f, PNG.sync.write(png));
}
console.log('assets: grain tiles ready in public/grain');
