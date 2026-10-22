import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync, rmSync, statfsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from './core/config.ts';
import { bins, browserExecutable } from './core/bins.ts';
import { fail } from './core/errors.ts';
import { FACES } from './design/fonts.tsx';

export interface Check { name: string; ok: boolean; info: string; fix?: string; optional?: boolean }
const FILTERS = ['aevalsrc', 'anoisesrc', 'adelay', 'amix', 'alimiter', 'acompressor', 'equalizer', 'deesser', 'sidechaincompress', 'loudnorm', 'ebur128', 'freezedetect', 'blackdetect', 'highpass', 'lowpass', 'afade', 'tremolo', 'aresample', 'aformat', 'atrim', 'apad', 'asplit', 'xstack', 'silencedetect', 'astats'];

export function checks(light = false): Check[] {
  const out: Check[] = [];
  const major = +process.versions.node.split('.')[0];
  out.push({ name: 'Node >= 20', ok: major >= 20, info: process.versions.node, fix: 'Install Node 20 LTS or newer: https://nodejs.org' });
  const b = bins();
  out.push({ name: 'ffmpeg + ffprobe', ok: !!b, info: b ? b.ffmpeg : 'not found', fix: 'Install ffmpeg (apt install ffmpeg / brew install ffmpeg / choco install ffmpeg) or run `npm i ffmpeg-static ffprobe-static`' });
  if (b && !light) {
    const f = spawnSync(b.ffmpeg, ['-hide_banner', '-filters'], { encoding: 'utf8' }).stdout ?? '';
    const missing = FILTERS.filter(x => !new RegExp(`\\s${x}\\s`).test(f));
    out.push({ name: 'ffmpeg filters', ok: missing.length === 0, info: missing.length ? `missing: ${missing.join(', ')}` : `${FILTERS.length} required filters present`, fix: 'Your ffmpeg is too old/minimal. Install a full build (ffmpeg >= 5)' });
  }
  const fontsMissing = FACES.filter(x => !existsSync(path.join(ROOT, 'public', 'fonts', x.file)));
  out.push({ name: 'fonts', ok: fontsMissing.length === 0, info: fontsMissing.length ? `missing ${fontsMissing.map(x => x.file).join(', ')}` : `${FACES.length} files`, fix: 'Run `npm run fonts`' });
  try {
    const s = statfsSync(ROOT); const gb = (s.bavail * s.bsize) / 1e9;
    out.push({ name: 'free disk >= 3 GB', ok: gb >= 3, info: `${gb.toFixed(1)} GB`, fix: 'Free disk space; `npm run clean -- <episode>` removes caches' });
  } catch { out.push({ name: 'free disk', ok: true, info: 'unknown' }); }
  try { mkdirSync(path.join(ROOT, 'out'), { recursive: true }); const t = path.join(ROOT, 'out', `.w-${process.pid}`); writeFileSync(t, 'x'); rmSync(t); out.push({ name: 'write access to out/', ok: true, info: 'ok' }); }
  catch { out.push({ name: 'write access to out/', ok: false, info: 'cannot write', fix: 'Check folder permissions for out/' }); }
  const lockFile = path.join(ROOT, 'voice.lock.json');
  let lock: any = null;
  try { lock = JSON.parse(readFileSync(lockFile, 'utf8')); } catch { /* reported below */ }
  out.push({ name: 'voice lock', ok: !!lock, info: lock ? `${lock.mode} · ${lock.voiceName ?? lock.voiceId}${lock.fingerprint ? ` · F0 ${lock.fingerprint.f0Median} Hz` : ' · fingerprint set on first episode'}` : 'voice.lock.json missing', fix: 'Run `npm run voice:pick`' });
  if (lock) {
    const need = lock.mode === 'elevenlabs' ? 'ELEVENLABS_API_KEY' : lock.mode === 'openai' ? 'OPENAI_API_KEY' : null;
    if (need) out.push({ name: `voice credentials (${need})`, ok: !!process.env[need], info: process.env[need] ? 'set' : 'not set', fix: `Put ${need}=... in .env` });
    if (lock.mode === 'composio') out.push({ name: 'voice route', ok: true, info: 'Composio ELEVENLABS_TEXT_TO_SPEECH (run by the automation agent; build pauses with exit 10 until the take is imported)' });
  }
  if (!light) {
    const py = spawnSync('python3', ['-c', 'import pocketsphinx; print(pocketsphinx.__version__ if hasattr(pocketsphinx,"__version__") else "ok")'], { encoding: 'utf8' });
    out.push({ name: 'forced aligner (pocketsphinx)', ok: py.status === 0, info: py.status === 0 ? `python3 pocketsphinx ${py.stdout.trim()}` : 'not installed', fix: 'Run `pip install pocketsphinx` (offline English model is bundled)' });
    const br = browserExecutable();
    out.push({ name: 'browser for Remotion', ok: true, info: br ?? 'Remotion will download Chrome Headless Shell on first render' });
    out.push({ name: 'ANTHROPIC_API_KEY (optional, npm run write)', ok: true, optional: true, info: process.env.ANTHROPIC_API_KEY ? 'set' : 'not set (episodes are written by the automation agent or by hand)' });
  }
  return out;
}

/** Fast checks run at the start of every command. Throws the first failure. */
export function doctorLight() {
  for (const c of checks(true)) {
    if (c.ok || c.optional) continue;
    const code = /Node/.test(c.name) ? 'E_NODE_VERSION' : /ffmpeg/.test(c.name) ? 'E_FFMPEG_MISSING' : /font/.test(c.name) ? 'E_FONT_MISSING' : /disk/.test(c.name) ? 'E_DISK' : /voice/.test(c.name) ? 'E_VOICE_LOCK' : 'E_ENV';
    if (code === 'E_FONT_MISSING') {
      try { execFileSync(process.execPath, [path.join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs'), path.join(ROOT, 'scripts', 'fonts.ts')], { stdio: 'ignore' }); if (checks(true).find(x => x.name === 'fonts')?.ok) continue; } catch { /* fall through */ }
    }
    fail(code, 'doctor', `${c.name}: ${c.info}`, c.fix ?? 'Run `npm run doctor`');
  }
}
