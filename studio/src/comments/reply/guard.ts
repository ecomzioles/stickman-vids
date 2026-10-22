// Reply guardrails (§10.4). Every reply text, whoever drafted it, passes through validateReply before it can be scheduled.
import type { Label, Platform, Safety } from '../types.ts';
import { hasLink, emojiCount, sentences, similarity, contentTokens, wordNgrams, normalise } from '../text.ts';
import { detectSafety } from '../classify/heuristic.ts';

export const MAX_REPLY_CHARS = 220;
export interface GuardCtx {
  platform: Platform; commentText: string; label: Label; safety: Safety;
  recentReplies: string[]; threshold: number;
  poll?: { a: string; b: string }; nextLabel?: string | null;
  canon?: string[]; secrets?: string[];
  /** fallback templates are generic by design: skip the "specific to the comment" check */
  allowGeneric?: boolean;
}
export interface GuardResult { ok: boolean; problems: string[] }

const PROMISE = /\b(i will|i'll|we will|we'll|i promise|we promise|i'm going to|im going to|we're going to|were going to|gonna (reveal|show|tell)|will be revealed|you'll (find out|see|learn)|stay tuned for|guarantee[ds]?|next (time|episode|night) (you'll|we'll|i'll)|tomorrow (i'll|we'll|you'll))\b/i;
const CONFIRM = /\b(you'?re (right|correct|onto (it|something))|that'?s (right|correct|exactly (it|right))|exactly|spot on|nailed it|you got it|bingo|confirmed|correct|yes,? (that'?s|it'?s|he'?s|she'?s|they'?re) |100% right|good catch)\b/i;
const DENY = /\b(you'?re wrong|that'?s wrong|not even close|nope|wrong guess|definitely not)\b/i;
const HASHTAG = /(^|\s)#\w/;

const stem = (w: string) => w.replace(/(ing|ed|es|s)$/, '');
function specific(reply: string, comment: string, poll?: { a: string; b: string }): boolean {
  const c = new Set(contentTokens(comment).map(stem));
  if (c.size < 2) return true; // nothing to be specific about ("first", "lol")
  const r = contentTokens(reply).map(stem);
  if (r.some(w => c.has(w))) return true;
  if (poll) { const opts = [poll.a, poll.b].flatMap(o => normalise(o).split(' ')).map(stem); if (r.some(w => opts.includes(w))) return true; }
  return false;
}
export function spoils(reply: string, secrets: string[], canon: string[]): string | null {
  const canonText = canon.join(' \n ');
  for (const s of secrets) {
    if (canon.some(c => similarity(c, s) > 0.8)) continue; // published since: no longer a secret
    const st = contentTokens(s); if (!st.length) continue;
    const rt = new Set(contentTokens(reply));
    const overlap = st.filter(w => rt.has(w) && !normalise(canonText).includes(w)).length / st.length;
    const tri = [...wordNgrams(s)].some(g => wordNgrams(reply).has(g));
    if (overlap >= 0.5 || tri) return s;
  }
  return null;
}

export function validateReply(text: string, ctx: GuardCtx): GuardResult {
  const p: string[] = []; const t = text.trim();
  if (ctx.safety !== 'none') p.push(`comment is on the stop-list (${ctx.safety}): never auto-replied`);
  if (['spam', 'abuse', 'self_promo'].includes(ctx.label)) p.push(`label ${ctx.label} is never answered`);
  if (!t) p.push('empty');
  if (sentences(t).length > 2) p.push('more than 2 sentences');
  if (t.length > MAX_REPLY_CHARS) p.push(`longer than ${MAX_REPLY_CHARS} characters`);
  if (hasLink(t)) p.push('contains a link');
  if (/@\w/.test(t)) p.push('mentions a handle');
  if (HASHTAG.test(t)) p.push('contains a hashtag');
  if (emojiCount(t) > 1) p.push('more than one emoji');
  if (t === t.toUpperCase() && /[A-Z]{4,}/.test(t)) p.push('all capitals');
  const promise = sentences(t).find(s => PROMISE.test(s));
  if (promise) {
    const hm = ctx.nextLabel?.match(/\d{1,2}:\d{2}/)?.[0];
    const aboutDrop = hm && promise.includes(hm) && !/\b(reveal|find out|learn|answer|explain|show you)\b/i.test(promise);
    if (!aboutDrop) p.push(`makes a promise ("${promise.slice(0, 60)}")`);
  }
  if (ctx.label === 'theory' && (CONFIRM.test(t) || DENY.test(t))) p.push('confirms or denies a theory');
  const spoiler = spoils(t, ctx.secrets ?? [], ctx.canon ?? []);
  if (spoiler) p.push(`reveals unpublished canon ("${spoiler.slice(0, 50)}")`);
  const own = detectSafety(t); if (own !== 'none') p.push(`reply touches a stop-list topic (${own})`);
  const top = ctx.recentReplies.reduce((m, r) => Math.max(m, similarity(t, r)), 0);
  if (top > ctx.threshold) p.push(`too similar to a recent reply (${top.toFixed(2)} > ${ctx.threshold})`);
  if (!ctx.allowGeneric && !specific(t, ctx.commentText, ctx.poll)) p.push('not specific to the comment');
  if (ctx.platform === 'instagram' && t.length > 300) p.push('over Instagram 300-character limit');
  return { ok: p.length === 0, problems: p };
}
