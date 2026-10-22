// Imports the ElevenLabs take produced via Composio: downloads the URL (or copies a file) to out/<ep>/voice/raw.mp3
// and stamps it with the request hash so the build accepts it exactly once for this script + voice lock.
import path from 'node:path';
import { existsSync, readFileSync, copyFileSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { cli } from '../src/cli.ts';
import { fail } from '../src/core/errors.ts';
import { writeAtomic } from '../src/core/run.ts';
import { ROOT } from '../src/core/config.ts';

cli(async (a) => {
  const [ep, src] = a._;
  if (!ep || !src) fail('E_USAGE', 'voice', 'Missing arguments', 'Usage: npm run voice:import -- <episode-name> <https-url-or-file>');
  const dir = path.join(ROOT, 'out', ep.replace(/\.json$/, '').replace(/^.*\//, ''), 'voice');
  const reqFile = path.join(dir, 'tts-request.json');
  if (!existsSync(reqFile)) fail('E_VOICE_PENDING', 'voice', `${reqFile} not found`, 'Run the build first; it writes the request when a new take is needed');
  const req = JSON.parse(readFileSync(reqFile, 'utf8'));
  const raw = path.join(dir, 'raw.mp3'), tmp = raw + `.tmp-${process.pid}`;
  if (/^https?:\/\//.test(src)) {
    try { execFileSync('curl', ['-sS', '-f', '-L', '--max-time', '120', '--retry', '3', '-o', tmp, src], { stdio: 'pipe' }); }
    catch (e: any) { fail('E_VOICE_PROVIDER', 'voice', `Download failed: ${String(e?.stderr ?? e?.message).slice(0, 300)}`, 'The link expires after an hour; run the Composio TTS call again and import the new link', e); }
  } else copyFileSync(path.resolve(src), tmp);
  const head = readFileSync(tmp).subarray(0, 3).toString('latin1');
  if (statSync(tmp).size < 10_000 || !(head === 'ID3' || head.charCodeAt(0) === 0xff)) fail('E_AUDIO_DECODE', 'voice', 'The downloaded file is not an MP3 take', 'Re-run the Composio ELEVENLABS_TEXT_TO_SPEECH call and import its data.file.s3url');
  const { renameSync } = await import('node:fs'); renameSync(tmp, raw);
  await writeAtomic(path.join(dir, 'raw.hash'), req.hash);
  process.stdout.write(`voice take imported (${(statSync(raw).size / 1e3).toFixed(0)} kB) -> re-run the build to continue\n`);
});
