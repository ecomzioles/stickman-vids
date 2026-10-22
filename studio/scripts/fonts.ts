// Copies the woff2 files the renderer needs from node_modules/@fontsource into public/fonts (offline, deterministic).
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NEED: [string, number[]][] = [['montserrat', [800, 900]], ['bebas-neue', [400]], ['inter', [400, 500, 600, 700]], ['ibm-plex-mono', [500, 600]], ['permanent-marker', [400]]];
const dest = path.join(ROOT, 'public', 'fonts');
mkdirSync(dest, { recursive: true });
const missing: string[] = [];
let copied = 0;
for (const [fam, weights] of NEED) for (const w of weights) {
  const name = `${fam}-latin-${w}-normal.woff2`;
  const src = path.join(ROOT, 'node_modules', '@fontsource', fam, 'files', name);
  if (!existsSync(src)) { missing.push(`@fontsource/${fam}/files/${name}`); continue; }
  copyFileSync(src, path.join(dest, name)); copied++;
}
if (missing.length) {
  console.error(`E_FONT_MISSING: these font files were not found:\n  ${missing.join('\n  ')}\nRun: npm i @fontsource/montserrat @fontsource/bebas-neue @fontsource/inter @fontsource/ibm-plex-mono @fontsource/permanent-marker`);
  process.exit(3);
}
console.log(`fonts: ${copied} files ready in public/fonts`);
