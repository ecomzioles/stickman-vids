// Seed comment per video (§10.1): 12 rotating templates (never the same twice in a row), restates the poll choice and the next
// episode time, never a link, scheduled 20-90 s after publish. YouTube also gets a manual "Pin this comment" task.
import { hasLink, emojiCount, rngFor, between } from './text.ts';
import { studioCommentsLink } from './adapters/youtube.ts';
import type { ManualTask, Platform } from './types.ts';

export const SEED_TEMPLATES = [
  '{A} or {B}? Your vote decides how Night {N} begins. It drops {NEXT}.',
  'The building is waiting for an answer: {A} or {B}? Night {N} starts with your choice, {NEXT}.',
  'Vote below: {A} or {B}. The most votes decide what happens on Night {N}, {NEXT}.',
  'One choice, two costs. {A} or {B}? Night {N} picks up from your answer {NEXT}.',
  'Your call: {A} or {B}? We find out together on Night {N}, {NEXT}.',
  'Tell us: {A} or {B}? Whatever wins is what happens next. Night {N} is {NEXT}.',
  'Before the next knock: {A} or {B}? Your comments write the first scene of Night {N}, {NEXT}.',
  '{A} or {B}, and why? The winning choice opens Night {N} {NEXT}.',
  'The note only gave two options. {A} or {B}? Night {N} follows the vote, {NEXT}.',
  'Choose carefully: {A} or {B}. Night {N} arrives {NEXT} and it remembers what you picked.',
  'Poll is open: {A} or {B}? Votes close when Night {N} starts, {NEXT}.',
  'If it were you, {A} or {B}? Night {N} answers {NEXT}.',
] as const;

export interface SeedCtx { episodeId: string; platform: Platform; a: string; b: string; nextNight: number | null; nextLabel: string; seeds?: string[]; prevTemplate: number | null }
export interface SeedPlan { template: number; text: string; problems: string[] }

const cap = (s: string) => s.trim().toUpperCase();
export function validateSeed(text: string, ctx: Pick<SeedCtx, 'a' | 'b' | 'nextLabel'>): string[] {
  const p: string[] = [];
  if (hasLink(text)) p.push('contains a link');
  if (!text.toUpperCase().includes(cap(ctx.a)) || !text.toUpperCase().includes(cap(ctx.b))) p.push('does not restate both poll options');
  if (!text.includes(ctx.nextLabel)) p.push('does not state the next episode time');
  if (text.length > 300) p.push('longer than 300 characters (Instagram limit)');
  if (emojiCount(text) > 1) p.push('more than one emoji');
  if (text === text.toUpperCase() && /[A-Z]/.test(text)) p.push('all capitals (Instagram rejects these)');
  return p;
}

/** Picks a template different from the previous one (seeded by episode + platform) and fills it. */
export function planSeed(ctx: SeedCtx): SeedPlan {
  const r = rngFor('seed', ctx.episodeId, ctx.platform);
  const choices = SEED_TEMPLATES.map((_, i) => i).filter(i => i !== ctx.prevTemplate);
  const template = choices[Math.floor(r() * choices.length)];
  const fill = (t: string) => t.replace(/\{A\}/g, cap(ctx.a)).replace(/\{B\}/g, cap(ctx.b)).replace(/\{N\}/g, ctx.nextNight ? String(ctx.nextNight) : 'next').replace(/\{NEXT\}/g, ctx.nextLabel)
    .replace('Night next', 'the next night');
  let text = fill(SEED_TEMPLATES[template]);
  const seed = (ctx.seeds ?? []).map(s => s.trim()).find(s => s && s.length <= 120 && !hasLink(s) && emojiCount(s) <= 1);
  if (seed && (`${seed} ${text}`).length <= 300) text = `${seed} ${text}`;
  return { template, text, problems: validateSeed(text, ctx) };
}

/** Random 20-90 s after publish, stable for the same episode/platform. */
export const seedTime = (publishedAt: number, episodeId: string, platform: Platform) => Math.round(publishedAt + between(rngFor('seedAt', episodeId, platform), 20, 90) * 1000);

export const pinTask = (videoId: string, episodeId: string | null, text: string): ManualTask =>
  ({ kind: 'pin', platform: 'youtube', episodeId, text: `Pin this comment: "${text.slice(0, 80)}${text.length > 80 ? '…' : ''}"`, link: studioCommentsLink(videoId) });

// ---- next-episode time (from settings slots in the owner's timezone; posts/<id>.nextEpisodeAt wins when present)
function tzParts(ms: number, tz: string) {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const o: Record<string, number> = {}; for (const p of f.formatToParts(ms)) if (p.type !== 'literal') o[p.type] = Number(p.value);
  return o as { year: number; month: number; day: number; hour: number; minute: number };
}
function zonedToUtc(y: number, mo: number, d: number, h: number, mi: number, tz: string): number {
  let guess = Date.UTC(y, mo - 1, d, h, mi);
  for (let i = 0; i < 2; i++) { const p = tzParts(guess, tz); const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute); guess -= asUtc - Date.UTC(y, mo - 1, d, h, mi); }
  return guess;
}
const tzName = (tz: string) => (tz === 'Europe/London' ? 'UK time' : tz);
export function nextEpisode(after: number, slotsLocal: string[], tz: string, explicit?: number | null): { at: number; label: string } {
  let at = explicit ?? Infinity;
  if (!explicit) {
    const base = tzParts(after, tz);
    for (let dd = 0; dd < 3 && at === Infinity; dd++) for (const s of [...slotsLocal].sort()) {
      const [h, m] = s.split(':').map(Number); const day = new Date(Date.UTC(base.year, base.month - 1, base.day + dd));
      const t = zonedToUtc(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), h, m, tz);
      if (t > after + 30 * 60_000) { at = t; break; }
    }
  }
  const a = tzParts(at, tz), b = tzParts(after, tz);
  const dayDiff = Math.round((Date.UTC(a.year, a.month - 1, a.day) - Date.UTC(b.year, b.month - 1, b.day)) / 86_400_000);
  const hm = `${String(a.hour).padStart(2, '0')}:${String(a.minute).padStart(2, '0')}`;
  const when = dayDiff === 0 ? (a.hour >= 17 ? 'tonight' : 'today') : dayDiff === 1 ? 'tomorrow' : new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'long' }).format(at);
  return { at, label: `${when} at ${hm} ${tzName(tz)}` };
}
