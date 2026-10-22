// Everything that needs the owner's attention, in one list. Feeds the sidebar status line and /health.
import { DAY, HOUR, RUN_STALE_AFTER, platformEnabled, postRows, settingsOf, slotsOf } from './derive';
import { toMs, upcomingSlots } from './time';
import { PLATFORMS, type Collections, type CostDoc, type HealthDoc, type VaultItem } from './types';

export interface Issue {
  id: string;
  severity: 'error' | 'warn';
  title: string;
  detail?: string;
  href: string;
}

export const UNVERIFIED_FALLBACK: Partial<Record<string, string>> = { youtube: 'Rot', instagram: 'globeaisearch' };

export function healthDoc(c: Collections): HealthDoc {
  return c.health.find((d) => d.id === 'main')?.data ?? c.health[0]?.data ?? {};
}

export function latestCost(c: Collections): (CostDoc & { id: string }) | null {
  const d = [...c.costs].sort((a, b) => b.id.localeCompare(a.id))[0];
  return d ? { ...d.data, id: d.id } : null;
}

export function aheadDaysOf(c: Collections): number {
  const v = settingsOf(c).aheadDays;
  return typeof v === 'number' && v >= 1 && v <= 30 ? Math.round(v) : 7;
}

export const UPCOMING: VaultItem['status'][] = ['ready', 'scheduled', 'held', 'draft', 'publishing'];

/** How many stories are ready for the slots in the next `aheadDays` days, against the target. */
export function vaultBuffer(c: Collections, now: number) {
  const s = settingsOf(c);
  const days = aheadDaysOf(c);
  const slots = upcomingSlots(slotsOf(s), now, days);
  const target = slots.length;
  const horizon = slots.at(-1)?.at ?? now + days * DAY;
  const ready = c.vault.filter((d) => {
    const v = d.data;
    const at = toMs(v.slotAt);
    return (v.status === 'ready' || v.status === 'scheduled') && at !== null && at > now && at <= horizon + HOUR;
  }).length;
  return { ready, target, days };
}

export function issues(c: Collections, now: number): Issue[] {
  const out: Issue[] = [];
  const s = settingsOf(c);
  const h = healthDoc(c);

  for (const f of h.failed ?? []) {
    const title = c.vault.find((v) => v.id === f.storyId || v.data.storyId === f.storyId)?.data.title;
    out.push({
      id: `failed-${f.storyId}-${f.stage}`,
      severity: 'error',
      title: `${title ? `“${title}”` : f.storyId ?? 'A story'} failed at ${f.stage ?? 'a stage'}`,
      detail: f.error,
      href: '/health#failed',
    });
  }
  const failedStages = new Set((h.failed ?? []).map((f) => (f.stage ?? '').toLowerCase()));
  for (const ch of h.checks ?? []) {
    if (ch.ok !== false) continue;
    const name = ch.name ?? 'Check';
    if (/tiktok/i.test(name) && !platformEnabled(s, 'tiktok')) continue;
    if ([...failedStages].some((st) => st && name.toLowerCase().includes(st))) continue;
    out.push({ id: `check-${name}`, severity: 'warn', title: name, detail: ch.detail, href: '/health#checks' });
  }
  for (const t of h.tokens ?? []) {
    const exp = toMs(t.expiresAt);
    if (!exp) continue;
    if (exp < now) out.push({ id: `token-${t.platform}`, severity: 'error', title: `${t.platform} sign-in has expired`, detail: 'Reconnect it in Composio.', href: '/health#tokens' });
    else if (exp - now < 7 * DAY) out.push({ id: `token-${t.platform}`, severity: 'warn', title: `${t.platform} sign-in expires soon`, detail: 'Reconnect it in Composio before it lapses.', href: '/health#tokens' });
  }
  const rs = toMs(s.runningSince);
  if (rs && now - rs > RUN_STALE_AFTER && now - rs < 12 * HOUR) {
    out.push({ id: 'stuck-run', severity: 'error', title: 'A run looks stuck', detail: 'It started over 40 minutes ago and has not finished.', href: '/health#stuck' });
  }
  for (const v of c.vault) {
    const at = toMs(v.data.slotAt);
    if (v.data.status === 'publishing' && at && now - at > RUN_STALE_AFTER) {
      out.push({ id: `stuck-${v.id}`, severity: 'error', title: `“${v.data.title ?? v.id}” is stuck publishing`, href: `/vault/${encodeURIComponent(v.id)}` });
    }
    if ((v.data.status === 'ready' || v.data.status === 'scheduled') && v.data.readerTest && v.data.readerTest.pass === false) {
      out.push({ id: `reader-${v.id}`, severity: 'warn', title: `“${v.data.title ?? v.id}” failed the reader test`, href: `/vault/${encodeURIComponent(v.id)}` });
    }
  }
  const buf = vaultBuffer(c, now);
  if (c.vault.length && buf.target && buf.ready < buf.target) {
    out.push({
      id: 'vault-low',
      severity: buf.ready < Math.ceil(buf.target / 3) ? 'error' : 'warn',
      title: `Vault below target: ${buf.ready} of ${buf.target} slots ready`,
      detail: `The studio aims to have ${buf.days} days of stories ready.`,
      href: '/vault',
    });
  }
  const cost = latestCost(c);
  if (cost?.diskMB && cost.diskLimitMB && cost.diskMB / cost.diskLimitMB >= 0.85) {
    out.push({ id: 'disk', severity: 'warn', title: 'Disk almost full', detail: `${Math.round((cost.diskMB / cost.diskLimitMB) * 100)}% used`, href: '/costs' });
  }
  for (const p of PLATFORMS) {
    const q = cost?.quotas?.[p];
    if (q?.used && q.limit && q.used / q.limit >= 0.9) out.push({ id: `quota-${p}`, severity: 'warn', title: `${p} quota at ${Math.round((q.used / q.limit) * 100)}%`, href: '/costs' });
  }
  const unverified = PLATFORMS.filter((p) => platformEnabled(s, p) && s.accounts?.[p]?.verified !== true);
  if (unverified.length) {
    out.push({
      id: 'accounts',
      severity: 'warn',
      title: 'Accounts not confirmed as HUSHFLOOR',
      detail: unverified.map((p) => `${p}: connected as “${s.accounts?.[p]?.connectedAs ?? UNVERIFIED_FALLBACK[p] ?? 'unknown'}”`).join(', '),
      href: '/platforms',
    });
  }
  const rows = postRows(c);
  const recentFail = rows.filter((r) => (r.at ?? 0) > now - DAY && PLATFORMS.some((p) => r.post.platforms?.[p]?.status === 'failed')).length;
  if (recentFail) out.push({ id: 'post-fail', severity: 'warn', title: `${recentFail} post failed on a platform today`, href: '/posts?status=failed' });
  return out.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'error' ? -1 : 1));
}
