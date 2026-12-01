// View model: turns the raw night.docs collections into what each page shows.
import type { Collections } from './types';
import { isOwnHandle, ownHandles } from './self';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Raw = Record<string, { id: string; data: any }[]>;
const raw = (c: Collections) => c as unknown as Raw;
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const sum = (xs: (number | null)[]) => xs.reduce<number>((a, b) => a + (b ?? 0), 0);

export type PlatformKey = 'instagram' | 'youtube' | 'tiktok';
export const PLATFORM_LABEL: Record<PlatformKey, string> = { instagram: 'Instagram', youtube: 'YouTube', tiktok: 'TikTok' };

export interface PlatformLink { id?: string; url?: string; status?: string; views: number | null; likes: number | null; comments: number | null; publishAt?: string; postedAt?: number }
export interface Video {
  id: string;
  title: string;
  hook?: string;
  synopsis?: string;
  arc?: string;
  night?: number;
  part?: number;
  style?: string;
  runtimeSec?: number;
  previewUrl?: string;
  finalUrl?: string;
  posterUrl?: string;
  slotAt?: number;
  postedAt?: number;
  status: string;
  /** "autovid" for Animated auto vids; stickman horror episodes leave it unset or "horror" */
  format?: string;
  rules: { n: number; text: string }[];
  teaser?: string;
  platforms: Partial<Record<PlatformKey, PlatformLink>>;
}

export interface Request { id: string; type: string; status: string; vaultId?: string; createdAt?: number; doneAt?: number; note?: string; error?: string; result?: any; commentId?: string; platform?: string; text?: string }

function link(p: any): PlatformLink {
  return { id: p?.id, url: p?.url, status: p?.status, views: num(p?.views), likes: num(p?.likes), comments: num(p?.comments), publishAt: p?.publishAt, postedAt: num(p?.postedAt) ?? undefined };
}

function cleanTitle(t: unknown, fallback: string): string {
  const s = typeof t === 'string' ? t : fallback;
  return s.split(' | ')[0].replace(/…$/, '').trim();
}

/** Everything not yet posted, in slot order. `playable` keeps only videos with a rendered preview. */
export function upcoming(c: Collections, opts: { playable?: boolean } = {}): Video[] {
  return raw(c).vault
    .filter(d => d.data?.status !== 'published' && (!opts.playable || d.data?.previewUrl))
    .map(d => toVideo(d.id, d.data, 'vault'))
    .sort((a, b) => (a.slotAt ?? 9e15) - (b.slotAt ?? 9e15));
}

export function posted(c: Collections): Video[] {
  return raw(c).posts
    .map(d => toVideo(d.id, d.data, 'post'))
    .sort((a, b) => (b.postedAt ?? 0) - (a.postedAt ?? 0));
}

export function findVideo(c: Collections, id: string): Video | null {
  const p = raw(c).posts.find(d => d.id === id);
  const v = raw(c).vault.find(d => d.id === id);
  if (p) { const out = toVideo(id, { ...(v?.data ?? {}), ...p.data }, 'post'); return out; }
  return v ? toVideo(id, v.data, 'vault') : null;
}

function toVideo(id: string, d: any, kind: 'vault' | 'post'): Video {
  const pl = d?.platforms ?? {};
  return {
    id,
    title: cleanTitle(d?.title ?? d?.hook, id),
    hook: d?.hook,
    synopsis: d?.synopsis,
    arc: d?.arcTag ?? d?.seriesTag ?? d?.series?.tag,
    night: num(d?.night ?? d?.series?.night) ?? undefined,
    part: num(d?.part ?? d?.series?.part) ?? undefined,
    style: d?.style ?? d?.kit?.grade,
    runtimeSec: num(d?.runtimeSec ?? d?.durationSec) ?? undefined,
    previewUrl: d?.previewUrl ?? d?.videoUrl,
    finalUrl: d?.finalUrl ?? d?.previewUrl ?? d?.videoUrl,
    posterUrl: d?.posterUrl ?? d?.stills?.[0]?.url,
    slotAt: num(d?.slotAt) ?? undefined,
    postedAt: num(d?.publishedAt ?? d?.postedAt) ?? undefined,
    status: kind === 'post' ? 'posted' : d?.status ?? 'draft',
    format: typeof d?.format === 'string' ? d.format : undefined,
    rules: Array.isArray(d?.rules) ? d.rules.map((r: any, i: number) => (typeof r === 'string' ? { n: i + 1, text: r } : { n: r.n ?? i + 1, text: r.text ?? '' })) : [],
    teaser: d?.teaser,
    platforms: {
      instagram: pl.instagram ? link(pl.instagram) : undefined,
      youtube: pl.youtube ? link(pl.youtube) : undefined,
      tiktok: pl.tiktok ? link(pl.tiktok) : undefined,
    },
  };
}

