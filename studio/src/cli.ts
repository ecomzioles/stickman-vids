import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import 'dotenv/config';
import { StudioError, exitCodeFor } from './core/errors.ts';
import { killChildren } from './core/run.ts';
import { redact } from './core/logger.ts';

export interface Args { _: string[]; flags: Record<string, string | boolean> }
export function parseArgs(argv = process.argv.slice(2)): Args {
  const a: Args = { _: [], flags: {} };
  for (let i = 0; i < argv.length; i++) {
    const t = argv[i];
    if (t.startsWith('--')) {
      const [k, v] = t.slice(2).split('=');
      if (v !== undefined) a.flags[k] = v;
      else if (argv[i + 1] && !argv[i + 1].startsWith('--') && ['force', 'scene', 'at', 'winner', 'night', 'seed', 'choose', 'gender', 'mode', 'concurrency', 'file', 'frame', 'premise', 'tag', 'target', 'results', 'series', 'memory', 'url', 'recent', 'prefer', 'scenes', 'looks', 'out', 'model', 'grade', 'direction', 'count', 'next', 'ideas'].includes(k)) a.flags[k] = argv[++i];
      else a.flags[k] = true;
    } else a._.push(t);
  }
  return a;
}

/** Runs a CLI main: prints StudioErrors as message + remedy (no stack), writes error.json, exits with the mapped code. */
export function cli(main: (a: Args) => Promise<void>, opts: { errorDir?: (a: Args) => string | null } = {}) {
  const args = parseArgs();
  const onSig = () => { killChildren(); process.stderr.write('\nE_INTERRUPTED: Stopped; partial files removed (outputs are written atomically).\n'); process.exit(130); };
  process.on('SIGINT', onSig); process.on('SIGTERM', onSig);
  main(args).then(() => process.exit(0)).catch((e: unknown) => {
    killChildren();
    const err = e instanceof StudioError ? e : new StudioError('E_UNEXPECTED', 'validate', (e as Error)?.message ?? String(e), 'Run `npm run doctor`, then attach error.json when reporting the problem', e);
    const dir = opts.errorDir?.(args);
    if (dir) { try { mkdirSync(dir, { recursive: true }); writeFileSync(path.join(dir, 'error.json'), redact(JSON.stringify(err.toJSON(), null, 2))); } catch { /* best effort */ } }
    if (args.flags.json) process.stdout.write(JSON.stringify({ ok: false, error: err.toJSON() }) + '\n');
    process.stderr.write(`\n✖ ${err.code} (${err.stage})\n${redact(err.message)}\n`);
    if (args.flags.verbose && err.cause instanceof Error) process.stderr.write(`${err.cause.stack}\n`);
    process.stderr.write(`→ ${err.remedy}\n`);
    process.exit(exitCodeFor(err));
  });
}
