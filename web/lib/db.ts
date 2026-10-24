// Data access. Server-side only: talks to Supabase PostgREST RPCs with the anon key + dashboard token,
// or, in demo mode, to an in-memory copy of lib/demo.json.
import { cache } from 'react';
import demoFixture from './demo.json';
import { liveConfig } from './config';
import { londonParts } from './time';
import type { CollectionName, Collections, Doc } from './types';

export const ALL_COLLECTIONS: CollectionName[] = [
  'settings', 'series', 'arcs', 'posts', 'metrics', 'log', 'ytqueue', 'ideas', 'requests', 'notes',
  'vault', 'bible', 'ledger', 'guard', 'comments', 'actions', 'polls', 'retention', 'abtests', 'costs', 'health', 'sounds',
];
export const WRITABLE = ['settings', 'ideas', 'requests', 'notes', 'vault', 'comments'] as const;
export const REMOVABLE = ['ideas', 'requests', 'notes'] as const;
export type Writable = (typeof WRITABLE)[number];
export type Removable = (typeof REMOVABLE)[number];

export class DbError extends Error {
  constructor(message: string, readonly status?: number, readonly code?: string) {
    super(message);
    this.name = 'DbError';
  }
}

export interface LoadResult {
  data: Collections;
  fetchedAt: number;
  demo: boolean;
  error: string | null;
}

function emptyCollections(): Collections {
  const out = {} as Record<CollectionName, Doc<never>[]>;
  for (const n of ALL_COLLECTIONS) out[n] = [];
  return out as unknown as Collections;
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function normalise(raw: unknown): Collections {
  const out = emptyCollections();
  if (!isObj(raw)) return out;
  for (const name of ALL_COLLECTIONS) {
    const list = raw[name];
    if (!Array.isArray(list)) continue;
    const docs: Doc<never>[] = [];
    for (const d of list) {
      if (!isObj(d) || typeof d.id !== 'string') continue;
      docs.push({
        id: d.id,
        data: (isObj(d.data) ? d.data : {}) as never,
        version: typeof d.version === 'number' ? d.version : undefined,
        updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : undefined,
      });
    }
    (out as unknown as Record<string, Doc<never>[]>)[name] = docs;
  }
  return out;
}

/* ------------------------------------------------------------------ live */

function scrub(msg: string): string {
  const cfg = liveConfig();
  let m = msg;
  for (const secret of [cfg?.token, cfg?.anonKey]) if (secret) m = m.split(secret).join('[hidden]');
  return m.slice(0, 300);
}

/** Plain RPC without the dashboard token (sign-in rate limit only). */
export async function callRpcPlain<T>(fn: string, body: Record<string, unknown>): Promise<T | null> {
  const cfg = liveConfig(); if (!cfg) return null;
  const res = await fetch(`${cfg.url}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: cfg.anonKey, Authorization: `Bearer ${cfg.anonKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body), cache: 'no-store', signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) throw new DbError(`HTTP ${res.status}`, res.status);
  const t = await res.text(); return (t ? JSON.parse(t) : null) as T;
}

/** Token-guarded RPC (server only). Exported for the website's own posting worker. */
export async function callRpc<T>(fn: string, body: Record<string, unknown>): Promise<T> { return rpc<T>(fn, body); }

async function rpc<T>(fn: string, body: Record<string, unknown>): Promise<T> {
  const cfg = liveConfig();
  if (!cfg) throw new DbError('Database is not configured');
  let res: Response;
  try {
    res = await fetch(`${cfg.url}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: {
        apikey: cfg.anonKey,
        Authorization: `Bearer ${cfg.anonKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ p_token: cfg.token, ...body }),
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    });
  } catch (e) {
    const name = e instanceof Error ? e.name : '';
    throw new DbError(name === 'TimeoutError' ? 'The database took too long to answer' : 'Could not reach the database');
  }
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* not JSON */
  }
  if (!res.ok) {
    const j = isObj(json) ? json : {};
    const msg = typeof j.message === 'string' ? j.message : `HTTP ${res.status}`;
    const friendly = /not authori[sz]ed/i.test(msg) ? 'The dashboard token was rejected by the database' : msg;
    throw new DbError(scrub(friendly), res.status, typeof j.code === 'string' ? j.code : undefined);
  }
  if (isObj(json) && typeof json.error === 'string') throw new DbError(scrub(json.error));
  return json as T;
}

/* ------------------------------------------------------------------ demo */

const TIME_KEYS = new Set([
  'ts', 'at', 'publishedAt', 'createdAt', 'queuedAt', 'startedAt', 'updatedAt', 'publishAt', 'doneAt', 'runningSince', 'lastRunAt',
  'slotAt', 'scheduledAt', 'expiresAt', 'directionAt',
]);