export function videoViews(v: Video): number { return sum([v.platforms.instagram?.views ?? null, v.platforms.youtube?.views ?? null, v.platforms.tiktok?.views ?? null]); }

export interface Totals { views: number; likes: number; comments: number; byPlatform: Record<PlatformKey, { views: number; likes: number; comments: number }>; syncedAt: number | null; videos: number }
export function totals(c: Collections): Totals {
  const ps = posted(c);
  const by = (k: PlatformKey) => ({ views: sum(ps.map(v => v.platforms[k]?.views ?? null)), likes: sum(ps.map(v => v.platforms[k]?.likes ?? null)), comments: sum(ps.map(v => v.platforms[k]?.comments ?? null)) });
  const ig = by('instagram'), yt = by('youtube'), tt = by('tiktok');
  const m = raw(c).metrics.map(d => num(d.data?.ts)).filter((x): x is number => x !== null).sort((a, b) => b - a)[0] ?? null;
  return { views: ig.views + yt.views + tt.views, likes: ig.likes + yt.likes + tt.likes, comments: ig.comments + yt.comments + tt.comments, byPlatform: { instagram: ig, youtube: yt, tiktok: tt }, syncedAt: m, videos: ps.length };
}

export function requests(c: Collections): Request[] {
  return raw(c).requests.map(d => ({ id: d.id, ...d.data })).sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
}
export const openRequests = (c: Collections) => requests(c).filter(r => r.status === 'pending' || r.status === 'running');
export const requestFor = (c: Collections, vaultId: string, type = 'post_now') => openRequests(c).find(r => r.type === type && r.vaultId === vaultId) ?? null;

export interface Comment { id: string; platform: string; text: string; author?: string; ts?: number; episodeId?: string; status?: string; self?: boolean; reply?: { text?: string; at?: number } | null; pendingReply?: string | null }
export function comments(c: Collections): Comment[] {
  const pending = openRequests(c).filter(r => r.type === 'reply');
  const settingsDoc = raw(c).settings.find(d => d.id === 'main')?.data;
  const handles = ownHandles(settingsDoc as any);
  return raw(c).comments.map(d => {
    const author = d.data?.author ?? d.data?.username;
    const self = d.data?.selfComment === true || isOwnHandle(author, handles);
    return {
      id: d.id, platform: d.data?.platform ?? '', text: d.data?.text ?? '', author, ts: num(d.data?.ts) ?? undefined,
      episodeId: d.data?.episodeId, status: d.data?.status, self, reply: d.data?.reply ?? null,
      pendingReply: pending.find(r => r.commentId === d.id)?.text ?? null,
    };
  }).sort((a, b) => (b.ts ?? 0) - (a.ts ?? 0));
}

export interface LogLine { id: string; ts: number; level: string; msg: string }
export function logLines(c: Collections, n = 60): LogLine[] {
  return raw(c).log.map(d => ({ id: d.id, ts: num(d.data?.ts) ?? 0, level: d.data?.level ?? 'info', msg: d.data?.msg ?? '' })).sort((a, b) => b.ts - a.ts).slice(0, n);
}

export interface TikTokState { status: 'connected' | 'link' | 'not_connected'; link?: string; linkAt?: number; account?: string }
export function settings(c: Collections): { paused: boolean; slots: string[]; platforms: Record<PlatformKey, boolean>; tiktok: TikTokState } {
  const s = raw(c).settings.find(d => d.id === 'main')?.data ?? {};
  const apTt = s.autopost?.tiktok ?? {};
  const t = s.tiktok ?? {};
  const linkFresh = t.link && t.linkAt && Date.now() - t.linkAt < 10 * 60_000;
  const tiktok: TikTokState = apTt.accountId
    ? { status: 'connected', account: apTt.label || t.account }
    : t.status === 'connected' ? { status: 'connected', account: t.account }
    : linkFresh ? { status: 'link', link: t.link, linkAt: t.linkAt } : { status: 'not_connected' };
  return { paused: !!s.paused, slots: Array.isArray(s.slotsLocal) ? s.slotsLocal : ['13:15', '18:15', '21:15'], platforms: { instagram: s.platforms?.instagram !== false, youtube: s.platforms?.youtube !== false, tiktok: s.platforms?.tiktok !== false }, tiktok };
}

