// Render an Animated Auto Vid episode.
//   npx tsx scripts/autovid-render.ts <episodeDir> [--out file.mp4] [--frames a-b] [--still frame[,frame...]] [--concurrency n]
// Reads <episodeDir>/episode.json; clip/still/audio/music paths in it are relative to <episodeDir>.
// A shot with no usable clip renders its still (animated per its camera word); with neither, a placeholder.
import { existsSync, lstatSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundle } from '@remotion/bundler';
import { openBrowser, renderMedia, renderStill, selectComposition } from '@remotion/renderer';
import { browserExecutable } from '../src/core/bins.ts';
import type { AutoVidEpisode } from '../src/autovid/types.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function usage(msg?: string): never {
  if (msg) console.error(`autovid-render: ${msg}`);
  console.error('usage: npx tsx scripts/autovid-render.ts <episodeDir> [--out file.mp4] [--frames a-b] [--still f1,f2] [--concurrency n]');
  process.exit(2);
}

function parseArgs(argv: string[]) {
  const o: { dir?: string; out?: string; frames?: [number, number]; stills?: number[]; concurrency?: number } = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--out') o.out = argv[++i];
    else if (a === '--frames') {
      const m = /^(\d+)-(\d+)$/.exec(argv[++i] ?? '');
      if (!m) usage('--frames expects a-b');
      o.frames = [Number(m[1]), Number(m[2])];
    } else if (a === '--still') o.stills = (argv[++i] ?? '').split(',').filter(Boolean).map(Number);
    else if (a === '--concurrency') o.concurrency = Number(argv[++i]);
    else if (a.startsWith('--')) usage(`unknown flag ${a}`);
    else o.dir = a;
  }
  if (!o.dir) usage();
  return o;
}

/**
 * The episode dir itself is the bundle's public dir (symlinked into the bundle, not copied), so
 * staticFile('clips/shot-01.mp4') resolves. Missing clips fall back to the shot's still (or a placeholder); missing
 * stills/audio/music are skipped. Remotion's file server refuses symlinked files, so media must be real files inside the episode dir.
 * Returns the shots that have neither a clip nor a still.
 */
function checkMedia(dir: string, ep: AutoVidEpisode): number[] {
  const missing: number[] = [];
  const usable = (rel: string) => {
    const abs = path.resolve(dir, rel);
    if (!abs.startsWith(dir + path.sep)) throw new Error(`path escapes the episode dir: ${rel}`);
    if (!existsSync(abs)) return false;
    if (lstatSync(abs).isSymbolicLink()) throw new Error(`${rel} is a symlink; Remotion only serves real files (copy or hard-link it)`);
    return true;
  };
  const local = (p: string | null | undefined): p is string => !!p && !/^https?:/.test(p);
  const lost: string[] = [];
  for (const s of ep.shots) {
    if (s.kind !== 'shot') continue;
    if (local(s.clip) && !usable(s.clip)) s.clip = null;
    if (local(s.still) && !usable(s.still)) { lost.push(s.still); s.still = null; }
    if (local(s.audio) && !usable(s.audio)) { lost.push(s.audio); s.audio = null; }
    if (!s.clip && !s.still) missing.push(s.n);
  }
  if (lost.length) console.warn(`autovid-render: ${lost.length} still/audio file(s) not found, skipped: ${lost.join(', ')}`);
  if (ep.music?.file && !/^https?:/.test(ep.music.file) && !usable(ep.music.file)) {
    console.warn(`autovid-render: music file not found, rendering without music: ${ep.music.file}`);
    ep.music.file = null;
  }
  return missing;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const dir = path.resolve(args.dir!);
  const epFile = path.join(dir, 'episode.json');
  if (!existsSync(epFile)) usage(`no episode.json in ${dir}`);
  const episode = JSON.parse(readFileSync(epFile, 'utf8')) as AutoVidEpisode;
  if (episode.format !== 'autovid') console.warn(`autovid-render: format is "${episode.format}", expected "autovid"`);
  const out = path.resolve(args.out ?? path.join(dir, 'out', `${episode.id}.mp4`));
  mkdirSync(path.dirname(out), { recursive: true });

  const missing = checkMedia(dir, episode);
  if (missing.length) console.warn(`autovid-render: ${missing.length} shot(s) with no clip or still, using placeholders for shots ${missing.join(', ')}`);
  const t0 = Date.now();
  let serveUrl: string | null = null;
  try {
    serveUrl = await bundle({ entryPoint: path.join(ROOT, 'src', 'index.ts'), publicDir: dir, symlinkPublicDir: true, onProgress: () => undefined });
    const exe = browserExecutable();
    const gl = 'angle';
    const browser = await openBrowser('chrome', { browserExecutable: exe ?? undefined, chromiumOptions: { gl, headless: true } as any, logLevel: 'error' } as any);
    try {
      const inputProps = { episode };
      const composition = await selectComposition({ serveUrl, id: 'AutoVid', inputProps, puppeteerInstance: browser, chromiumOptions: { gl } as any, logLevel: 'error' } as any);
      if (args.stills?.length) {
        const base = out.replace(/\.mp4$/i, '');
        for (const f of args.stills) {
          const file = `${base}-f${String(f).padStart(5, '0')}.png`;
          await renderStill({ serveUrl, composition, inputProps, frame: Math.min(f, composition.durationInFrames - 1), output: file, puppeteerInstance: browser, imageFormat: 'png', chromiumOptions: { gl } as any, logLevel: 'error' } as any);
          console.log(file);
        }
        return;
      }
      const concurrency = args.concurrency ?? Math.max(1, Math.min(os.cpus().length - 1, 6));
      let last = -1;
      await renderMedia({
        serveUrl, composition, inputProps, codec: 'h264', crf: 18, pixelFormat: 'yuv420p', audioCodec: 'aac', audioBitrate: '192k',
        outputLocation: out, concurrency, puppeteerInstance: browser, chromiumOptions: { gl } as any,
        imageFormat: 'jpeg', jpegQuality: 95, x264Preset: 'medium', colorSpace: 'bt709', frameRange: args.frames ?? null,
        timeoutInMilliseconds: 120000, logLevel: 'error',
        onProgress: ({ progress }: { progress: number }) => {
          const pct = Math.floor(progress * 10) * 10;
          if (pct !== last) { last = pct; process.stdout.write(`\rrendering ${pct}%`); }
        },
      } as any);
      process.stdout.write('\n');
      console.log(`autovid-render: ${out} (${composition.durationInFrames} frames, ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    } finally {
      await browser.close({ silent: true }).catch(() => undefined);
    }
  } finally {
    if (serveUrl) rmSync(serveUrl, { recursive: true, force: true });
  }
}

main().catch(e => { console.error(e instanceof Error ? e.stack ?? e.message : e); process.exit(1); });