function shiftTimes(v: unknown, offset: number): unknown {
  if (Array.isArray(v)) return v.map((x) => shiftTimes(x, offset));
  if (!isObj(v)) return v;
  const out: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v)) {
    if (TIME_KEYS.has(k) && typeof x === 'number' && x > 1e12) out[k] = x + offset;
    else if (k === 'thumb') out[k] = x;
    else out[k] = shiftTimes(x, offset);
  }
  return out;
}

interface DemoStore {
  data: Collections;
}

const g = globalThis as unknown as { __nightDemo?: DemoStore };

function demoStore(): DemoStore {
  if (g.__nightDemo) return g.__nightDemo;
  const fixture = demoFixture as unknown as { anchor: number; collections: unknown };
  const DAY = 86_400_000;
  // Whole-day shift so slot times (13:15, 21:15) stay on the clock and nothing lands in the future.
  const offset = Math.floor((Date.now() - fixture.anchor) / DAY) * DAY;
  const shifted = shiftTimes(fixture.collections, offset) as Record<string, unknown>;
  const data = normalise(shifted);
  for (const m of data.metrics) {
    const ts = m.data.ts;
    if (typeof ts === 'number') {
      const p = londonParts(ts);
      m.id = `${p.year}${String(p.month).padStart(2, '0')}${String(p.day).padStart(2, '0')}${String(p.hour).padStart(2, '0')}`;
    }
  }
  for (const list of Object.values(data) as Doc<Record<string, unknown>>[][]) {
    for (const d of list) {
      const t = (d.data.ts ?? d.data.createdAt ?? d.data.publishedAt ?? d.data.queuedAt) as number | undefined;
      d.updatedAt = new Date(typeof t === 'number' ? t : Date.now() - DAY).toISOString();
      d.version = 1;
    }
  }
  g.__nightDemo = { data };
  return g.__nightDemo;
}

/* ------------------------------------------------------------------ API */

async function readCollections(names: CollectionName[], limit: number): Promise<Collections> {
  if (!liveConfig()) {
    const store = demoStore().data;
    const out = emptyCollections();
    for (const n of names) (out as unknown as Record<string, unknown>)[n] = structuredClone(store[n]).slice(0, limit);
    return out;
  }
  const raw = await rpc<unknown>('night_read', { p_collections: names, p_limit: limit });
  return normalise(raw);
}

/** Everything the dashboard shows, read once per request (React cache dedupes layout + page). */
export const loadAll = cache(async (): Promise<LoadResult> => {
  const demo = !liveConfig();
  try {
    const data = await readCollections(ALL_COLLECTIONS, 400);
    return { data, fetchedAt: Date.now(), demo, error: null };
  } catch (e) {
    const msg = e instanceof DbError ? e.message : 'Unexpected error while reading the database';
    if (!(e instanceof DbError)) console.error('[night] read failed');
    return { data: emptyCollections(), fetchedAt: Date.now(), demo, error: msg };
  }
});

export async function readDoc<T>(collection: CollectionName, id: string): Promise<T | null> {
  const all = await readCollections([collection], 400);
  const d = (all[collection] as Doc<unknown>[]).find((x) => x.id === id);
  return (d?.data as T) ?? null;
}

export async function writeDoc(collection: Writable, id: string, data: Record<string, unknown>, merge = true): Promise<void> {
  if (!(WRITABLE as readonly string[]).includes(collection)) throw new DbError('That collection is read-only');
  if (!liveConfig()) {
    const list = demoStore().data[collection] as Doc<Record<string, unknown>>[];
    const i = list.findIndex((d) => d.id === id);
    const now = new Date().toISOString();
    if (i >= 0) {
      const prev = list[i];
      list[i] = { id, data: merge ? { ...prev.data, ...data } : { ...data }, version: (prev.version ?? 1) + 1, updatedAt: now };
    } else {
      list.unshift({ id, data: { ...data }, version: 1, updatedAt: now });
    }
    return;
  }
  await rpc('night_write', { p_collection: collection, p_id: id, p_data: data, p_merge: merge });
}

export async function removeDoc(collection: Removable, id: string): Promise<void> {
  if (!(REMOVABLE as readonly string[]).includes(collection)) throw new DbError('That collection cannot be deleted from');
  if (!liveConfig()) {
    const store = demoStore().data;
    (store as unknown as Record<string, Doc<unknown>[]>)[collection] = (store[collection] as Doc<unknown>[]).filter((d) => d.id !== id);
    return;
  }
  try {
    await rpc('night_remove', { p_collection: collection, p_id: id });
  } catch (e) {
    // Older databases name the function night_delete.
    if (e instanceof DbError && (e.code === 'PGRST202' || e.status === 404)) {
      await rpc('night_delete', { p_collection: collection, p_id: id });
      return;
    }
    throw e;
  }
}