export interface Idea { id: string; text: string; createdAt?: number; status: string; usedBy?: string }
export function ideas(c: Collections): Idea[] {
  return raw(c).ideas.map(d => ({ id: d.id, text: d.data?.text ?? '', createdAt: num(d.data?.createdAt) ?? undefined, status: d.data?.status ?? 'new', usedBy: d.data?.usedBy })).sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
}

/** The hourly check run picks up requests at :05 past each hour, 08:05-23:05 London. */
export function nextCheckAt(now: number): number {
  const d = new Date(now);
  const london = new Date(d.toLocaleString('en-US', { timeZone: 'Europe/London' }));
  const offset = d.getTime() - london.getTime();
  const t = new Date(london);
  t.setSeconds(0, 0);
  if (t.getMinutes() >= 5) t.setHours(t.getHours() + 1);
  t.setMinutes(5);
  if (t.getHours() < 8) t.setHours(8, 5);
  if (t.getHours() > 23) { t.setDate(t.getDate() + 1); t.setHours(8, 5); }
  return t.getTime() + offset;
}

export interface Autopilot { ready: number; rendering: number; needsVoice: number; held: number; lastSlot?: number; nextSlot?: number; total: number }
export function autopilot(c: Collections): Autopilot {
  const u = upcoming(c);
  const ready = u.filter(v => v.status === 'scheduled' && v.previewUrl);
  return { ready: ready.length, rendering: u.filter(v => v.status === 'rendering').length, needsVoice: u.filter(v => v.status === 'needs_voice').length,
    held: u.filter(v => v.status === 'held').length, nextSlot: ready[0]?.slotAt, lastSlot: u[u.length - 1]?.slotAt, total: u.length };
}

