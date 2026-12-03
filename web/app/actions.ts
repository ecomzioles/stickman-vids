'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { SESSION_COOKIE, verifySessionToken } from '@/lib/auth';
import { DbError, loadAll, removeDoc, writeDoc } from '@/lib/db';
import { isValidSlot } from '@/lib/time';
import { nextCheckAt, requestFor, upcoming } from '@/lib/model';
import { time } from '@/lib/time';

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

class AuthError extends Error {}
class ValidationError extends Error {}

async function requireSession(): Promise<void> {
  const jar = await cookies();
  if (!(await verifySessionToken(jar.get(SESSION_COOKIE)?.value))) throw new AuthError();
}

async function run(fn: () => Promise<string | void>): Promise<ActionResult> {
  try {
    await requireSession();
    const message = await fn();
    revalidatePath('/', 'layout');
    return { ok: true, message: message || undefined };
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, error: 'Your session has ended. Sign in again.' };
    if (e instanceof ValidationError) return { ok: false, error: e.message };
    if (e instanceof DbError) return { ok: false, error: `Could not save: ${e.message}` };
    console.error('[hushfloor] action failed');
    return { ok: false, error: 'Something went wrong. Try again in a moment.' };
  }
}

const isId = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_.:-]{1,120}$/.test(v);
function newId(prefix: string): string {
  const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
  const rand = Array.from(crypto.getRandomValues(new Uint8Array(3)), (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}-${stamp}-${rand}`;
}
function text(v: unknown, field: string, max: number): string {
  if (typeof v !== 'string') throw new ValidationError(`${field} must be text`);
  const s = v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  if (!s) throw new ValidationError(`${field} cannot be empty`);
  if (s.length > max) throw new ValidationError(`${field} is too long (${s.length} of ${max})`);
  return s;
}
const pickup = () => `It goes out at the next check, ${time(nextCheckAt(Date.now()))}.`;

/* ---------------------------------------------------------------- videos */

export async function postNow(vaultId: unknown): Promise<ActionResult> {
  return run(async () => {
    if (!isId(vaultId)) throw new ValidationError('Unknown video');
    const { data } = await loadAll();
    const v = data.vault.find((d) => d.id === vaultId)?.data as any;
    if (!v || !upcoming(data).some((x) => x.id === vaultId)) throw new ValidationError('That video is not waiting to post');
    if (v.status === 'review') throw new ValidationError('That is a test video for review. It never posts.');
    if (!v.finalUrl) throw new ValidationError('That video is not uploaded yet, so it cannot post');
    const now = Date.now();
    // the website posts it itself: make it due right now and start the upload in this same click
    await writeDoc('vault', vaultId, { slotAt: now - 1000, postNowAt: now, hold: false, postNowRequest: null });
    const old = requestFor(data, vaultId);
    if (old) await writeDoc('requests', old.id, { status: 'done', doneAt: now, result: 'posted by the website' }).catch(() => undefined);
    const { runAutopost } = await import('@/lib/autopost');
    const r = await runAutopost(now).catch(() => null);
    const started = r?.did?.some((d) => d.startsWith(`${vaultId} `));
    const err = r?.errors?.find((e) => e.startsWith(`${vaultId} `));
    if (err) throw new ValidationError(`Instagram refused it: ${err.replace(`${vaultId} `, '')}`);
    return started
      ? 'Posting now. Instagram takes about a minute to process a Reel, then it goes live by itself (usually within 2 minutes).'
      : 'Posting now. It goes live within about 2 minutes.';
  });
}

export async function cancelRequest(id: unknown, vaultId?: unknown): Promise<ActionResult> {
  return run(async () => {
    if (!isId(id)) throw new ValidationError('Unknown request');
    await removeDoc('requests', id);
    if (isId(vaultId)) await writeDoc('vault', vaultId, { postNowRequest: null });
    return 'Cancelled.';
  });
}

export async function setHold(vaultId: unknown, hold: unknown): Promise<ActionResult> {
  return run(async () => {
    if (!isId(vaultId) || typeof hold !== 'boolean') throw new ValidationError('Invalid request');
    // a test autovid has no slot: holding then releasing it would make it due at once, so it is left alone here
    const { data } = await loadAll();
    if ((data.vault.find((d) => d.id === vaultId)?.data as any)?.status === 'review') throw new ValidationError('This is a test video for review. It has no posting slot and never posts.');
    await writeDoc('vault', vaultId, { status: hold ? 'held' : 'scheduled' });
    return hold ? 'On hold. It will not post until you release it.' : 'Released. It posts in its slot.';
  });
}

/** Swap slots with the neighbouring scheduled video (earlier = -1, later = +1). */
export async function moveVideo(vaultId: unknown, dir: unknown): Promise<ActionResult> {
  return run(async () => {
    if (!isId(vaultId) || (dir !== -1 && dir !== 1)) throw new ValidationError('Invalid request');
    const { data } = await loadAll();
    const list = upcoming(data).filter((v) => v.status === 'scheduled' && v.slotAt);
    const i = list.findIndex((v) => v.id === vaultId);
    const j = i + (dir as number);
    if (i < 0) throw new ValidationError('Only scheduled videos can be moved');
    if (j < 0 || j >= list.length) throw new ValidationError(dir === -1 ? 'It is already first' : 'It is already last');
    const a = list[i], b = list[j];
    await writeDoc('vault', a.id, { slotAt: b.slotAt });
    await writeDoc('vault', b.id, { slotAt: a.slotAt });
    const yt = [a, b].filter((v) => v.platforms.youtube?.id);
    return `Swapped with "${b.title}".`;
  });
}

/* ---------------------------------------------------------------- audience */

export async function refreshStats(): Promise<ActionResult> {
  return run(async () => {
    const { runEngage } = await import('@/lib/engage');
    const r = await runEngage(Date.now(), { forceStats: true });
    if (r.skipped) throw new ValidationError(`Could not refresh: ${r.skipped}`);
    const st = r.did.find((d) => d.startsWith('stats:'));
    return st ? `Stats refreshed: ${st.replace('stats: ', '')}.` : `Could not refresh stats${r.errors[0] ? `: ${r.errors[0]}` : ''}.`;
  });
}

export async function replyToComment(commentId: unknown, platform: unknown, reply: unknown): Promise<ActionResult> {
  return run(async () => {
    if (!isId(commentId) || (platform !== 'instagram' && platform !== 'youtube')) throw new ValidationError('Unknown comment');
    const body = text(reply, 'Reply', platform === 'instagram' ? 2200 : 10000);
    // sent straight from the website through your Composio connection
    const { composioKey, execute } = await import('@/lib/composio');
    const key = await composioKey(); if (!key) throw new ValidationError('Connect Composio on the Posting page first');
    const { data } = await loadAll();
    const ap = (data.settings.find((d) => d.id === 'main')?.data as any)?.autopost ?? {};
    const acct = platform === 'instagram' ? ap.instagram : ap.youtube;
    if (!acct?.accountId) throw new ValidationError(`Pick your ${platform === 'instagram' ? 'Instagram' : 'YouTube'} account on the Posting page first`);
    const parent = String(commentId).replace(/^(instagram|youtube)_/, '');
    const r = platform === 'instagram'
      ? await execute(key, 'INSTAGRAM_POST_IG_COMMENT_REPLIES', acct.accountId, { ig_comment_id: parent, message: body }, acct.userId)
      : await execute(key, 'YOUTUBE_CREATE_COMMENT_REPLY', acct.accountId, { parentId: parent, textOriginal: body }, acct.userId);
    await writeDoc('comments', commentId, { status: 'auto_replied', reply: { text: body, at: Date.now(), id: r?.id ?? null, by: 'owner' } });
    return 'Reply posted.';
  });
}

/* ---------------------------------------------------------------- settings */

export async function setPaused(paused: unknown): Promise<ActionResult> {
  return run(async () => {
    if (typeof paused !== 'boolean') throw new ValidationError('Invalid value');
    await writeDoc('settings', 'main', { paused, pausedAt: paused ? Date.now() : null });
    return paused ? 'Paused. Nothing posts until you resume.' : 'Resumed. The next slot posts as normal.';
  });
}

export async function saveSlots(slots: unknown): Promise<ActionResult> {
  return run(async () => {
    if (!Array.isArray(slots) || !slots.length || slots.length > 6) throw new ValidationError('Use 1 to 6 posting times');
    const bad = slots.find((s) => !isValidSlot(s));
    if (bad !== undefined) throw new ValidationError(`"${String(bad).slice(0, 8)}" is not HH:MM`);
    const unique = Array.from(new Set(slots as string[])).sort();
    await writeDoc('settings', 'main', { slotsLocal: unique });
    return `Posting times saved: ${unique.join(', ')}.`;
  });
}

export async function setPlatform(platform: unknown, on: unknown): Promise<ActionResult> {
  return run(async () => {
    if ((platform !== 'instagram' && platform !== 'youtube' && platform !== 'tiktok') || typeof on !== 'boolean') throw new ValidationError('Invalid value');
    const { data } = await loadAll();
    const cur = ((data as unknown as Record<string, { id: string; data: { platforms?: Record<string, boolean> } }[]>).settings.find((d) => d.id === 'main')?.data.platforms) ?? {};
    await writeDoc('settings', 'main', { platforms: { ...cur, [platform]: on } });
    const label = platform === 'instagram' ? 'Instagram' : platform === 'youtube' ? 'YouTube' : 'TikTok';
    return `${label} ${on ? 'on' : 'off'}.`;
  });
}

/* ---------------------------------------------------------------- ideas + connections */

export async function addIdea(idea: unknown): Promise<ActionResult> {
  return run(async () => {
    const body = text(idea, 'Idea', 400);
    await writeDoc('ideas', newId('idea'), { text: body, status: 'new', createdAt: Date.now() }, false);
    return 'Saved. The next new story is built around the newest idea.';
  });
}

export async function removeIdea(id: unknown): Promise<ActionResult> {
  return run(async () => {
    if (!isId(id)) throw new ValidationError('Unknown idea');
    await removeDoc('ideas', id);
    return 'Idea removed.';
  });
}

export async function requestTikTokLink(): Promise<ActionResult> {
  return run(async () => {
    await writeDoc('requests', newId('req'), { type: 'connect_tiktok', status: 'pending', createdAt: Date.now() }, false);
    return `Requested. A fresh TikTok sign-in link appears here at ${time(nextCheckAt(Date.now()))}; it works for 10 minutes.`;
  });
}

/* ---------------------------------------------------------------- generate, rewrite, auto-reply */

const LOOKS = ['auto', 'pine', 'midnight', 'crimson', 'sodium', 'ice', 'toxic', 'vhs', 'noir', 'dawn', 'storm'];

export async function generateVideo(idea: unknown, look: unknown, characters?: unknown): Promise<ActionResult> {
  return run(async () => {
    const body = text(idea, 'Idea', 600);
    if (body.length < 10) throw new ValidationError('Write a bit more: at least a sentence about the story');
    if (typeof look !== 'string' || !LOOKS.includes(look)) throw new ValidationError('Pick a look');
    const cast = typeof characters === 'string' ? characters.trim().replace(/\s+/g, ' ').slice(0, 300) : '';
    const { callRpc } = await import('@/lib/db');
    const hasGemini = await callRpc<boolean>('night_secret_has', { p_key: 'gemini_api_key' }).catch(() => false);
    if (!hasGemini) throw new ValidationError('Save your Gemini key on the Daily videos page first. The box reads it. No assistant is involved.');
    const id = newId('gen');
    await writeDoc('ideas', id, { text: body, status: 'new', source: 'generate', look, characters: cast, createdAt: Date.now() }, false);
    await writeDoc('requests', id, { type: 'generate', idea: body, characters: cast, look, status: 'pending', stage: 'queued', createdAt: Date.now(), engine: 'box' }, false);
    return 'Queued on the ledger. The box service writes, voices and renders it, then the site posts it. Turn Continuous production on if the box is idle.';
  });
}

export async function saveGithubToken(token: unknown): Promise<ActionResult> {
  return run(async () => {
    const t = text(token, 'GitHub key', 300);
    if (!/^(github_pat_|ghp_)[A-Za-z0-9_]{20,}$/.test(t)) throw new ValidationError('That does not look like a GitHub key (it starts with github_pat_)');
    const { checkToken } = await import('@/lib/github');
    if (!(await checkToken(t))) throw new ValidationError('GitHub refused it. Make sure it has access to stickman-vids with "Actions: Read and write".');
    const { callRpc } = await import('@/lib/db');
    await callRpc('night_secret_set', { p_key: 'github_token', p_value: t });
    return 'GitHub key saved. Generate now starts videos straight away.';
  });
}

export async function forgetGithubToken(): Promise<ActionResult> {
  return run(async () => {
    const { callRpc } = await import('@/lib/db');
    await callRpc('night_secret_set', { p_key: 'github_token', p_value: '' });
    return 'GitHub key removed.';
  });
}

export async function requestRewrite(vaultId: unknown, note: unknown): Promise<ActionResult> {
  return run(async () => {
    if (!isId(vaultId)) throw new ValidationError('Unknown video');
    const body = text(note, 'What to change', 500);
    const { data } = await loadAll();
    const v = data.vault.find((d) => d.id === vaultId)?.data as any;
    if (!v) throw new ValidationError('Unknown video');
    // hold the old version and make a new one from the same story with your change, through the Generate engine
    await writeDoc('vault', vaultId, { hold: true });
    const r = await generateVideo(`${v.arcTag ?? ''}: ${v.title ?? ''}. Rewrite it with this change: ${body}`.slice(0, 600), v.style && LOOKS.includes(v.style) ? v.style : 'auto', '');
    if (!r.ok) { await writeDoc('vault', vaultId, { hold: false }); throw new ValidationError(r.error); }
    return 'The old version is held and a rewritten one is being made now (about 25 minutes; it posts itself when ready).';
  });
}

export async function setAutoReply(on: unknown): Promise<ActionResult> {
  return run(async () => {
    if (typeof on !== 'boolean') throw new ValidationError('Invalid value');
    await writeDoc('settings', 'main', { autoReply: on });
    return on ? 'Auto-replies on. Every new comment gets an answer at each hourly check.' : 'Auto-replies off. Comments wait for you here.';
  });
}

export async function logout(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  redirect('/login');
}

/* ---------------------------------------------------------------- website posting (direct Composio, no Claude) */

// the sign-in returns to this same site (worked out from the request, so the address is not written in the code)
async function connectReturn(): Promise<string> {
  const { headers } = await import('next/headers');
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? '';
  if (!/^[a-z0-9.-]+(:\d+)?$/i.test(host)) throw new ValidationError('Could not work out this site address');
  return `${host.startsWith('localhost') ? 'http' : 'https'}://${host}/connections`;
}

export async function saveComposioKey(key: unknown): Promise<ActionResult> {
  return run(async () => {
    const k = text(key, 'API key', 200);
    if (!/^[A-Za-z0-9_\-.]{12,200}$/.test(k)) throw new ValidationError('That does not look like a Composio API key');
    const { listAccounts } = await import('@/lib/composio');
    try { await listAccounts(k, ['instagram']); } catch (e) {
      const hint = /^ak_/.test(k) ? 'Check it was copied in full, or create a fresh one.'
        : 'This is not a project API key. On platform.composio.dev open your project, then Settings, then API Keys, and create a key that starts with ak_.';
      throw new ValidationError(`Composio rejected the key. ${hint}`);
    }
    const { callRpc } = await import('@/lib/db');
    await callRpc('night_secret_set', { p_key: 'composio_api_key', p_value: k });
    return 'Key saved. Pick your accounts below.';
  });
}

export async function forgetComposioKey(): Promise<ActionResult> {
  return run(async () => {
    const { callRpc } = await import('@/lib/db');
    await callRpc('night_secret_set', { p_key: 'composio_api_key', p_value: '' });
    await writeDoc('settings', 'main', { autopost: { enabled: false } });
    return 'Key removed and website posting turned off.';
  });
}

export async function chooseAccount(platform: unknown, accountId: unknown, label: unknown, igUserId: unknown): Promise<ActionResult> {
  return run(async () => {
    if (platform !== 'instagram' && platform !== 'youtube' && platform !== 'tiktok') throw new ValidationError('Unknown platform');
    if (!isId(accountId)) throw new ValidationError('Unknown account');
    const { composioKey, proxy, execute, listAccounts } = await import('@/lib/composio');
    const key = await composioKey(); if (!key) throw new ValidationError('Save your Composio key first');
    // the account's Composio user id has to go with every tool call
    const acct = (await listAccounts(key, [platform])).find((a) => a.id === accountId);
    if (!acct) throw new ValidationError('That account is not on this Composio key');
    const userId = acct.userId || 'hushfloor';
    const name = typeof label === 'string' ? label.slice(0, 60) : '';
    const { data } = await loadAll();
    const ap = (data.settings.find((d) => d.id === 'main')?.data as any)?.autopost ?? {};
    if (platform === 'instagram') {
      let ig = typeof igUserId === 'string' && /^\d{5,30}$/.test(igUserId.trim()) ? igUserId.trim() : '';
      if (!ig) {
        for (const url of ['https://graph.instagram.com/v21.0/me?fields=user_id,username', 'https://graph.facebook.com/v21.0/me/accounts?fields=instagram_business_account']) {
          try { const r = await proxy(key, accountId, 'GET', url); ig = String(r?.user_id ?? r?.data?.[0]?.instagram_business_account?.id ?? ''); if (ig) break; } catch { /* try the next */ }
        }
      }
      // Instagram accepts 'me' for the signed-in account when the numeric id cannot be read
      if (!ig) ig = 'me';
      await writeDoc('settings', 'main', { autopost: { ...ap, instagram: { accountId, userId, igUserId: ig, label: name } } });
      return `Instagram account set (id ${ig}).`;
    }
    if (platform === 'tiktok') {
      // TikTok decides which privacy levels this connection may use; post publicly when it is allowed
      let options: string[] = [], nick = '';
      try { const r = await execute(key, 'TIKTOK_QUERY_CREATOR_INFO', accountId, {}, userId); options = (r?.privacy_level_options ?? r?.data?.privacy_level_options ?? []) as string[]; nick = String(r?.creator_nickname ?? r?.data?.creator_nickname ?? ''); } catch { /* keep the safe default */ }
      const privacy = options.includes('PUBLIC_TO_EVERYONE') ? 'PUBLIC_TO_EVERYONE' : 'SELF_ONLY';
      await writeDoc('settings', 'main', { autopost: { ...ap, tiktok: { accountId, userId, privacy, label: nick || name } } });
      return privacy === 'PUBLIC_TO_EVERYONE' ? 'TikTok account set. Videos post publicly.' : 'TikTok account set. TikTok only lets this connection post privately (only you can see them) until its app is approved.';
    }
    await writeDoc('settings', 'main', { autopost: { ...ap, youtube: { accountId, userId, label: name } } });
    return 'YouTube account set.';
  });
}

export async function connectPlatform(platform: unknown): Promise<ActionResult> {
  return run(async () => {
    if (platform !== 'instagram' && platform !== 'youtube' && platform !== 'tiktok') throw new ValidationError('Unknown platform');
    const { composioKey, connectLink } = await import('@/lib/composio');
    const key = await composioKey(); if (!key) throw new ValidationError('Save your Composio key first');
    try { return await connectLink(key, platform, await connectReturn()); } catch (e) { throw new ValidationError(`Composio could not make a sign-in link: ${(e as Error).message}`); }
  });
}

export async function setWebsitePosting(on: unknown): Promise<ActionResult> {
  return run(async () => {
    const { data } = await loadAll();
    const ap = (data.settings.find((d) => d.id === 'main')?.data as any)?.autopost ?? {};
    if (on === true && !(ap.instagram?.accountId || ap.youtube?.accountId || ap.tiktok?.accountId)) throw new ValidationError('Pick at least one account first');
    await writeDoc('settings', 'main', { autopost: { ...ap, enabled: on === true } });
    return on === true
      ? 'Website autopost is enabled. It runs only when the Supabase five-minute cron job is configured and reaching this site.'
      : 'Website posting is off.';
  });
}

export async function startAutopilot(): Promise<ActionResult> {
  return run(async () => {
    const { data } = await loadAll();
    const main = (data.settings.find((d) => d.id === 'main')?.data as any) ?? {};
    if (main.paused) throw new ValidationError('Posting is paused. Resume it in Settings before starting autopilot.');

    const { composioKey, listAccounts } = await import('@/lib/composio');
    const key = await composioKey();
    if (!key) throw new ValidationError('Save a Composio API key and connect a posting account first.');
    const hasGemini = await (await import('@/lib/db')).callRpc<boolean>('night_secret_has', { p_key: 'gemini_api_key' });
    if (!hasGemini) throw new ValidationError('Save a Gemini API key on Daily videos before starting content production.');

    const ap = main.autopost ?? {};
    const platforms = main.platforms ?? {};
    const destinations = [
      { toolkit: 'instagram', account: ap.instagram, enabled: platforms.instagram !== false && !!ap.instagram?.igUserId },
      { toolkit: 'youtube', account: ap.youtube, enabled: platforms.youtube !== false },
      { toolkit: 'tiktok', account: ap.tiktok, enabled: platforms.tiktok !== false },
    ].filter((x) => x.enabled && x.account?.accountId);
    if (!destinations.length) throw new ValidationError('Connect and choose at least one posting account on this page first.');

    const connected = await listAccounts(key, destinations.map((x) => x.toolkit));
    const hasActiveDestination = destinations.some(({ toolkit, account }) =>
      connected.some((candidate) => candidate.toolkit === toolkit && candidate.id === account.accountId && /active/i.test(candidate.status)),
    );
    if (!hasActiveDestination) throw new ValidationError('Your selected posting account is not active. Reconnect it on this page and try again.');

    const factory = main.factory ?? {};
    const continuous = { enabled: true, bufferDays: 5, updatedAt: Date.now() };
    await writeDoc('settings', 'main', {
      factory: { ...factory, enabled: true, continuous },
      continuous,
      autopost: { ...ap, enabled: true },
    });
    return 'Autopilot switches are enabled for a five-day queue and scheduled posting. The factory box service and Supabase posting cron must also be running; check System for their live heartbeats.';
  });
}

export async function runPostingNow(): Promise<ActionResult> {
  return run(async () => {
    const { runAutopost } = await import('@/lib/autopost');
    const r = await runAutopost();
    if (r.skipped) return `Nothing to do: ${r.skipped}.`;
    return [...r.did, ...r.errors.map((e) => `Problem: ${e}`)].join(' · ') || 'Checked. Nothing is due right now.';
  });
}

/* ------------------------------------------------------------------ daily video factory (GitHub Actions + Gemini) */

export async function saveGeminiKey(key: unknown): Promise<ActionResult> {
  return run(async () => {
    const k = text(key, 'API key', 200);
    if (!/^[A-Za-z0-9_\-.]{20,200}$/.test(k)) throw new ValidationError('That does not look like a Gemini API key');
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=5', { headers: { 'x-goog-api-key': k }, cache: 'no-store', signal: AbortSignal.timeout(15_000) }).catch(() => null);
    if (!res || !res.ok) throw new ValidationError('Google rejected the key. Create one at aistudio.google.com (Get API key) and paste it in full.');
    const { callRpc } = await import('@/lib/db');
    await callRpc('night_secret_set', { p_key: 'gemini_api_key', p_value: k });
    return 'Gemini key saved. New videos are made every night.';
  });
}

export async function forgetGeminiKey(): Promise<ActionResult> {
  return run(async () => {
    const { callRpc } = await import('@/lib/db');
    await callRpc('night_secret_set', { p_key: 'gemini_api_key', p_value: '' });
    return 'Gemini key removed. Continuous production cannot write new stories until you save a key.';
  });
}

export async function setFactory(on: unknown, perDay: unknown): Promise<ActionResult> {
  return run(async () => {
    const { data } = await loadAll();
    const f = (data.settings.find((d) => d.id === 'main')?.data as any)?.factory ?? {};
    const n = perDay === undefined || perDay === null ? (f.perDay ?? 6) : Number(perDay);
    if (![2, 4, 6].includes(n)) throw new ValidationError('Pick 2, 4 or 6 videos a day (an even number: every story has two parts)');
    await writeDoc('settings', 'main', { factory: { ...f, enabled: on === true, perDay: n } });
    return on === true ? `Daily videos on: up to ${n} new videos every night.` : 'Daily videos off.';
  });
}

export async function setContinuous(on: unknown, bufferDays: unknown): Promise<ActionResult> {
  return run(async () => {
    const n = Number(bufferDays);
    if (![1, 2, 3, 5].includes(n)) throw new ValidationError('Buffer is 1, 2, 3 or 5 days of slots');
    const { data } = await loadAll();
    const f = (data.settings.find((d) => d.id === 'main')?.data as any)?.factory ?? {};
    const continuous = { enabled: on === true, bufferDays: n, updatedAt: Date.now() };
    await writeDoc('settings', 'main', { factory: { ...f, continuous }, continuous });
    return on === true
      ? `Continuous production on. The box keeps ${n} day${n === 1 ? '' : 's'} of videos queued.`
      : 'Continuous production off. The box stops after the episode it is on.';
  });
}

export async function setWeekly(on: unknown, count: unknown): Promise<ActionResult> {
  return run(async () => {
    const n = Number(count);
    if (![20, 40, 60, 80].includes(n)) throw new ValidationError('Pick 20, 40, 60 or 80 videos a week');
    const { data } = await loadAll();
    const f = (data.settings.find((d) => d.id === 'main')?.data as any)?.factory ?? {};
    await writeDoc('settings', 'main', { factory: { ...f, weekly: { enabled: on === true, count: n } } });
    return on === true ? `Weekly batch on: up to ${n} videos every Sunday morning, stored on GitHub.` : 'Weekly batch off.';
  });
}

export async function saveFactoryDirection(t: unknown): Promise<ActionResult> {
  return run(async () => {
    const v = typeof t === 'string' ? t.trim().slice(0, 600) : '';
    const { data } = await loadAll();
    const f = (data.settings.find((d) => d.id === 'main')?.data as any)?.factory ?? {};
    await writeDoc('settings', 'main', { factory: { ...f, direction: v } });
    return v ? 'Saved. Tonight\'s stories follow it.' : 'Cleared. The writer chooses.';
  });
}

export async function setBannedTheme(theme: unknown, add: unknown): Promise<ActionResult> {
  return run(async () => {
    const t = typeof theme === 'string' ? theme.trim().replace(/\s+/g, ' ').slice(0, 60) : '';
    if (!t) throw new ValidationError('Type a theme, for example "clowns" or "hospitals"');
    const { data } = await loadAll();
    const f = (data.settings.find((d) => d.id === 'main')?.data as any)?.factory ?? {};
    const list: string[] = Array.isArray(f.banned) ? f.banned : [];
    const next = add === true ? [...new Set([...list, t])].slice(0, 40) : list.filter((x) => x.toLowerCase() !== t.toLowerCase());
    await writeDoc('settings', 'main', { factory: { ...f, banned: next } });
    return add === true ? `The writer will never use "${t}".` : `"${t}" is allowed again.`;
  });
}

/* ------------------------------------------------------------------ content: stickman or Animated auto vids */

export async function setContentMode(mode: unknown): Promise<ActionResult> {
  return run(async () => {
    if (mode !== 'stickman' && mode !== 'autovid') throw new ValidationError('Pick Stickman or Animated auto vids');
    const { data } = await loadAll();
    const f = (data.settings.find((d) => d.id === 'main')?.data as any)?.factory ?? {};
    await writeDoc('settings', 'main', { factory: { ...f, contentMode: mode } });
    return mode === 'autovid'
      ? 'Content set to Animated auto vids. From tonight the robot makes autovids instead of stickman stories. Stickman videos already queued still post unless you cancel them.'
      : 'Content set to Stickman. The robot makes stickman horror stories as before.';
  });
}

export async function makeTestAutovid(): Promise<ActionResult> {
  return run(async () => {
    const { githubToken, startGenerate } = await import('@/lib/github');
    const token = await githubToken();
    if (!token) throw new ValidationError('Add your GitHub key on the Generate page first.');
    const { callRpc } = await import('@/lib/db');
    const hasGemini = await callRpc<boolean>('night_secret_has', { p_key: 'gemini_api_key' }).catch(() => false);
    if (!hasGemini) throw new ValidationError('Save your Gemini key on this page first.');
    await startGenerate(token, { autovid_test: 'yes' }).catch((e) => { throw new ValidationError((e as Error).message); });
    return 'Started. One test autovid is made on GitHub (roughly 30 to 60 minutes, about $15 to $30 of Veo). It appears on the Watch page marked For review and never posts.';
  });
}
