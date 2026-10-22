import path from 'node:path';
import { mkdirSync } from 'node:fs';
import { cli } from '../src/cli.ts';
import { checks } from '../src/doctor.ts';
import { fail } from '../src/core/errors.ts';
import { ROOT } from '../src/core/config.ts';

cli(async (a) => {
  const res = checks(false);
  if (a.flags.deep) {
    const { stills, closeBrowser } = await import('../src/render/remotion.ts');
    const { readPng, count } = await import('../src/qa/png.ts');
    const dir = path.join(ROOT, 'out', 'doctor'); mkdirSync(dir, { recursive: true });
    let ok = false, info = '';
    for (const gl of ['angle', 'swiftshader', 'swangle'] as const) {
      try {
        const [f] = await stills('DoctorProbe', {}, [0], () => path.join(dir, `probe-${gl}.png`), gl);
        const im = readPng(f);
        const white = count(im, { x0: 0, y0: 0, x1: im.w, y1: 400 }, p => p[0] > 240 && p[1] > 240 && p[2] > 240);
        const amber = count(im, { x0: 0, y0: 400, x1: 600, y1: im.h }, p => p[0] > 180 && p[1] > 100 && p[2] < 120);
        ok = white > 2000 && amber > 500; info = `gl=${gl}: text ${white} px, svg/blur ${amber} px`;
        if (ok) break;
      } catch (e) { info = `gl=${gl}: ${(e as Error).message.slice(0, 200)}`; }
    }
    await closeBrowser();
    res.push({ name: 'deep render probe (fonts + SVG + blur)', ok, info, fix: 'Try STUDIO_BROWSER_EXECUTABLE=/path/to/chrome, or a different --gl mode' });
  }
  for (const c of res) process.stdout.write(`${c.ok ? 'PASS' : c.optional ? 'INFO' : 'FAIL'}  ${c.name.padEnd(42)} ${c.info}${!c.ok && c.fix ? `\n      fix: ${c.fix}` : ''}\n`);
  const bad = res.filter(c => !c.ok && !c.optional);
  if (bad.length) fail('E_DOCTOR', 'doctor', `${bad.length} check(s) failed`, bad.map(b => b.fix).join(' | '));
  process.stdout.write('\nAll checks passed.\n');
});
