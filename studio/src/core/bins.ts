import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let ff: { ffmpeg: string; ffprobe: string } | null = null;

function works(bin: string): boolean {
  try { execFileSync(bin, ['-version'], { stdio: 'ignore', timeout: 10_000 }); return true; } catch { return false; }
}

/** Resolve ffmpeg/ffprobe: $FFMPEG_PATH/$FFPROBE_PATH, system binaries, then ffmpeg-static/ffprobe-static. */
export function bins(): { ffmpeg: string; ffprobe: string } | null {
  if (ff) return ff;
  const cands: [string | undefined, string | undefined][] = [
    [process.env.FFMPEG_PATH, process.env.FFPROBE_PATH],
    ['ffmpeg', 'ffprobe'],
  ];
  try {
    const a = require('ffmpeg-static') as string; const b = (require('ffprobe-static') as { path: string }).path;
    cands.push([a, b]);
  } catch { /* optional fallback not installed */ }
  for (const [a, b] of cands) {
    if (a && b && (a === 'ffmpeg' || existsSync(a)) && works(a) && works(b)) { ff = { ffmpeg: a, ffprobe: b }; return ff; }
  }
  return null;
}

export function ffmpeg(): string { const b = bins(); if (!b) throw new Error('ffmpeg missing'); return b.ffmpeg; }
export function ffprobe(): string { const b = bins(); if (!b) throw new Error('ffprobe missing'); return b.ffprobe; }

const BROWSER_CANDIDATES = [
  process.env.STUDIO_BROWSER_EXECUTABLE, process.env.CHROME_PATH,
  '/opt/pw-browsers/chromium_headless_shell-1194/chrome-linux/headless_shell',
  '/opt/pw-browsers/chromium',
  '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
];

/** A browser executable for Remotion, or null to let Remotion use/download its own Chrome Headless Shell. */
export function browserExecutable(): string | null {
  for (const c of BROWSER_CANDIDATES) if (c && existsSync(c)) return c;
  return null;
}
