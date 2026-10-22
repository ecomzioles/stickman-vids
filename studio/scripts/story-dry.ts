// npm run story:dry -- [--count N] [--seed S]
// Proves the story-engine plumbing offline: runs the five passes with the deterministic stub model into a scratch
// series (out/dry), N episodes back to back (default 10), then checks pairwise similarity and kit repetition.
import path from 'node:path';
import { rmSync, mkdirSync } from 'node:fs';
import { cli } from '../src/cli.ts';
import { ROOT } from '../src/core/config.ts';
import { runStory } from '../src/writer/engine.ts';
import { StubModel } from '../src/writer/stub.ts';
import { loadLedger, similarityMatrix, repetitiveness, SIMILARITY_THRESHOLD } from '../src/writer/originality.ts';
import { kitKey } from '../src/design/kit.ts';

cli(async (a) => {
  const count = Number(a.flags.count ?? 10), seed0 = Number(a.flags.seed ?? 101);
  const base = path.join(ROOT, 'out', 'dry');
  rmSync(base, { recursive: true, force: true });
  const seriesDir = path.join(base, 'series'), episodesDir = path.join(base, 'episodes');
  mkdirSync(episodesDir, { recursive: true });
  const rows: string[] = [];
  for (let i = 0; i < count; i++) {
    const seed = seed0 + i * 37;
    const r = await runStory({ name: `dry-${String(i + 1).padStart(2, '0')}`, seed, model: new StubModel(seed), mode: 'new', seriesDir, episodesDir, outRoot: path.join(base, 'out') });
    rows.push(`${r.name}  ${r.words} words  ~${r.storySec}s  rounds ${r.rounds}  kit ${r.kit.grade}/${r.kit.locationSet}/${r.kit.ruleCard}  hook "${r.hook.used}" (${r.hook.pattern})  maxSim ${r.similarity.max}`);
  }
  const led = loadLedger(path.join(seriesDir, 'originality.json'));
  const { matrix } = similarityMatrix(led.entries);
  let maxPair = 0; for (let i = 0; i < matrix.length; i++) for (let j = 0; j < matrix.length; j++) if (i !== j) maxPair = Math.max(maxPair, matrix[i][j]);
  const keys = led.entries.map(e => kitKey(e.kit)).reverse();
  let kitRepeat = 0; keys.forEach((k, i) => { if (keys.slice(Math.max(0, i - 5), i).includes(k)) kitRepeat++; });
  const pats = led.entries.map(e => e.hookPattern).reverse();
  let patRepeat = 0; pats.forEach((p, i) => { if (pats.slice(Math.max(0, i - 4), i).includes(p)) patRepeat++; });
  process.stdout.write(rows.join('\n') + `\n\npairwise max similarity ${maxPair} (threshold ${SIMILARITY_THRESHOLD}) · kit repeats within 5: ${kitRepeat} · hook-pattern repeats within 5: ${patRepeat} · repetitiveness ${repetitiveness(led.entries)}/100\n`);
  if (maxPair >= SIMILARITY_THRESHOLD || kitRepeat || patRepeat) process.exitCode = 1;
});
