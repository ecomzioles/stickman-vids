// Pure functions that turn raw documents into what the pages show.
import { isNum } from './format';
import { isStyle } from './styles';
import { DURATION, dayKey, nextSlot, normaliseSlots, toMs } from './time';
import {
  PLATFORMS,
  type Arc,
  type Collections,
  type Doc,
  type LogEntry,
  type MetricsSnapshot,
  type Platform,
  type Post,
  type RequestDoc,
  type Series,
  type Settings,
  type StyleId,
} from './types';

const { HOUR, DAY, MIN } = DURATION;

export const DEFAULT_SLOTS = ['13:15', '21:15'];
export const RUN_STALE_AFTER = 40 * MIN;

export function settingsOf(c: Collections): Settings {
  return c.settings.find((d) => d.id === 'main')?.data ?? c.settings[0]?.data ?? {};
}

export function seriesOf(c: Collections): Series | null {
  return c.series.find((d) => d.id === 'current')?.data ?? c.series[0]?.data ?? null;
}

export function slotsOf(s: Settings): string[] {
  const slots = normaliseSlots(s.slotsLocal);
  return Array.isArray(s.slotsLocal) ? slots : DEFAULT_SLOTS;
}

export function platformEnabled(s: Settings, p: Platform): boolean {
  const v = s.platforms?.[p];
  if (typeof v === 'boolean') return v;
  return p !== 'tiktok';
}

/* ------------------------------------------------------------------ posts */

export interface PostRow {
  id: string;
  post: Post;
  at: number | null; // publishedAt, or createdAt for unpublished
  views: Record<Platform, number | null>;
  total: number | null;
  likes: number | null;
  comments: number | null;
}

function sumNullable(vals: (number | null | undefined)[]): number | null {
  let s = 0;
  let any = false;
  for (const v of vals) if (isNum(v)) { s += v; any = true; }
  return any ? s : null;
}

export function latestSnapshot(c: Collections): MetricsSnapshot | null {
  let best: MetricsSnapshot | null = null;
  for (const d of c.metrics) {
    const ts = toMs(d.data.ts);
    if (ts && (!best || ts > (toMs(best.ts) ?? 0))) best = d.data;
  }
  return best;
}

export function postRows(c: Collections): PostRow[] {
  const latest = latestSnapshot(c);
  const rows = c.posts.map((d): PostRow => {
    const p = d.data;
    const id = p.episodeId || d.id;
    const views = {} as Record<Platform, number | null>;
    for (const pl of PLATFORMS) {
      const own = p.platforms?.[pl]?.views;
      const fromMetrics = latest?.perPost?.[id]?.[pl];
      views[pl] = isNum(own) ? own : isNum(fromMetrics) ? fromMetrics : null;
    }
    return {
      id,
      post: p,
      at: toMs(p.publishedAt) ?? toMs(p.createdAt),
      views,
      total: sumNullable(PLATFORMS.map((pl) => views[pl])),
      likes: sumNullable(PLATFORMS.map((pl) => p.platforms?.[pl]?.likes)),
      comments: sumNullable(PLATFORMS.map((pl) => p.platforms?.[pl]?.comments)),
    };
  });
  rows.sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  return rows;
}

export function isPublished(p: Post): boolean {
  if (p.status === 'published' || p.status === 'partial') return true;
  return PLATFORMS.some((pl) => p.platforms?.[pl]?.status === 'published');
}

/* ------------------------------------------------------------------ metrics */

export interface SeriesPoint {
  ts: number;
  total: number | null;
  by: Record<Platform, number | null>;
}

export function metricSeries(c: Collections): SeriesPoint[] {
  const pts: SeriesPoint[] = [];
  for (const d of c.metrics) {
    const m = d.data;
    const ts = toMs(m.ts);
    if (!ts) continue;
    const by = {} as Record<Platform, number | null>;
    for (const pl of PLATFORMS) {
      const v = m.perPlatform?.[pl]?.views;
      by[pl] = isNum(v) ? v : null;
    }
    const total = isNum(m.totals?.views) ? m.totals!.views! : sumNullable(PLATFORMS.map((pl) => by[pl]));
    pts.push({ ts, total, by });
  }
  pts.sort((a, b) => a.ts - b.ts);
  return pts;
}

