// Poll tally across platforms (§10.6): one vote per user per platform (latest vote wins), winner with tie handling,
// owner override, and a brief for the next episode's writer. A YouTube user and an Instagram user cannot be matched to the same
// person (no shared identity), so dedupe is per platform + author id.
import type { Comment, PollDoc } from './types.ts';

export interface Tally { votes: { a: number; b: number }; voters: number; winner: 'a' | 'b' | 'tie' | null; byPlatform: Record<string, { a: number; b: number }> }

export function tally(comments: Pick<Comment, 'platform' | 'authorId' | 'vote' | 'ts' | 'label' | 'own' | 'safety' | 'status'>[]): Tally {
  const latest = new Map<string, { vote: 'a' | 'b'; ts: number; platform: string }>();
  for (const c of comments) {
    if (c.own || c.label !== 'poll_vote' || !c.vote || c.status === 'spam') continue;
    const k = `${c.platform}:${c.authorId}`; const prev = latest.get(k);
    if (!prev || c.ts >= prev.ts) latest.set(k, { vote: c.vote, ts: c.ts, platform: c.platform });
  }
  const votes = { a: 0, b: 0 }; const byPlatform: Tally['byPlatform'] = {};
  for (const v of latest.values()) { votes[v.vote]++; (byPlatform[v.platform] ??= { a: 0, b: 0 })[v.vote]++; }
  const voters = votes.a + votes.b;
  const winner = voters === 0 ? null : votes.a === votes.b ? 'tie' : votes.a > votes.b ? 'a' : 'b';
  return { votes, voters, winner, byPlatform };
}

export function pollDoc(episodeId: string, question: string, a: string, b: string, t: Tally, override: 'a' | 'b' | null, now: number): PollDoc {
  return { episodeId, question, a, b, votes: t.votes, voters: t.voters, winner: t.winner, override, updatedAt: now };
}

export interface WriterBrief { episodeId: string; question: string; chosen: 'a' | 'b' | null; chosenLabel: string | null; source: 'override' | 'votes' | 'tie' | 'no_votes'; share: number | null; voters: number; line: string }
/** What the next episode's writer acts on. A tie or no votes leaves the choice to the writer (chosen null) and says so. */
export function writerBrief(p: PollDoc): WriterBrief {
  const label = (k: 'a' | 'b') => (k === 'a' ? p.a : p.b);
  if (p.override) return { episodeId: p.episodeId, question: p.question, chosen: p.override, chosenLabel: label(p.override), source: 'override', share: null, voters: p.voters, line: `Owner override: open the next night with ${label(p.override)}.` };
  if (!p.winner) return { episodeId: p.episodeId, question: p.question, chosen: null, chosenLabel: null, source: 'no_votes', share: null, voters: 0, line: 'No votes yet: pick the option that makes the better story.' };
  if (p.winner === 'tie') return { episodeId: p.episodeId, question: p.question, chosen: null, chosenLabel: null, source: 'tie', share: 0.5, voters: p.voters, line: `Tie (${p.votes.a}-${p.votes.b}): pick the better story, or acknowledge the split on screen.` };
  const share = p.votes[p.winner] / p.voters;
  return { episodeId: p.episodeId, question: p.question, chosen: p.winner, chosenLabel: label(p.winner), source: 'votes', share, voters: p.voters,
    line: `Viewers chose ${label(p.winner)} (${Math.round(share * 100)}% of ${p.voters} voters): open the next night by acting on it.` };
}
