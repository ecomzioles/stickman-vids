// Direct Composio client for the website's own posting worker (server only). It uses the owner's Composio API key,
// which lives in the database's private secrets table and is read with the dashboard token. Nothing here goes through Claude.
import { createHash } from 'node:crypto';
import { callRpc } from './db';

const BASE = (process.env.COMPOSIO_BASE_URL?.trim() || 'https://backend.composio.dev') + '/api/v3.1';

export class ComposioError extends Error {
  constructor(message: string, readonly status?: number, readonly quota = false) { super(message); this.name = 'ComposioError'; }
}

export async function composioKey(): Promise<string | null> {
  try { return (await callRpc<string | null>('night_secret_get', { p_key: 'composio_api_key' })) || null; } catch { return null; }
}

const scrub = (s: string, key: string) => (key ? s.split(key).join('[key]') : s).slice(0, 400);

async function call<T>(key: string, method: string, path: string, body?: unknown, query?: Record<string, string>): Promise<T> {
  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(query ?? {})) url.searchParams.set(k, v);
  const res = await fetch(url, {
    method, headers: { 'x-api-key': key, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store', signal: AbortSignal.timeout(55_000),
  });
  const text = await res.text();
  let json: any = null; try { json = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  if (!res.ok) {
    const msg = json?.error?.message ?? json?.message ?? `HTTP ${res.status}`;
    throw new ComposioError(scrub(String(msg), key), res.status, /quota/i.test(String(msg)));
  }
  return json as T;
}

export interface ExecResult { data: any; error: string | null; successful: boolean }

/** Run one Composio tool for a connected account. Throws on a failed run; quota errors are flagged. */
export async function execute(key: string, slug: string, connectedAccountId: string, args: Record<string, unknown>, userId = 'hushfloor'): Promise<any> {
  // Composio needs the account's user id alongside the connected account id
  const base = { connected_account_id: connectedAccountId, user_id: userId, arguments: args };
  let r: ExecResult;
  try {
    r = await call<ExecResult>(key, 'POST', `/tools/execute/${slug}`, { ...base, version: 'latest' });
  } catch (e) {
    // some accounts reject an explicit version; retry without it
    if (e instanceof ComposioError && /version/i.test(e.message)) r = await call<ExecResult>(key, 'POST', `/tools/execute/${slug}`, base);
    else throw e;
  }
  if (!r.successful) throw new ComposioError(scrub(String(r.error ?? 'tool failed'), key), undefined, /quota|exceeded/i.test(String(r.error)));
  return r.data;
}

/** Call the platform API directly through the connection (full URL). */
export async function proxy(key: string, connectedAccountId: string, method: 'GET' | 'POST' | 'PUT', endpoint: string, body?: unknown): Promise<any> {
  const r = await call<{ status: number; data?: any }>(key, 'POST', '/tools/execute/proxy', { endpoint, method, connected_account_id: connectedAccountId, ...(body === undefined ? {} : { body }) });
  if (r.status >= 400) {
    const msg = JSON.stringify(r.data ?? {}).slice(0, 300);
    throw new ComposioError(`${method} ${new URL(endpoint).pathname} ${r.status}: ${msg}`, r.status, /quota/i.test(msg));
  }
  return r.data;
}

/** Stage a file (by public URL) in Composio storage for a tool that takes a file, e.g. a YouTube upload. Returns the s3key. */
export async function stageFile(key: string, fileUrl: string, filename: string, mimetype: string, toolkit: string, tool: string): Promise<string> {
  const res = await fetch(fileUrl, { cache: 'no-store', signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new ComposioError(`Could not download ${filename} (${res.status})`);
  const buf = Buffer.from(await res.arrayBuffer());
  const md5 = createHash('md5').update(buf).digest('hex');
  const req = await call<{ key: string; new_presigned_url?: string; newPresignedUrl?: string }>(key, 'POST', '/files/upload/request', { toolkit_slug: toolkit, tool_slug: tool, filename, mimetype, md5 });
  const put = req.new_presigned_url ?? req.newPresignedUrl;
  if (put) {
    const up = await fetch(put, { method: 'PUT', headers: { 'Content-Type': mimetype }, body: buf, signal: AbortSignal.timeout(40_000) });
    if (!up.ok) throw new ComposioError(`File staging failed (${up.status})`);
  }
  return req.key;
}

export interface Account { id: string; toolkit: string; status: string; userId?: string; label: string; createdAt?: string }

export async function listAccounts(key: string, toolkits: string[]): Promise<Account[]> {
  const r = await call<{ items?: any[] }>(key, 'GET', '/connected_accounts', undefined, { toolkit_slugs: toolkits.join(','), limit: '50' });
  return (r.items ?? []).map((it) => {
    const d = it.data ?? it.state?.val ?? {};
    const label = d.username ?? d.user_name ?? d.channel_title ?? d.name ?? it.alias ?? it.user_id ?? it.id;
    return { id: it.id, toolkit: it.toolkit?.slug ?? '', status: it.status ?? '', userId: it.user_id, label: String(label), createdAt: it.created_at };
  });
}

/** A Composio-managed sign-in link for a toolkit (creates the managed auth config the first time). */
export async function connectLink(key: string, toolkit: string, callbackUrl: string): Promise<string> {
  const list = await call<{ items?: any[] }>(key, 'GET', '/auth_configs', undefined, { toolkit_slug: toolkit, limit: '20' });
  let cfg = (list.items ?? []).find((c) => (c.toolkit?.slug ?? '') === toolkit && c.status !== 'DISABLED');
  if (!cfg) {
    const made = await call<any>(key, 'POST', '/auth_configs', { toolkit: { slug: toolkit }, auth_config: { type: 'use_composio_managed_auth' } });
    cfg = made.auth_config ?? made;
  }
  const link = await call<{ redirect_url: string }>(key, 'POST', '/connected_accounts/link', { auth_config_id: cfg.id, user_id: 'hushfloor', callback_url: callbackUrl });
  return link.redirect_url;
}