/** Linear interpolation of the cumulative total at time t. Null before the first snapshot. */
function valueAt(points: SeriesPoint[], t: number, pick: (p: SeriesPoint) => number | null): number | null {
  const pts = points.filter((p) => isNum(pick(p)));
  if (!pts.length || t < pts[0].ts) return null;
  for (let i = pts.length - 1; i >= 0; i--) {
    if (pts[i].ts <= t) {
      const a = pts[i];
      const b = pts[i + 1];
      const va = pick(a)!;
      if (!b) return va;
      const vb = pick(b)!;
      return va + ((vb - va) * (t - a.ts)) / (b.ts - a.ts);
    }
  }
  return null;
}

export interface Kpis {
  totalViews: number | null;
  last24: number | null;
  prev24: number | null;
  delta24: number | null; // relative change, e.g. 0.12 = +12%
  avgPerPost: number | null;
  published: number;
  publishedThisWeek: number;
  followers: number | null;
  followersBy: Record<Platform, number | null>;
  followersGain24: number | null;
  likes: number | null;
  comments: number | null;
  lastSyncAt: number | null;
}

export function kpis(c: Collections, rows: PostRow[], now: number): Kpis {
  const series = metricSeries(c);
  const last = series.at(-1) ?? null;
  const latest = latestSnapshot(c);
  const sumPosts = sumNullable(rows.map((r) => r.total));
  const totalViews = last?.total ?? sumPosts;
  let last24: number | null = null;
  let prev24: number | null = null;
  if (last && isNum(last.total)) {
    const pick = (p: SeriesPoint) => p.total;
    const a = valueAt(series, last.ts - DAY, pick);
    const b = valueAt(series, last.ts - 2 * DAY, pick);
    if (a !== null) last24 = Math.max(0, Math.round(last.total - a));
    if (a !== null && b !== null) prev24 = Math.max(0, Math.round(a - b));
  }
  const published = rows.filter((r) => isPublished(r.post));
  const followersBy = {} as Record<Platform, number | null>;
  for (const pl of PLATFORMS) {
    const f = latest?.perPlatform?.[pl]?.followers;
    followersBy[pl] = isNum(f) ? f : null;
  }
  const followers = sumNullable(PLATFORMS.map((pl) => followersBy[pl]));
  let followersGain24: number | null = null;
  if (followers !== null && last) {
    const fPrev = c.metrics
      .map((d) => d.data)
      .filter((m) => (toMs(m.ts) ?? 0) <= last.ts - DAY)
      .sort((x, y) => (toMs(y.ts) ?? 0) - (toMs(x.ts) ?? 0))[0];
    const prev = fPrev ? sumNullable(PLATFORMS.map((pl) => fPrev.perPlatform?.[pl]?.followers)) : null;
    if (prev !== null) followersGain24 = followers - prev;
  }
  return {
    totalViews,
    last24,
    prev24,
    delta24: last24 !== null && prev24 ? (last24 - prev24) / prev24 : null,
    avgPerPost: totalViews !== null && published.length ? totalViews / published.length : null,
    published: published.length,
    publishedThisWeek: published.filter((r) => r.at && r.at > now - 7 * DAY).length,
    followers,
    followersBy,
    followersGain24,
    likes: isNum(latest?.totals?.likes) ? latest!.totals!.likes! : sumNullable(rows.map((r) => r.likes)),
    comments: isNum(latest?.totals?.comments) ? latest!.totals!.comments! : sumNullable(rows.map((r) => r.comments)),
    lastSyncAt: last?.ts ?? null,
  };
}

export interface DailyGain {
  day: string;
  ts: number;
  total: number;
  by: Record<Platform, number>;
}

