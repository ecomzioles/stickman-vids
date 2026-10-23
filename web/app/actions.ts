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
    if (!upcoming(data).some((v) => v.id === vaultId)) throw new ValidationError('That video is not waiting to post');
    if (requestFor(data, vaultId)) return 'Already queued to post.';
    const id = newId('req');
    await writeDoc('requests', id, { type: 'post_now', vaultId, status: 'pending', createdAt: Date.now() }, false);
    await writeDoc('vault', vaultId, { postNowRequest: id });
    return `Queued. ${pickup()}`;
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
    if (yt.length) await writeDoc('requests', newId('req'), { type: 'reschedule_youtube', vaultIds: yt.map((v) => v.id), status: 'pending', createdAt: Date.now() }, false);
    return `Swapped with "${b.title}".`;
  });
}

/* ---------------------------------------------------------------- audience */

export async function refreshStats(): Promise<ActionResult> {
  return run(async () => {
    await writeDoc('requests', newId('req'), { type: 'sync_metrics', status: 'pending', createdAt: Date.now() }, false);
    return `Stats refresh queued. ${pickup().replace('It goes out', 'Numbers update')}`;
  });
}

export async function replyToComment(commentId: unknown, platform: unknown, reply: unknown): Promise<ActionResult> {
  return run(async () => {
    if (!isId(commentId) || (platform !== 'instagram' && platform !== 'youtube')) throw new ValidationError('Unknown comment');
    const body = text(reply, 'Reply', platform === 'instagram' ? 2200 : 10000);
    await writeDoc('requests', newId('req'), { type: 'reply', commentId, platform, text: body, status: 'pending', createdAt: Date.now() }, false);
    return `Reply queued. ${pickup().replace('It goes out', 'It is sent')}`;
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
    await writeDoc('requests', newId('req'), { type: 'update_slots', slots: unique, status: 'pending', createdAt: Date.now() }, false);
    return `Posting times saved: ${unique.join(', ')}.`;
  });
}

export async function setPlatform(platform: unknown, on: unknown): Promise<ActionResult> {
  return run(async () => {
    if ((platform !== 'instagram' && platform !== 'youtube') || typeof on !== 'boolean') throw new ValidationError('Invalid value');
    const { data } = await loadAll();
    const cur = ((data as unknown as Record<string, { id: string; data: { platforms?: Record<string, boolean> } }[]>).settings.find((d) => d.id === 'main')?.data.platforms) ?? {};
    await writeDoc('settings', 'main', { platforms: { ...cur, [platform]: on } });
    return `${platform === 'instagram' ? 'Instagram' : 'YouTube'} ${on ? 'on' : 'off'}.`;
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

export async function generateVideo(idea: unknown, look: unknown, schedule: unknown): Promise<ActionResult> {
  return run(async () => {
    const body = text(idea, 'Idea', 600);
    if (typeof look !== 'string' || !LOOKS.includes(look)) throw new ValidationError('Pick a look');
    const { data } = await loadAll();
    const open = (data as unknown as Record<string, { data: { type?: string; status?: string } }[]>).requests
      .filter((r) => r.data.type === 'generate' && (r.data.status === 'pending' || r.data.status === 'running')).length;
    if (open >= 3) throw new ValidationError('Three videos are already being made. Wait for one to finish.');
    await writeDoc('requests', newId('gen'), { type: 'generate', idea: body, look, schedule: schedule === true, status: 'pending', stage: 'queued', createdAt: Date.now() }, false);
    return `Got it. Writing starts at the next check, ${time(nextCheckAt(Date.now()))}; the video is ready about 20 minutes later.`;
  });
}

export async function requestRewrite(vaultId: unknown, note: unknown): Promise<ActionResult> {
  return run(async () => {
    if (!isId(vaultId)) throw new ValidationError('Unknown video');
    const body = text(note, 'What to change', 500);
    await writeDoc('requests', newId('req'), { type: 'rewrite', vaultId, note: body, status: 'pending', createdAt: Date.now() }, false);
    return `Rewrite queued. ${pickup().replace('It goes out', 'Work starts')}`;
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
