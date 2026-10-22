// All times are shown in UK time (Europe/London) whatever the viewer's own timezone is.

export const TZ = 'Europe/London';
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

const cache = new Map<string, Intl.DateTimeFormat>();
function fmt(key: string, opts: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  let f = cache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, ...opts });
    cache.set(key, f);
  }
  return f;
}

export interface LondonParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekday: number; // 0 = Sunday
}

const WD: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export function londonParts(ms: number): LondonParts {
  const parts = fmt('parts', {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23',
  }).formatToParts(new Date(ms));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '0';
  return {
    year: Number(get('year')),
    month: Number(get('month')),
    day: Number(get('day')),
    hour: Number(get('hour')) % 24,
    minute: Number(get('minute')),
    weekday: WD[get('weekday')] ?? 0,
  };
}

/** Offset of London from UTC at the given instant, in ms (0 in winter, +1 h in summer). */
export function londonOffset(ms: number): number {
  const p = londonParts(ms);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  return asUtc - Math.floor(ms / MIN) * MIN;
}

/** The UTC instant for a London wall-clock time. */
export function londonToUtc(year: number, month: number, day: number, hour: number, minute: number): number {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  let t = guess - londonOffset(guess);
  const o2 = londonOffset(t);
  t = guess - o2;
  return t;
}

export function dayKey(ms: number): string {
  const p = londonParts(ms);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

export function startOfLondonDay(ms: number): number {
  const p = londonParts(ms);
  return londonToUtc(p.year, p.month, p.day, 0, 0);
}

export const SLOT_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidSlot(s: unknown): s is string {
  return typeof s === 'string' && SLOT_RE.test(s);
}

export function normaliseSlots(slots: unknown): string[] {
  if (!Array.isArray(slots)) return [];
  return Array.from(new Set(slots.filter(isValidSlot))).sort();
}

export interface UpcomingSlot {
  at: number;
  slot: string;
  dayKey: string;
}

/** Upcoming posting instants from `from` for `days` London days (today included). */
export function upcomingSlots(slots: string[], from: number, days = 7): UpcomingSlot[] {
  const out: UpcomingSlot[] = [];
  const today = londonParts(from);
  for (let i = 0; i < days + 1; i++) {
    // Noon on day i avoids DST edge cases when stepping days.
    const noon = londonToUtc(today.year, today.month, today.day, 12, 0) + i * DAY;
    const p = londonParts(noon);
    for (const s of slots) {
      const m = SLOT_RE.exec(s);
      if (!m) continue;
      const at = londonToUtc(p.year, p.month, p.day, Number(m[1]), Number(m[2]));
      if (at > from) out.push({ at, slot: s, dayKey: dayKey(at) });
    }
  }
  out.sort((a, b) => a.at - b.at);
  const lastDay = dayKey(londonToUtc(today.year, today.month, today.day, 12, 0) + (days - 1) * DAY);
  return out.filter((s) => s.dayKey <= lastDay);
}

export function nextSlot(slots: string[], from: number): UpcomingSlot | null {
  return upcomingSlots(slots, from, 2)[0] ?? null;
}

export function time(ms: number | null | undefined): string {
  if (!ms) return '—';
  const p = londonParts(ms);
  return `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
}

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Built from parts so Node and every browser print exactly the same string (no hydration drift).
export function date(ms: number | null | undefined): string {
  if (!ms) return '—';
  const p = londonParts(ms);
  return `${WEEKDAY[p.weekday]} ${p.day} ${MONTH[p.month - 1]}`;
}

export function shortDate(ms: number): string {
  const p = londonParts(ms);
  return `${p.day} ${MONTH[p.month - 1]}`;
}

export function weekdayName(i: number): string {
  return WEEKDAY[i] ?? '';
}

export function dateTime(ms: number | null | undefined): string {
  if (!ms) return '—';
  return `${date(ms)}, ${time(ms)}`;
}

export function tzAbbr(ms: number): string {
  return londonOffset(ms) === 0 ? 'GMT' : 'BST';
}

export function dayLabel(ms: number, now: number): string {
  const k = dayKey(ms);
  if (k === dayKey(now)) return 'Today';
  if (k === dayKey(now + DAY)) return 'Tomorrow';
  if (k === dayKey(now - DAY)) return 'Yesterday';
  return date(ms);
}

/** "Today 13:15", "Yesterday 21:15", "Mon 20 Oct 13:15". */
export function when(ms: number | null | undefined, now: number): string {
  if (!ms) return '—';
  return `${dayLabel(ms, now)} ${time(ms)}`;
}

export function relative(ms: number | null | undefined, now: number): string {
  if (!ms) return '—';
  const d = ms - now;
  const a = Math.abs(d);
  let t: string;
  if (a < 45_000) return d >= 0 ? 'in a moment' : 'just now';
  if (a < HOUR) t = `${Math.round(a / MIN)} min`;
  else if (a < DAY) t = `${Math.round(a / HOUR)} h`;
  else if (a < 30 * DAY) t = `${Math.round(a / DAY)} d`;
  else t = `${Math.round(a / (30 * DAY))} mo`;
  return d >= 0 ? `in ${t}` : `${t} ago`;
}

export function countdown(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

export function toMs(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v < 1e11 ? v * 1000 : v;
  if (typeof v === 'string' && v) {
    const t = Date.parse(v);
    return Number.isFinite(t) ? t : null;
  }
  return null;
}

export const DURATION = { MIN, HOUR, DAY };