/** Views gained per London day, from the last snapshot of each day. */
export function dailyGains(points: SeriesPoint[]): DailyGain[] {
  const lastOfDay = new Map<string, SeriesPoint>();
  for (const p of points) lastOfDay.set(dayKey(p.ts), p);
  const days = Array.from(lastOfDay.entries());
  const out: DailyGain[] = [];
  for (let i = 1; i < days.length; i++) {
    const [day, cur] = days[i];
    const prev = days[i - 1][1];
    const by = {} as Record<Platform, number>;
    for (const pl of PLATFORMS) by[pl] = Math.max(0, (cur.by[pl] ?? 0) - (prev.by[pl] ?? 0));
    out.push({ day, ts: cur.ts, total: Math.max(0, (cur.total ?? 0) - (prev.total ?? 0)), by });
  }
  return out;
}

/** Per-post view history from metrics.perPost, oldest first. */
export function postHistory(c: Collections, id: string): { ts: number; views: number }[] {
  const out: { ts: number; views: number }[] = [];
  for (const d of c.metrics) {
    const ts = toMs(d.data.ts);
    const e = d.data.perPost?.[id];
    if (!ts || !e) continue;
    const v = sumNullable(PLATFORMS.map((pl) => e[pl]));
    if (v !== null) out.push({ ts, views: v });
  }
  return out.sort((a, b) => a.ts - b.ts);
}

/* ------------------------------------------------------------------ studio state */

export type StudioKind = 'paused' | 'running' | 'requested' | 'scheduled' | 'idle';

export interface StudioState {
  kind: StudioKind;
  label: string;
  runningSince: number | null;
  pendingRequest: Doc<RequestDoc> | null;
}

export function pendingRequests(c: Collections): Doc<RequestDoc>[] {
  return c.requests.filter((r) => r.data.status === 'pending' || r.data.status === 'running');
}

export function studioState(c: Collections, now: number): StudioState {
  const s = settingsOf(c);
  const rs = toMs(s.runningSince);
  const pending = pendingRequests(c).find((r) => r.data.type === 'post_now') ?? null;
  if (rs && now - rs < RUN_STALE_AFTER) return { kind: 'running', label: 'Running now', runningSince: rs, pendingRequest: pending };
  if (s.paused) return { kind: 'paused', label: 'Paused', runningSince: null, pendingRequest: pending };
  if (pending) return { kind: 'requested', label: 'Post requested', runningSince: null, pendingRequest: pending };
  if (!slotsOf(s).length) return { kind: 'idle', label: 'No posting times', runningSince: null, pendingRequest: null };
  return { kind: 'scheduled', label: 'Scheduled', runningSince: null, pendingRequest: null };
}

export interface NextUp {
  at: number | null;
  slot: string | null;
  kind: 'continue' | 'new';
  title: string;
  detail: string;
  style: StyleId | null;
  styleNote: string;
  night: number | null;
}

export function nextUp(c: Collections, now: number): NextUp {
  const s = settingsOf(c);
  const series = seriesOf(c);
  const slot = nextSlot(slotsOf(s), now);
  const continues = series?.arc === 'continues' && !!series.tag;
  const lastStyle = isStyle(series?.style) ? series!.style : null;
  const chosen = isStyle(s.nextStyle) ? s.nextStyle : null;
  const night = isNum(series?.night) ? series!.night! + 1 : null;
  if (continues) {
    const part = isNum(series!.part) ? series!.part! + 1 : null;
    return {
      at: slot?.at ?? null,
      slot: slot?.slot ?? null,
      kind: 'continue',
      title: `${series!.tag}${part ? ` · Part ${part}` : ''}`,
      detail: series?.winner ? `Opens with the poll winner: ${series.winner}` : series?.lastPoll?.question ? `Poll: ${series.lastPoll.question}` : 'Continues the current story',
      style: chosen ?? lastStyle,
      styleNote: chosen ? 'Set by you' : 'Keeps the story’s style',
      night,
    };
  }
  const idea = c.ideas.find((i) => i.data.status !== 'used' && i.data.text);
  return {
    at: slot?.at ?? null,
    slot: slot?.slot ?? null,
    kind: 'new',
    title: 'New story',
    detail: idea ? `Next idea in the queue: ${idea.data.text}` : 'The studio writes a fresh premise',
    style: chosen,
    styleNote: chosen ? 'Set by you' : 'Auto rotate',
    night,
  };
}

