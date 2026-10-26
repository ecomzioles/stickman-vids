// Starts the video maker on GitHub Actions from the website (server only). Uses the owner's fine-grained GitHub token,
// stored in the database's private secrets; it only needs "Actions: read and write" on this one repository.
import { callRpc } from './db';

export const REPO = 'ecomzioles/stickman-vids';
export const WORKFLOW = 'factory.yml';
export const BRANCH = 'claude/friendly-franklin-x3rojl';

const gh = (token: string, path: string, init: RequestInit = {}) => fetch(`https://api.github.com/repos/${REPO}${path}`, {
  ...init, cache: 'no-store', signal: AbortSignal.timeout(15_000),
  headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json', ...(init.headers ?? {}) },
});

export async function githubToken(): Promise<string | null> {
  try { return (await callRpc<string | null>('night_secret_get', { p_key: 'github_token' })) || null; } catch { return null; }
}

/** true when the token can see and run the video maker workflow */
export async function checkToken(token: string): Promise<boolean> {
  const r = await gh(token, `/actions/workflows/${WORKFLOW}`).catch(() => null);
  return !!r && r.ok;
}

export async function startGenerate(token: string, inputs: Record<string, string>): Promise<void> {
  const r = await gh(token, `/actions/workflows/${WORKFLOW}/dispatches`, { method: 'POST', body: JSON.stringify({ ref: BRANCH, inputs }) });
  if (r.status !== 204) {
    const j = await r.json().catch(() => ({}));
    throw new Error(r.status === 401 || r.status === 403 || r.status === 404 ? 'GitHub refused the key. Make a new one with "Actions: Read and write" for stickman-vids.' : String(j?.message ?? `GitHub said ${r.status}`));
  }
}

/** GitHub Actions minutes used by this repository since the 1st of this month (UTC), estimated from run times.
 *  The Mac app build counts 10x (macOS minutes). null when the token cannot read runs. */
export async function monthMinutes(token: string): Promise<{ used: number; runs: number; factoryRuns: number } | null> {
  const d = new Date();
  const since = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-01`;
  let used = 0, runs = 0, factoryRuns = 0;
  for (let page = 1; page <= 4; page++) {
    const r = await gh(token, `/actions/runs?created=%3E%3D${since}&per_page=100&page=${page}`).catch(() => null);
    if (!r || !r.ok) return page === 1 ? null : { used, runs, factoryRuns };
    const j = await r.json() as { workflow_runs?: { path?: string; run_started_at?: string; updated_at?: string; status?: string }[] };
    const list = j.workflow_runs ?? [];
    for (const w of list) {
      if (!w.run_started_at || !w.updated_at) continue;
      const end = w.status === 'completed' ? Date.parse(w.updated_at) : Date.now();
      const mins = Math.max(1, Math.ceil((end - Date.parse(w.run_started_at)) / 60_000));
      const mac = String(w.path ?? '').includes('desktop');
      used += mac ? mins * 10 : mins; runs++;
      if (String(w.path ?? '').includes(WORKFLOW)) factoryRuns++;
    }
    if (list.length < 100) break;
  }
  return { used, runs, factoryRuns };
}