export const styleLabel = (s?: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
export const fmt = (n: number) => n.toLocaleString('en-GB');
export function duration(sec?: number) { if (!sec) return ''; const m = Math.floor(sec / 60), s = Math.round(sec % 60); return `${m}:${String(s).padStart(2, '0')}`; }
export const isAutovid = (v: Pick<Video, 'format'>) => v.format === 'autovid';
export function episodeLabel(v: Video) {
  if (isAutovid(v)) return ['Animated auto vid', v.id, v.status === 'review' ? 'Test, not scheduled' : null].filter(Boolean).join(' · ');
  return [v.arc, v.night ? `Night ${v.night}` : null, v.part && v.arc ? `Part ${v.part}` : null].filter(Boolean).join(' · ');
}

/* ---------------------------------------------------------------- studio health, guard, insights, generate */

export interface Health {
  checkedAt?: number; rendered?: number; voiced?: number; total?: number; renderingNow?: string | null;
  storageMB?: number; storageLimitMB?: number; ytQuota?: 'ok' | 'exhausted' | 'unknown'; ytQuotaAt?: number;
  queue?: { id: string; state: string }[]; notes?: string[];
}
export function health(c: Collections): Health {
  return (raw(c).health?.find(d => d.id === 'main')?.data ?? {}) as Health;
}

/** Scheduled videos whose slot passed more than 15 minutes ago without being posted. */
export function overdue(c: Collections, now: number): Video[] {
  return upcoming(c).filter(v => v.status === 'scheduled' && v.slotAt && v.slotAt < now - 15 * 60_000);
}

export interface GenRequest { id: string; idea: string; status: string; createdAt?: number; doneAt?: number; error?: string; vaultId?: string; look?: string; schedule?: boolean; stage?: string; characters?: string }
export function generateRequests(c: Collections): GenRequest[] {
  return requests(c).filter(r => r.type === 'generate').map(r => {
    const x = r as unknown as Record<string, any>;
    return { id: r.id, idea: x.idea ?? '', status: r.status, createdAt: r.createdAt, doneAt: r.doneAt, error: r.error, vaultId: x.result?.vaultId ?? x.vaultId, look: x.look, schedule: x.schedule, stage: x.stage, characters: x.characters };
  });
}

export interface Insights {
  byArc: { arc: string; views: number; videos: number }[];
  bySlot: { slot: string; avg: number; videos: number }[];
  top: Video[];
  replies: { total: number; last24h: number; waiting: number };
}
export function insights(c: Collections, now: number): Insights {
  const ps = posted(c);
  const vaultArc = new Map(raw(c).vault.map(d => [d.id, (d.data?.arcTag ?? d.data?.series?.tag) as string | undefined]));
  const arcs = new Map<string, { views: number; videos: number }>();
  for (const v of ps) {
    const k = v.arc || vaultArc.get(v.id) || v.title;
    if (!k) continue;
    const a = arcs.get(k) ?? { views: 0, videos: 0 }; a.views += videoViews(v); a.videos++; arcs.set(k, a);
  }
  const slots = new Map<string, { sum: number; n: number }>();
  for (const v of ps) {
    const when = v.slotAt || v.postedAt;
    if (!when) continue;
    const hh = new Date(when).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Europe/London' });
    const k = hh.slice(0, 2) + ':00';
    // 00:00 is the stamp left by early batch posts, not a real hour, unless a real sample exists.
    if (k === '00:00') continue;
    const s = slots.get(k) ?? { sum: 0, n: 0 }; s.sum += videoViews(v); s.n++; slots.set(k, s);
  }
  const cm = comments(c).filter(x => !x.self);
  const bySlot = [...slots].filter(([, s]) => s.n >= 3).map(([slot, s]) => ({ slot, avg: Math.round(s.sum / s.n), videos: s.n })).sort((a, b) => a.slot.localeCompare(b.slot));
  return {
    byArc: [...arcs].map(([arc, a]) => ({ arc, ...a })).sort((a, b) => b.views - a.views),
    bySlot,
    top: [...ps].sort((a, b) => videoViews(b) - videoViews(a)).slice(0, 8),
    replies: { total: cm.filter(x => x.reply).length, last24h: cm.filter(x => x.reply?.at && now - x.reply.at < 864e5).length, waiting: cm.filter(x => !x.reply && x.status !== 'skipped' && x.status !== 'needs_me' && x.status !== 'spam').length },
  };
}

export interface Production {
  enabled: boolean;
  bufferDays: number;
  status: 'running' | 'stopped' | 'backing-off' | 'waiting';
  buffer: number | null;
  bufferTarget: number | null;
  lastEpisode?: string | null;
  lastError?: string;
  heartbeat?: number;
  lastRun?: number;
}
export function production(c: Collections, now: number): Production {
  const s = raw(c).settings.find(d => d.id === 'main')?.data ?? {};
  const fac = (s.factory ?? {}) as any;
  const cont = fac.continuous ?? s.continuous ?? {};
  const health = (raw(c).health.find(d => d.id === 'factory')?.data ?? {}) as any;
  const beat = health.continuous ?? {};
  const enabled = !!cont.enabled;
  const fresh = typeof beat.heartbeat === 'number' && now - beat.heartbeat < 3 * 60_000;
  const status: Production['status'] = !enabled ? 'stopped' : beat.status === 'backing-off' ? 'backing-off' : fresh && beat.running ? 'running' : 'waiting';
  const queued = raw(c).vault.filter(d => d.data?.status === 'scheduled' && Number(d.data?.slotAt) > now).length;
  return {
    enabled, bufferDays: Number(cont.bufferDays ?? 2), status,
    buffer: typeof beat.buffer === 'number' ? beat.buffer : queued,
    bufferTarget: typeof beat.bufferTarget === 'number' ? beat.bufferTarget : null,
    lastEpisode: beat.lastEpisode ?? (Array.isArray(health.made) ? health.made[health.made.length - 1] : null),
    lastError: beat.lastError || (health.ok === false ? (health.errors ?? [])[0] : '') || '',
    heartbeat: beat.heartbeat, lastRun: health.lastRun,
  };
}

export const autoReplyOn = (c: Collections) => (raw(c).settings.find(d => d.id === 'main')?.data?.autoReply ?? true) !== false;
