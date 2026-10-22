// Community highlights (§10.7): best 3 comments per video for the next teaser, by likes and relevance; unsafe, moderated and own
// comments are excluded.
import type { Comment } from './types.ts';
import { contentTokens, hasLink } from './text.ts';

const LABEL_WEIGHT: Record<string, number> = { theory: 3, question: 2, praise: 2, poll_vote: 1.5, other: 0.5, criticism: 0.5 };
export function highlightScore(c: Comment, storyTerms: string[] = []): number {
  const terms = new Set(storyTerms.flatMap(t => contentTokens(t)));
  const words = contentTokens(c.text);
  const onTopic = words.filter(w => terms.has(w)).length;
  const lengthBonus = Math.min(words.length, 12) / 12; // a sentence beats "first"
  return Math.log2(1 + c.likes) * 2 + (LABEL_WEIGHT[c.label ?? 'other'] ?? 0) + Math.min(onTopic, 3) * 0.7 + lengthBonus;
}
export function eligibleForHighlight(c: Comment): boolean {
  return !c.own && (c.safety ?? 'none') === 'none' && !['spam', 'abuse', 'self_promo'].includes(c.label ?? '') && !['hidden', 'spam', 'needs_me'].includes(c.status)
    && !hasLink(c.text) && c.text.trim().length >= 3 && c.text.length <= 220;
}
export function highlights(comments: Comment[], storyTerms: string[] = [], n = 3): Comment[] {
  return comments.filter(eligibleForHighlight).map(c => ({ c, s: highlightScore(c, storyTerms) }))
    .sort((x, y) => y.s - x.s || y.c.likes - x.c.likes || x.c.ts - y.c.ts).slice(0, n).map(x => x.c);
}
