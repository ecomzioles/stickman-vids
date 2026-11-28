// Render a NightViz script to a 1080x1920 H.264 master.
// Usage: npx tsx scripts/viz-render.ts <script.json> <out.mp4>
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { bundle } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';

const scriptPath = path.resolve(process.argv[2] ?? '');
const out = path.resolve(process.argv[3] ?? '');
if (!scriptPath || !out) {
  console.error('Usage: tsx scripts/viz-render.ts <script.json> <out.mp4>');
  process.exit(2);
}
const inputProps = JSON.parse(readFileSync(scriptPath, 'utf8'));
const entry = path.resolve('src/viz/entry.tsx');
const serveUrl = await bundle({ entryPoint: entry, publicDir: path.resolve('public') });
const composition = await selectComposition({ serveUrl, id: 'NightViz', inputProps });
const atArg = process.argv.find((a) => a.startsWith('--at='));
const at = atArg ? Number(atArg.split('=')[1]) : 0;
const frames = process.argv.includes('--smoke') ? 8 : undefined;
await renderMedia({
  composition,
  serveUrl,
  codec: 'h264',
  outputLocation: out,
  inputProps,
  crf: 18,
  x264Preset: 'veryfast',
  pixelFormat: 'yuv420p',
  imageFormat: 'jpeg',
  jpegQuality: 90,
  concurrency: Number(process.env.VIZ_CONCURRENCY ?? 2),
  chromiumOptions: { gl: 'swangle' },
  ...(frames ? { frameRange: [at, at + frames - 1] as [number, number] } : {}),
  ffmpegOverride: ({ args }) => {
    const i = args.indexOf('-c:v');
    if (i >= 0) args.splice(i, 0, '-tune', 'animation');
    return args;
  },
});
console.log('rendered', out, composition.durationInFrames, 'frames');
