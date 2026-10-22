import { appendFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import type { LogFn } from './stage.ts';

const SECRET_RE = /(xi-api-key|api[_-]?key|authorization|bearer|token|secret)["':=\s]+[A-Za-z0-9._\-]{8,}/gi;
export const redact = (s: string) => s.replace(SECRET_RE, '$1=<redacted>');

export function makeLogger(outDir: string | null, opts: { verbose?: boolean; json?: boolean } = {}): LogFn {
  if (outDir) mkdirSync(outDir, { recursive: true });
  const file = outDir ? path.join(outDir, 'log.jsonl') : null;
  return (stage, level, msg, data) => {
    const rec = { ts: new Date().toISOString(), stage, level, msg: redact(msg), data };
    if (file) { try { appendFileSync(file, redact(JSON.stringify(rec)) + '\n'); } catch { /* disk issues are reported elsewhere */ } }
    if (opts.json) { process.stderr.write(redact(JSON.stringify(rec)) + '\n'); return; }
    if (level === 'info' && !opts.verbose && msg !== 'cache hit' && !msg.startsWith('done') && !msg.startsWith('would')) {
      if (!msg.startsWith('»')) return;
    }
    const tag = level === 'error' ? 'ERR ' : level === 'warn' ? 'WARN' : '    ';
    process.stderr.write(`${tag} ${stage.padEnd(9)} ${redact(msg)}\n`);
  };
}
