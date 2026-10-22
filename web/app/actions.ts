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
