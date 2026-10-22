// Ingestion cadence (§10.2): every 10 min for the first 6 h after publish, hourly until 3 days, then daily.
// Honest limit: the scheduled Claude run fires at most hourly (platform minimum), so the 10-minute phase becomes "every run".
// syncDue() answers "would the ideal schedule sync now?"; a run that arrives later than the ideal time simply syncs then.
export const MIN = 60_000, HOUR = 3_600_000, DAY = 86_400_000;
export const RUNNER_MIN_INTERVAL_MS = HOUR;

export type SyncPhase = 'early' | 'warm' | 'tail';
export function cadence(publishedAt: number, now: number): { phase: SyncPhase; everyMs: number } {
  const age = now - publishedAt;
  if (age < 6 * HOUR) return { phase: 'early', everyMs: 10 * MIN };
  if (age < 3 * DAY) return { phase: 'warm', everyMs: HOUR };
  return { phase: 'tail', everyMs: DAY };
}

/** Effective interval with the hourly runner: max(ideal, 1 h) minus a 5-minute tolerance so an hourly run never skips by jitter. */
export function syncDue(publishedAt: number | null | undefined, lastSyncAt: number | null | undefined, now: number): { due: boolean; phase: SyncPhase | 'unpublished'; idealEveryMs: number; effectiveEveryMs: number; nextAt: number | null } {
  if (!publishedAt || now < publishedAt) return { due: false, phase: 'unpublished', idealEveryMs: 0, effectiveEveryMs: 0, nextAt: null };
  const { phase, everyMs } = cadence(publishedAt, now);
  const effective = Math.max(everyMs, RUNNER_MIN_INTERVAL_MS);
  const tolerance = Math.min(5 * MIN, everyMs / 2);
  if (!lastSyncAt) return { due: true, phase, idealEveryMs: everyMs, effectiveEveryMs: effective, nextAt: now };
  const idealNext = lastSyncAt + everyMs;
  return { due: now >= idealNext - tolerance, phase, idealEveryMs: everyMs, effectiveEveryMs: effective, nextAt: Math.max(idealNext, lastSyncAt + effective) };
}
