// Reply pacing (§10.4): random 2-25 min delay, per-platform max per hour / per day, at most N replies to the same user per video,
// and no bursts (a minimum spacing between any two replies on a platform). Pure: the caller passes the ledger and the clock.
import type { CommentSettings, Platform } from '../types.ts';
import { rngFor, between } from '../text.ts';
import { HOUR, DAY, MIN } from '../schedule.ts';

/** A reply that is sent or queued. */
export interface LedgerEntry { platform: Platform; at: number; authorId: string; mediaId: string; commentId: string }
export type Slot = { ok: true; at: number; delayMin: number } | { ok: false; reason: string };

export function scheduleReply(c: { platform: Platform; commentId: string; authorId: string; mediaId: string; ts: number }, ledger: LedgerEntry[], s: CommentSettings, now: number): Slot {
  const p = s.pacing; const lim = s.replyLimits;
  const mine = ledger.filter(e => e.platform === c.platform);
  const toUser = mine.filter(e => e.authorId === c.authorId && e.mediaId === c.mediaId).length;
  if (toUser >= p.maxPerUserPerVideo) return { ok: false, reason: `already ${toUser} replies to this user on this video (max ${p.maxPerUserPerVideo})` };
  const delayMin = between(rngFor('delay', c.platform, c.commentId), p.minDelayMin, p.maxDelayMin);
  let at = Math.round(Math.max(now, c.ts) + delayMin * MIN);
  const spacing = p.minSpacingSec * 1000;
  for (let guard = 0; guard < 2000; guard++) {
    const clash = mine.find(e => Math.abs(e.at - at) < spacing);
    if (clash) { at = clash.at + spacing; continue; }
    const inHour = mine.filter(e => e.at > at - HOUR && e.at <= at).sort((x, y) => x.at - y.at);
    if (inHour.length >= lim.perHour) { at = inHour[inHour.length - lim.perHour].at + HOUR + 1000; continue; }
    const inDay = mine.filter(e => e.at > at - DAY && e.at <= at).sort((x, y) => x.at - y.at);
    if (inDay.length >= lim.perDay) { at = inDay[inDay.length - lim.perDay].at + DAY + 1000; continue; }
    if (at > now + DAY) return { ok: false, reason: `${c.platform} reply limits full for the next 24 h (${lim.perHour}/h, ${lim.perDay}/day)` };
    return { ok: true, at, delayMin: Math.round((at - Math.max(now, c.ts)) / MIN) };
  }
  return { ok: false, reason: 'no slot found' };
}

/** Counts of replies actually sent on a platform in the last hour / day, for the release-time re-check. */
export function sentCounts(sent: { platform: Platform; at: number }[], platform: Platform, now: number) {
  const mine = sent.filter(e => e.platform === platform && e.at <= now);
  return { hour: mine.filter(e => e.at > now - HOUR).length, day: mine.filter(e => e.at > now - DAY).length };
}
