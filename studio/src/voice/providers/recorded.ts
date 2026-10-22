import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fail } from '../../core/errors.ts';
import { ROOT } from '../../core/config.ts';
import type { Provider } from '../types.ts';

export const recorded: Provider = {
  name: 'recorded',
  async synth(_text, lock, ctx) {
    const perEp = path.join(ctx.outDir, 'voice', 'recording.wav');
    const file = existsSync(perEp) ? perEp : lock.file ? path.resolve(ROOT, lock.file) : '';
    if (!file || !existsSync(file)) fail('E_ASSET_MISSING', 'voice', `No recording found (looked for ${path.relative(ROOT, perEp)}${lock.file ? ` and ${lock.file}` : ''})`, `Record script-for-recording.txt and save it as ${path.relative(ROOT, perEp)}`);
    return { audio: new Uint8Array(readFileSync(file)), ext: file.endsWith('.mp3') ? 'mp3' : 'wav', source: 'none', requests: 0 };
  },
};
