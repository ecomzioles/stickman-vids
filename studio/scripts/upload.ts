// npm run upload -- <episode> "<presigned upload_url>" : PUTs final.mp4 to Composio storage (one upload serves every platform).
import path from 'node:path';
import { existsSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { cli } from '../src/cli.ts';
import { fail } from '../src/core/errors.ts';
import { ROOT } from '../src/core/config.ts';
cli(async (a) => {
  const [ep, url] = a._;
  if (!ep || !url || !/^https:\/\//.test(url)) fail('E_USAGE', 'publish', 'Missing arguments', 'Usage: npm run upload -- <episode-name> "<upload_url from the Composio workbench presign>"');
  // --4k uploads final_4k.mp4 (YouTube); default final.mp4 (1080x1920: Instagram, TikTok, and YouTube when no 4K exists)
  const file = path.join(ROOT, 'out', ep.replace(/\.json$/, '').replace(/^.*\//, ''), a.flags['4k'] ? 'final_4k.mp4' : 'final.mp4');
  if (!existsSync(file)) fail('E_ASSET_MISSING', 'publish', `${file} not found`, 'Build the episode first');
  let code = '';
  for (let i = 0; i < 3; i++) {
    try { code = execFileSync('curl', ['-sS', '-o', '/dev/null', '-w', '%{http_code}', '--max-time', '300', '-X', 'PUT', '-H', 'Content-Type: video/mp4', '--upload-file', file, url], { encoding: 'utf8' }).trim(); } catch (e: any) { code = String(e?.stdout ?? 'curl failed'); }
    if (code === '200' || code === '204') break;
  }
  if (code !== '200' && code !== '204') fail('E_UPLOAD', 'publish', `Upload failed (HTTP ${code})`, 'Presigned links expire after an hour; mint a new one and retry');
  process.stdout.write(`uploaded ${(statSync(file).size / 1e6).toFixed(1)} MB (HTTP ${code})\n`);
});
