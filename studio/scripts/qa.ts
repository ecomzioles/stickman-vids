import path from 'node:path';
import { existsSync } from 'node:fs';
import { cli } from '../src/cli.ts';
import { fail } from '../src/core/errors.ts';
import { runQa } from '../src/qa/qa.ts';
import { outDirFor } from '../src/pipeline/build.ts';

cli(async (a) => {
  const t = a._[0];
  if (!t) fail('E_USAGE', 'qa', 'No episode given', 'Usage: npm run qa -- out/<episode>   (or episodes/<episode>.json)');
  const dir = t.endsWith('.json') ? outDirFor(t) : path.resolve(t);
  if (!existsSync(path.join(dir, 'final.mp4'))) fail('E_ASSET_MISSING', 'qa', `${path.join(dir, 'final.mp4')} does not exist`, 'Build the episode first: npm run build -- episodes/<name>.json');
  const r = await runQa(dir);
  for (const g of r.gates) process.stdout.write(`${g.status.toUpperCase().padEnd(5)} ${g.id.padEnd(4)} ${g.name.padEnd(30)} ${g.value}${g.status === 'error' ? `   (needs ${g.threshold})` : ''}\n`);
  process.stdout.write(`\n${r.errors} errors, ${r.warnings} warnings · ${path.relative(process.cwd(), path.join(dir, 'qa.json'))} · contact sheet ${path.relative(process.cwd(), path.join(dir, 'contact.png'))}\n`);
  if (r.errors) fail('E_QA_GATE', 'qa', `${r.errors} gate(s) failed`, 'Fix the listed gates and rebuild');
});
