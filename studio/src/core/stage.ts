import { promises as fs } from 'node:fs';
import path from 'node:path';
import { writeAtomic, exists } from './run.ts';

export type LogFn = (stage: string, level: 'info' | 'warn' | 'error', msg: string, data?: unknown) => void;
export interface StageCtx { outDir: string; force: Set<string>; log: LogFn; dryRun?: boolean; planned?: string[] }

/** Runs fn unless every output exists and the stored input-hash matches. */
export async function stage<T>(ctx: StageCtx, name: string, inputHash: string, outputs: string[], fn: () => Promise<T>): Promise<{ cached: boolean; value?: T }> {
  const stamp = path.join(ctx.outDir, `.stage-${name}.hash`);
  const all = (await Promise.all(outputs.map(exists))).every(Boolean);
  const prev = await fs.readFile(stamp, 'utf8').catch(() => '');
  if (all && prev === inputHash && !ctx.force.has(name) && !ctx.force.has('all')) {
    ctx.log(name, 'info', 'cache hit');
    return { cached: true };
  }
  if (ctx.dryRun) { ctx.planned?.push(name); ctx.log(name, 'info', 'would run'); return { cached: true }; }
  const t0 = Date.now();
  const value = await fn();
  await writeAtomic(stamp, inputHash);
  ctx.log(name, 'info', `done in ${Date.now() - t0}ms`);
  return { cached: false, value };
}
