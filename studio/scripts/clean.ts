import path from 'node:path';
import { rmSync, existsSync } from 'node:fs';
import { cli } from '../src/cli.ts';
import { fail } from '../src/core/errors.ts';
import { ROOT } from '../src/core/config.ts';
cli(async (a) => {
  const ep = a._[0]; if (!ep) fail('E_USAGE', 'validate', 'No episode given', 'Usage: npm run clean -- <episode-name>');
  const dir = path.join(ROOT, 'out', ep.replace(/\.json$/, '').replace(/^.*\//, ''));
  if (!dir.startsWith(path.join(ROOT, 'out') + path.sep)) fail('E_USAGE', 'validate', 'Refusing to delete outside out/', 'Pass an episode name');
  if (existsSync(dir)) { const keepVoice = !a.flags.all; if (keepVoice) { for (const f of ['video.mp4', 'final.mp4', 'mix_raw.wav', 'master.wav', 'qa_frames', 'qa_sheet', 'stills', 'sfx']) rmSync(path.join(dir, f), { recursive: true, force: true }); } else rmSync(dir, { recursive: true, force: true }); }
  process.stdout.write(`cleaned ${path.relative(ROOT, dir)}${a.flags.all ? '' : ' (kept the voice take; pass --all to delete it too)'}\n`);
});
