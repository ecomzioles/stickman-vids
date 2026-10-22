'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { SESSION_COOKIE, verifySessionToken } from '@/lib/auth';
import { DbError, readDoc, removeDoc, writeDoc } from '@/lib/db';
import { STYLE_IDS, isStyle } from '@/lib/styles';
import { isValidSlot } from '@/lib/time';
import { PLATFORMS, type Platform, type Settings } from '@/lib/types';

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

const MAX_TEXT = 2000;

async function requireSession(): Promise<void> {
  const jar = await cookies();
  if (!(await verifySessionToken(jar.get(SESSION_COOKIE)?.value))) throw new AuthError();
}

class AuthError extends Error {}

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
    console.error('[night] action failed');
    return { ok: false, error: 'Something went wrong. Try again in a moment.' };
  }
}

class ValidationError extends Error {}

function cleanText(v: unknown, field: string, { required = false, max = MAX_TEXT } = {}): string {
  if (v !== undefined && v !== null && typeof v !== 'string') throw new ValidationError(`${field} must be text`);
  const s = (v ?? '').replace(/\r\n/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  if (required && !s) throw new ValidationError(`${field} cannot be empty`);
  if (s.length > max) throw new ValidationError(`${field} is too long (${s.length} of ${max} characters)`);
  return s;
}

function newId(prefix: string): string {
  const d = new Date();
  const stamp = d.toISOString().replace(/\D/g, '').slice(0, 14);
  const rand = Array.from(crypto.getRandomValues(new Uint8Array(3)), (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}-${stamp}-${rand}`;
}

function isId(v: unknown): v is string {
  return typeof v === 'string' && /^[A-Za-z0-9_.:-]{1,120}$/.test(v);
}

/* ------------------------------------------------------------------ studio controls */

export async function setPaused(paused: boolean): Promise<ActionResult> {
  return run(async () => {
    if (typeof paused !== 'boolean') throw new ValidationError('Invalid value');
    await writeDoc('settings', 'main', { paused, pausedAt: paused ? Date.now() : null });
    return paused ? 'Paused. No new videos until you resume.' : 'Resumed. The next slot will post as normal.';
  });
}

export async function requestPostNow(note: unknown): Promise<ActionResult> {
  return run(async () => {
    const text = cleanText(note, 'Note', { max: 500 });
    await writeDoc('requests', newId('req'), { type: 'post_now', status: 'pending', createdAt: Date.now(), ...(text ? { note: text } : {}) }, false);
    return 'Requested. The studio will pick it up within the hour.';
  });
}

export async function requestSync(): Promise<ActionResult> {
  return run(async () => {
    await writeDoc('requests', newId('req'), { type: 'sync_metrics', status: 'pending', createdAt: Date.now() }, false);
    return 'Metrics sync requested.';
  });
}

export async function cancelRequest(id: unknown): Promise<ActionResult> {
  return run(async () => {
    if (!isId(id)) throw new ValidationError('Unknown request');
    await removeDoc('requests', id);
    return 'Request cancelled.';
  });
}

/* ------------------------------------------------------------------ schedule */

export async function saveSlots(slots: unknown): Promise<ActionResult> {
  return run(async () => {
    if (!Array.isArray(slots)) throw new ValidationError('Invalid posting times');
    if (slots.length > 8) throw new ValidationError('Use at most 8 posting times a day');
    const bad = slots.find((s) => !isValidSlot(s));
    if (bad !== undefined) throw new ValidationError(`"${String(bad).slice(0, 10)}" is not a time in HH:MM (24-hour) format`);
    const unique = Array.from(new Set(slots as string[])).sort();
    const toMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
    for (let i = 1; i < unique.length; i++) {
      if (toMin(unique[i]) - toMin(unique[i - 1]) < 60) {
        throw new ValidationError(`${unique[i - 1]} and ${unique[i]} are less than an hour apart; each video takes about 20 minutes to make`);
      }
    }
    await writeDoc('settings', 'main', { slotsLocal: unique, timezone: 'Europe/London' });
    return unique.length ? `Posting times saved: ${unique.join(', ')}` : 'All posting times removed. Only Post now will create videos.';
  });
}

export async function setPlatform(platform: unknown, enabled: unknown): Promise<ActionResult> {
  return run(async () => {
    if (!PLATFORMS.includes(platform as Platform) || typeof enabled !== 'boolean') throw new ValidationError('Invalid platform');
    const current = (await readDoc<Settings>('settings', 'main')) ?? {};
    const platforms = { instagram: true, youtube: true, tiktok: false, ...(current.platforms ?? {}), [platform as Platform]: enabled };
    await writeDoc('settings', 'main', { platforms });
    const name = platform === 'youtube' ? 'YouTube' : platform === 'tiktok' ? 'TikTok' : 'Instagram';
    return `${name} ${enabled ? 'on' : 'off'}`;
  });
}

/* ------------------------------------------------------------------ stories */

export async function addIdea(text: unknown): Promise<ActionResult> {
  return run(async () => {
    const t = cleanText(text, 'Idea', { required: true, max: 500 });
    await writeDoc('ideas', newId('idea'), { text: t, createdAt: Date.now(), status: 'new' }, false);
    return 'Idea added to the queue.';
  });
}

export async function removeIdea(id: unknown): Promise<ActionResult> {
  return run(async () => {
    if (!isId(id)) throw new ValidationError('Unknown idea');
    await removeDoc('ideas', id);
    return 'Idea removed.';
  });
}

export async function saveDirection(text: unknown): Promise<ActionResult> {
  return run(async () => {
    const t = cleanText(text, 'Direction');
    await writeDoc('settings', 'main', { direction: t, directionAt: Date.now() });
    return t ? 'Saved. The next video will follow this note.' : 'Direction cleared.';
  });
}

export async function saveNextStyle(style: unknown): Promise<ActionResult> {
  return run(async () => {
    if (style !== 'auto' && !isStyle(style)) throw new ValidationError(`Style must be auto or one of ${STYLE_IDS.join(', ')}`);
    await writeDoc('settings', 'main', { nextStyle: style });
    return style === 'auto' ? 'Style set to auto rotate.' : 'Next style saved.';
  });
}

/* ------------------------------------------------------------------ session */

export async function logout(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  redirect('/login');
}

/* ------------------------------------------------------------------ V2: vault */

const VAULT_ACTIONS = ['hold', 'unhold', 'regenerate', 'swap', 'revoice', 'publish_now'] as const;
type VaultAction = (typeof VAULT_ACTIONS)[number];
const VAULT_DONE: Record<VaultAction, string> = {
  hold: 'Hold requested. The story will not post until you unhold it.',
  unhold: 'Unhold requested. The story goes back into its slot.',
  regenerate: 'Regenerate requested. The studio rewrites it with your note.',
  swap: 'Swap requested. The two stories trade slots.',
  revoice: 'Re-voice requested. This uses one voice request.',
  publish_now: 'Publish now requested. It posts at the next hourly check.',
};

async function fileRequest(type: string, data: Record<string, unknown>): Promise<void> {
  await writeDoc('requests', newId('req'), { type, status: 'pending', createdAt: Date.now(), ...data }, false);
}

export async function vaultAction(storyId: unknown, action: unknown, extra?: { note?: unknown; withStoryId?: unknown; narration?: unknown }): Promise<ActionResult> {
  return run(async () => {
    if (!isId(storyId)) throw new ValidationError('Unknown story');
    if (!VAULT_ACTIONS.includes(action as VaultAction)) throw new ValidationError('Unknown action');
    const a = action as VaultAction;
    const data: Record<string, unknown> = { storyId };
    if (a === 'regenerate') {
      const note = cleanText(extra?.note, 'Note');
      if (note) data.note = note;
    }
    if (a === 'swap') {
      if (!isId(extra?.withStoryId) || extra?.withStoryId === storyId) throw new ValidationError('Pick another upcoming story to swap with');
      data.withStoryId = extra!.withStoryId;
    }
    if (a === 'revoice') data.narration = cleanText(extra?.narration, 'Narration', { required: true });
    await fileRequest(a, data);
    return VAULT_DONE[a];
  });
}

export async function setNumberSetting(key: unknown, value: unknown): Promise<ActionResult> {
  return run(async () => {
    const limits: Record<string, [number, number, string]> = { aheadDays: [1, 30, 'Days ahead'], threadWarnAfter: [1, 30, 'Thread warning'] };
    const k = String(key);
    if (!(k in limits)) throw new ValidationError('Unknown setting');
    const [min, max, label] = limits[k];
    const n = Number(value);
    if (!Number.isInteger(n) || n < min || n > max) throw new ValidationError(`${label} must be a whole number from ${min} to ${max}`);
    await writeDoc('settings', 'main', { [k]: n });
    return `${label} set to ${n}.`;
  });
}

/* ------------------------------------------------------------------ V2: comments */

export async function sendCommentReply(commentId: unknown, platform: unknown, text: unknown): Promise<ActionResult> {
  return run(async () => {
    if (!isId(commentId)) throw new ValidationError('Unknown comment');
    if (platform !== 'youtube' && platform !== 'instagram') throw new ValidationError('Replies work on YouTube and Instagram only');
    const t = cleanText(text, 'Reply', { required: true, max: 1000 });
    await fileRequest('comment_reply', { commentId, platform, text: t });
    return 'Reply queued. It posts within the next pacing window.';
  });
}

export async function overridePoll(episodeId: unknown, winner: unknown): Promise<ActionResult> {
  return run(async () => {
    if (!isId(episodeId)) throw new ValidationError('Unknown episode');
    const w = cleanText(winner, 'Winner', { required: true, max: 80 });
    await fileRequest('poll_override', { episodeId, winner: w });
    return `Poll override requested: ${w}.`;
  });
}

export async function undoAction(actionId: unknown): Promise<ActionResult> {
  return run(async () => {
    if (!isId(actionId)) throw new ValidationError('Unknown action');
    await fileRequest('undo', { actionId });
    return 'Undo requested.';
  });
}

const LABELS = ['poll_vote', 'question', 'praise', 'theory', 'criticism', 'spam', 'abuse', 'self_promo', 'other'];

export async function setAutoReply(platform: unknown, label: unknown, on: unknown): Promise<ActionResult> {
  return run(async () => {
    if (platform !== 'youtube' && platform !== 'instagram') throw new ValidationError('Auto-replies work on YouTube and Instagram only');
    if (typeof on !== 'boolean') throw new ValidationError('Invalid value');
    if (label !== null && !LABELS.includes(String(label))) throw new ValidationError('Unknown label');
    const current = (await readDoc<Settings>('settings', 'main')) ?? {};
    const all = { ...(current.autoReplies ?? {}) };
    const mine = { on: true, labels: {} as Record<string, boolean>, ...(all[platform] ?? {}) };
    if (label === null) mine.on = on;
    else mine.labels = { ...(mine.labels ?? {}), [String(label)]: on };
    all[platform] = mine;
    await writeDoc('settings', 'main', { autoReplies: all });
    return label === null ? `Auto-replies on ${platform === 'youtube' ? 'YouTube' : 'Instagram'} ${on ? 'on' : 'off'}.` : 'Saved.';
  });
}

export async function setReplyLimits(perHour: unknown, perDay: unknown): Promise<ActionResult> {
  return run(async () => {
    const h = Number(perHour);
    const d = Number(perDay);
    if (!Number.isInteger(h) || h < 0 || h > 60) throw new ValidationError('Per hour must be 0 to 60');
    if (!Number.isInteger(d) || d < 0 || d > 500) throw new ValidationError('Per day must be 0 to 500');
    if (d < h) throw new ValidationError('The daily limit cannot be lower than the hourly limit');
    await writeDoc('settings', 'main', { replyLimits: { perHour: h, perDay: d } });
    return `Limits saved: ${h} an hour, ${d} a day per platform.`;
  });
}

/* ------------------------------------------------------------------ V2: health, sound, accounts */

const STAGES = ['bible', 'outline', 'draft', 'critic', 'reader', 'voice', 'sfx', 'render', 'qa', 'publish'];

export async function rerunStage(storyId: unknown, stage: unknown): Promise<ActionResult> {
  return run(async () => {
    if (!isId(storyId)) throw new ValidationError('Unknown story');
    const st = String(stage ?? '').toLowerCase();
    if (!STAGES.includes(st)) throw new ValidationError('Unknown stage');
    await fileRequest('rerun', { storyId, stage: st });
    return `Re-run from ${st} requested.`;
  });
}

export async function setSoundChoice(cue: unknown, variantId: unknown): Promise<ActionResult> {
  return run(async () => {
    if (!isId(cue) || !isId(variantId)) throw new ValidationError('Unknown sound');
    const current = (await readDoc<Settings>('settings', 'main')) ?? {};
    await writeDoc('settings', 'main', { soundChoices: { ...(current.soundChoices ?? {}), [cue as string]: variantId } });
    return 'Sound choice saved. Used from the next render.';
  });
}

export async function setAccount(platform: unknown, handle: unknown, verified: unknown): Promise<ActionResult> {
  return run(async () => {
    if (!PLATFORMS.includes(platform as Platform)) throw new ValidationError('Unknown platform');
    const h = cleanText(handle, 'Handle', { max: 60 });
    if (h && !/^@?[A-Za-z0-9._]{2,40}$/.test(h)) throw new ValidationError('A handle uses letters, numbers, dots and underscores only');
    if (typeof verified !== 'boolean') throw new ValidationError('Invalid value');
    const current = (await readDoc<Settings>('settings', 'main')) ?? {};
    const accounts = { ...(current.accounts ?? {}) };
    const p = platform as Platform;
    accounts[p] = { ...(accounts[p] ?? {}), handle: h ? (h.startsWith('@') ? h : `@${h}`) : undefined, verified };
    await writeDoc('settings', 'main', { accounts });
    return verified ? 'Saved and marked as checked.' : 'Saved. Marked as not yet checked.';
  });
}