/* ------------------------------------------------------------------ arcs */

export interface ArcRow {
  id: string;
  arc: Arc;
  rows: PostRow[];
  total: number | null;
  lastAt: number | null;
  isCurrent: boolean;
}

export function arcRows(c: Collections, rows: PostRow[]): ArcRow[] {
  const series = seriesOf(c);
  let arcs: Doc<Arc>[] = c.arcs;
  if (!arcs.length) {
    // Older databases have no arcs collection yet: rebuild arcs from the posts' story tags.
    const byTag = new Map<string, PostRow[]>();
    for (const r of rows) if (r.post.seriesTag) byTag.set(r.post.seriesTag, [...(byTag.get(r.post.seriesTag) ?? []), r]);
    arcs = Array.from(byTag.entries()).map(([tag, rs]) => {
      const sorted = [...rs].sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
      const isCur = series?.tag === tag;
      return {
        id: tag.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        data: {
          tag,
          premise: isCur ? series?.premise : undefined,
          style: sorted.at(-1)?.post.style,
          status: isCur ? series?.arc : sorted.at(-1)?.post.arc === 'complete' ? 'complete' : 'continues',
          parts: sorted.map((r) => ({ part: r.post.part, episodeId: r.id, night: r.post.night, at: r.at ?? undefined })),
          startedAt: sorted[0]?.at ?? undefined,
        },
      };
    });
  }
  const out = arcs.map((d): ArcRow => {
    const a = d.data;
    const ids = new Set((a.parts ?? []).map((p) => p.episodeId).filter(Boolean) as string[]);
    const mine = rows.filter((r) => ids.has(r.id) || (!!a.tag && r.post.seriesTag === a.tag));
    const total = sumNullable(mine.map((r) => r.total));
    const lastAt = Math.max(0, ...mine.map((r) => r.at ?? 0), ...(a.parts ?? []).map((p) => toMs(p.at) ?? 0)) || null;
    return { id: d.id, arc: a, rows: mine.sort((x, y) => (x.post.part ?? 0) - (y.post.part ?? 0)), total, lastAt, isCurrent: !!series?.tag && series.tag === a.tag };
  });
  out.sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent) || (b.lastAt ?? 0) - (a.lastAt ?? 0));
  return out;
}

/* ------------------------------------------------------------------ health */

export interface Health {
  lastLog: LogEntry | null;
  lastRunAt: number | null;
  ytQueue: number;
  pending: number;
  failures7d: number;
  errors24h: number;
}

export function logEntries(c: Collections): (LogEntry & { id: string; ts: number })[] {
  return c.log
    .map((d) => ({ ...d.data, id: d.id, ts: toMs(d.data.ts) ?? toMs(d.updatedAt) ?? 0 }))
    .filter((e) => e.msg)
    .sort((a, b) => b.ts - a.ts);
}

export function health(c: Collections, rows: PostRow[], now: number): Health {
  const s = settingsOf(c);
  const log = logEntries(c);
  const failures7d = rows.filter(
    (r) => (r.at ?? 0) > now - 7 * DAY && (r.post.status === 'failed' || PLATFORMS.some((pl) => r.post.platforms?.[pl]?.status === 'failed')),
  ).length;
  return {
    lastLog: log[0] ?? null,
    lastRunAt: toMs(s.lastRunAt) ?? null,
    ytQueue: c.ytqueue.length,
    pending: pendingRequests(c).length,
    failures7d,
    errors24h: log.filter((e) => e.level === 'error' && e.ts > now - DAY).length,
  };
}

/** Last time each platform published successfully. */
export function lastPublished(rows: PostRow[], pl: Platform): PostRow | null {
  return rows.find((r) => r.post.platforms?.[pl]?.status === 'published') ?? null;
}

export { HOUR, DAY };
