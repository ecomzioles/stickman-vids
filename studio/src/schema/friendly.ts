import type { ZodError, ZodIssue } from 'zod';

export function levenshtein(a: string, b: string): number {
  const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
  return prev[n];
}
export function nearest(word: string, options: readonly string[], max = 2): string | null {
  let best: string | null = null, bd = Infinity;
  for (const o of options) { const d = levenshtein(word.toLowerCase(), o.toLowerCase()); if (d < bd) { bd = d; best = o; } }
  return bd <= max ? best : null;
}

function fmtPath(p: (string | number)[]): string {
  return p.map(x => (typeof x === 'number' ? `[${x}]` : x)).join(' › ').replace(/ › \[/g, '[');
}

/** Turn zod issues into short `file › path: message` lines, max 10, with "did you mean" for unknown keys. */
export function friendlyZodError(err: ZodError, file: string, knownKeys: (path: (string | number)[]) => readonly string[] = () => []): string[] {
  const out: string[] = [];
  const add = (i: ZodIssue, msg: string) => out.push(`${file} › ${fmtPath(i.path as (string | number)[]) || '(root)'}: ${msg}`);
  for (const i of err.issues) {
    if (i.code === 'unrecognized_keys') {
      for (const k of i.keys) {
        const sug = nearest(k, knownKeys(i.path as (string | number)[]));
        add({ ...i, path: [...i.path, k] } as ZodIssue, `unknown key${sug ? ` (did you mean "${sug}"?)` : ''}`);
      }
    } else if (i.code === 'invalid_enum_value') {
      const sug = nearest(String(i.received), i.options.map(String), 3);
      add(i, `"${String(i.received)}" is not allowed${sug ? ` (did you mean "${sug}"?)` : ''}. Allowed: ${i.options.slice(0, 12).join(', ')}${i.options.length > 12 ? ', …' : ''}`);
    } else if (i.code === 'invalid_type') {
      add(i, `expected ${i.expected}, received ${i.received}`);
    } else add(i, i.message);
    if (out.length >= 10) break;
  }
  if (err.issues.length > out.length) out.push(`… and ${err.issues.length - out.length} more`);
  return out;
}
