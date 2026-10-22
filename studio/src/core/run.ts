import { execFile, spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fail, StudioError, type Stage } from './errors.ts';

export interface RunOpts { stage: Stage; timeoutMs?: number; cwd?: string; okCodes?: number[]; env?: NodeJS.ProcessEnv; input?: string }
export interface RunResult { stdout: string; stderr: string; code: number }

const children = new Set<import('node:child_process').ChildProcess>();
export function killChildren() { for (const c of children) { try { c.kill('SIGKILL'); } catch { /* gone */ } } }

/** Run a binary with an argument array (never a shell). Rejects with a StudioError. */
export function run(bin: string, args: string[], o: RunOpts): Promise<RunResult> {
  const timeout = o.timeoutMs ?? 10 * 60_000;
  const ok = o.okCodes ?? [0];
  return new Promise((resolve, reject) => {
    const child = execFile(bin, args, { cwd: o.cwd, timeout, maxBuffer: 512 * 1024 * 1024, env: o.env ?? process.env, windowsHide: true },
      (err, stdout, stderr) => {
        children.delete(child);
        const e = err as (NodeJS.ErrnoException & { killed?: boolean; code?: number | string }) | null;
        if (e && e.code === 'ENOENT') {
          return reject(new StudioError('E_BIN_MISSING', o.stage, `${bin} was not found`, 'Run `npm run doctor` to see what is missing', err));
        }
        if (e?.killed) {
          return reject(new StudioError('E_TIMEOUT', o.stage, `${path.basename(bin)} timed out after ${timeout}ms`, 'Re-run; if it repeats raise timeouts.* in studio.config.json or lower --concurrency', err));
        }
        const code = e && typeof e.code === 'number' ? e.code : e ? 1 : 0;
        if (!ok.includes(code)) {
          return reject(new StudioError('E_PROC', o.stage, `${path.basename(bin)} exited ${code}: ${String(stderr).slice(-1500)}`, 'See log.jsonl for the full stderr; run `npm run doctor`', err, { args }));
        }
        resolve({ stdout: String(stdout), stderr: String(stderr), code });
      });
    children.add(child);
    if (o.input !== undefined) { child.stdin?.end(o.input); }
  });
}

/** Like run() but streams stderr lines to a callback (used for long renders). */
export function runStreaming(bin: string, args: string[], o: RunOpts & { onLine?: (line: string) => void }): Promise<RunResult> {
  const timeout = o.timeoutMs ?? 30 * 60_000;
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { cwd: o.cwd, env: o.env ?? process.env, windowsHide: true });
    children.add(child);
    let out = '', errS = '';
    const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new StudioError('E_TIMEOUT', o.stage, `${path.basename(bin)} timed out after ${timeout}ms`, 'Raise timeouts.renderMs in studio.config.json')); }, timeout);
    const feed = (buf: Buffer, isErr: boolean) => {
      const s = buf.toString();
      if (isErr) errS += s; else out += s;
      if (errS.length > 4_000_000) errS = errS.slice(-2_000_000);
      if (out.length > 4_000_000) out = out.slice(-2_000_000);
      if (o.onLine) for (const l of s.split(/\r?\n/)) if (l.trim()) o.onLine(l);
    };
    child.stdout.on('data', b => feed(b, false));
    child.stderr.on('data', b => feed(b, true));
    child.on('error', e => { clearTimeout(timer); children.delete(child); reject(new StudioError('E_BIN_MISSING', o.stage, `${bin}: ${e.message}`, 'Run `npm run doctor`', e)); });
    child.on('close', code => {
      clearTimeout(timer); children.delete(child);
      if (code !== 0) return reject(new StudioError('E_PROC', o.stage, `${path.basename(bin)} exited ${code}: ${(errS + out).slice(-2000)}`, 'See render.log in the episode output folder', undefined, { args }));
      resolve({ stdout: out, stderr: errS, code: 0 });
    });
  });
}

export async function withRetry<T>(fn: () => Promise<T>, o: { label: string; tries?: number; baseMs?: number; retryable: (e: any) => boolean }): Promise<T> {
  const tries = o.tries ?? 3;
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    try { return await fn(); } catch (e) {
      last = e;
      if (!o.retryable(e) || i === tries - 1) break;
      const wait = (o.baseMs ?? 800) * 2 ** i + Math.floor(Math.random() * 250); // jitter is fine outside render code
      await new Promise(r => setTimeout(r, wait));
    }
  }
  throw last;
}

export async function writeAtomic(file: string, data: string | Uint8Array): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}`;
  await fs.writeFile(tmp, data);
  await fs.rename(tmp, file);
}

/** Atomically move a file produced elsewhere (e.g. by ffmpeg into a tmp name) into place. */
export async function tmpPath(file: string): Promise<string> {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const ext = path.extname(file);
  return `${file.slice(0, file.length - ext.length)}.tmp-${process.pid}${ext}`;
}

export function sha(...parts: (string | Uint8Array)[]): string {
  const h = crypto.createHash('sha256');
  for (const p of parts) h.update(p);
  return h.digest('hex').slice(0, 16);
}

export async function fileSha(file: string): Promise<string> {
  const buf = await fs.readFile(file);
  return sha(buf);
}

export const exists = (p: string) => fs.access(p).then(() => true, () => false);

export { fail };
