// Supabase Edge Function "factory": the only way to write video files and vault entries from outside the dashboard.
// Callers prove who they are in one of two ways:
//  - the daily GitHub Actions job: a GitHub OIDC token (no stored secret) for ecomzioles/stickman-vids on the default
//    branch, from a scheduled or manual run;
//  - the website: the x-factory-key header (night.secrets factory_key).
// Actions: config (settings, vault, open story ideas), sign (signed upload URLs), delete, put (vault/health/settings/requests/ideas docs), log.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import { createRemoteJWKSet, jwtVerify } from 'npm:jose@5.9.6';

const REPO = 'ecomzioles/stickman-vids';
const AUDIENCE = 'hushfloor-factory';
const BRANCH = 'claude/friendly-franklin-x3rojl'; // the repo's default branch
const PREFIX = 'hf-u9Kq4mZ2vT7xR3pL/';
const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const jwks = createRemoteJWKSet(new URL('https://token.actions.githubusercontent.com/.well-known/jwks'));

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });

function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await sb.rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data as T;
}

async function who(req: Request): Promise<string | null> {
  const key = req.headers.get('x-factory-key');
  if (key) {
    const real = await rpc<string | null>('night_factory_secret', { p_key: 'factory_key' });
    return real && same(key, real) ? 'key' : null;
  }
  const auth = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!auth) return null;
  try {
    const { payload } = await jwtVerify(auth, jwks, { issuer: 'https://token.actions.githubusercontent.com', audience: AUDIENCE });
    const okEvent = ['schedule', 'workflow_dispatch'].includes(String(payload.event_name));
    if (payload.repository !== REPO || !okEvent) return null;
    // only the default branch (where the scheduled workflow lives) may write
    if (payload.ref !== `refs/heads/${BRANCH}`) return null;
    return 'github';
  } catch { return null; }
}

const okPath = (p: unknown): p is string => typeof p === 'string' && p.startsWith(PREFIX) && !p.includes('..') && /^[A-Za-z0-9/_.-]+$/.test(p);

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const caller = await who(req);
  if (!caller) return json({ error: 'not authorised' }, 401);
  let body: any; try { body = await req.json(); } catch { return json({ error: 'bad json' }, 400); }
  try {
    switch (body.action) {
      case 'config': {
        const docs = await rpc<any[]>('night_factory_read', { p_collections: ['vault', 'settings', 'posts', 'ideas'] });
        const settings = docs.find((d) => d.collection === 'settings' && d.id === 'main')?.data ?? {};
        const vault = docs.filter((d) => d.collection === 'vault').map((d) => ({ id: d.id, status: d.data.status, slotAt: d.data.slotAt, night: d.data.night, part: d.data.part, arcTag: d.data.arcTag, title: d.data.title, teaser: d.data.teaser, format: d.data.format, factory: d.data.factory ?? false, factoryMeta: d.data.factoryMeta ?? null }));
        const posted = docs.filter((d) => d.collection === 'posts').map((d) => d.id);
        // viewer and owner story ideas waiting to be made (newest and most liked first)
        const ideas = docs.filter((d) => d.collection === 'ideas' && (d.data?.status ?? 'new') === 'new').map((d) => ({ id: d.id, text: String(d.data.text ?? '').slice(0, 400), source: d.data.source ?? 'owner', likes: Number(d.data.likes ?? 0), createdAt: Number(d.data.createdAt ?? 0) }));
        const gemini = caller === 'github' || caller === 'key' ? await rpc<string | null>('night_factory_secret', { p_key: 'gemini_api_key' }) : undefined;
        return json({ caller, factory: settings.factory ?? {}, slotsLocal: settings.slotsLocal ?? null, continuous: settings.continuous ?? settings.factory?.continuous ?? { enabled: false, bufferDays: 2 }, vault, posted, ideas, gemini });
      }
      case 'sign': {
        const paths: unknown[] = Array.isArray(body.paths) ? body.paths.slice(0, 20) : [];
        const out: Record<string, string> = {};
        for (const p of paths) {
          if (!okPath(p)) return json({ error: `bad path ${String(p)}` }, 400);
          const { data, error } = await sb.storage.from('videos').createSignedUploadUrl(p, { upsert: true });
          if (error) throw new Error(`sign ${p}: ${error.message}`);
          out[p] = data.signedUrl;
        }
        return json({ urls: out });
      }
      case 'delete': {
        const paths: unknown[] = Array.isArray(body.paths) ? body.paths.slice(0, 50) : [];
        if (!paths.every(okPath)) return json({ error: 'bad path' }, 400);
        const { error } = await sb.storage.from('videos').remove(paths as string[]);
        if (error) throw new Error(`delete: ${error.message}`);
        return json({ ok: true, removed: paths.length });
      }
      case 'put': {
        const docs: any[] = Array.isArray(body.docs) ? body.docs.slice(0, 20) : [];
        for (const d of docs) await rpc('night_factory_put', { p_collection: d.collection, p_id: d.id, p_data: d.data, p_merge: d.merge !== false });
        return json({ ok: true, wrote: docs.length });
      }
      case 'log': {
        await rpc('night_factory_log', { p_level: String(body.level ?? 'info'), p_msg: `factory: ${String(body.msg ?? '')}` });
        return json({ ok: true });
      }
      default: return json({ error: 'unknown action' }, 400);
    }
  } catch (e) {
    return json({ error: (e as Error).message.slice(0, 300) }, 500);
  }
});
