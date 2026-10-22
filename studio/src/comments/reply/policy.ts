// Per-label policy (§10.4) + safe fallback templates + Needs-me suggestions.
import type { Comment, CommentSettings, Label, Platform, Safety } from '../types.ts';
import type { Capabilities } from '../adapters/contract.ts';
import { rngFor } from '../text.ts';
import { validateReply, type GuardCtx } from './guard.ts';

export type Moderation = 'hide' | 'spam' | null;
export interface Decision { reply: boolean; moderation: Moderation; needsMe: boolean; status: Comment['status']; why: string }

export function decide(c: Comment, s: CommentSettings, caps: Capabilities): Decision {
  const label = c.label ?? 'other'; const safety = c.safety ?? 'none';
  let moderation: Moderation = null;
  if (label === 'spam') moderation = caps.markSpam.available ? 'spam' : caps.hide.available ? 'hide' : null;
  else if (label === 'abuse' || label === 'self_promo' || safety === 'doxxing' || safety === 'hate') moderation = caps.hide.available ? 'hide' : null;
  if (safety !== 'none') return { reply: false, moderation, needsMe: true, status: 'needs_me', why: `stop-list ${safety}: owner decides${moderation ? `, ${moderation} now` : ''}` };
  if (moderation) return { reply: false, moderation, needsMe: false, status: moderation === 'spam' ? 'spam' : 'hidden', why: `${label}: ${moderation}, never answered` };
  if (['spam', 'abuse', 'self_promo'].includes(label)) return { reply: false, moderation: null, needsMe: true, status: 'needs_me', why: `${label} but ${c.platform} cannot hide: owner decides` };
  const auto = s.autoReplies[c.platform as Platform];
  if (!caps.reply.available) return { reply: false, moderation: null, needsMe: false, status: 'ignored', why: `${c.platform} replies not available` };
  if (!auto?.on) return { reply: false, moderation: null, needsMe: false, status: 'ignored', why: `auto-replies off for ${c.platform}` };
  if (label === 'criticism' && s.criticismMode === 'ignore') return { reply: false, moderation: null, needsMe: false, status: 'ignored', why: 'criticism mode: ignore' };
  const toggles = auto.labels as Record<string, boolean>;
  if (!toggles[label]) return { reply: false, moderation: null, needsMe: false, status: 'ignored', why: `auto-replies off for label ${label}` };
  return { reply: true, moderation: null, needsMe: false, status: 'queued', why: `${label}: auto-reply` };
}

/** Per-label stance the drafter must take (also given to the agent). */
export const LABEL_POLICY: Record<Label, string> = {
  poll_vote: 'Acknowledge their pick by name; hint that votes decide the next night. Never reveal which option is winning or safe.',
  theory: 'Intriguing and non-confirming: neither confirm nor deny; reflect one detail they noticed back with a hint of unease.',
  question: 'Answer it if the answer is public (schedule, how many nights, how to vote); otherwise tease without a promise.',
  praise: 'Thank them in-world and specifically (name the moment they liked).',
  criticism: 'Polite, brief, no defensiveness, no promise of changes; thank them for the specific note.',
  other: 'A short in-world line that fits what they said.',
  spam: 'Never answered.', abuse: 'Never answered.', self_promo: 'Never answered.',
};

const T: Record<'poll_opt' | 'poll' | 'theory' | 'question' | 'question_when' | 'praise' | 'criticism' | 'other', string[]> = {
  poll_opt: ['{OPT}. Bold. The building heard you.', '{OPT} it is, noted. The building keeps count.', 'One more for {OPT}. Every vote gets counted.', '{OPT}. Brave of you.', 'Logged: {OPT}. Choose like it matters.', '{OPT}, okay. Let us see if the others agree.'],
  poll: ['Your vote is in. The building keeps count.', 'Noted. The tally decides the next night.', 'Counted. Choose like it matters, because it does.'],
  theory: ['Interesting that you noticed that. Keep watching that detail.', 'That is one way to read it. The building is not saying.', 'Hm. Hold on to that thought for the next night.', 'Some of that is in plain sight. Some of it is not.', 'You are looking in an interesting place.', 'Write that down somewhere safe.'],
  question: ['Good question. Keep an eye on the small details, they matter here.', 'Some answers are already on screen. Some are not yet.', 'The building has not said yet. Watch the next night closely.'],
  question_when: ['{NEXT_CAP}. Same building, same rules.', 'The next night drops {NEXT}.', 'It goes up {NEXT}.'],
  praise: ['Thank you for staying up with us.', 'Glad it got under your skin. More nights are coming.', 'Thank you. The building appreciates the company.', 'That means a lot. Keep your door locked.', 'Thanks for watching this late.', 'Thank you, truly. Lights off for the next one.'],
  criticism: ['Thanks for the honest note, it helps.', 'Fair point, thank you for saying it.', 'Noted, and thank you for watching anyway.', 'Appreciate you taking the time to say that.'],
  other: ['The building heard that.', 'Stay safe tonight.', 'Same, honestly.', 'Lock the door just in case.'],
};

export interface FallbackCtx { poll?: { a: string; b: string }; nextLabel?: string | null }
export function fallbackCandidates(c: Comment, ctx: FallbackCtx): string[] {
  const label = c.label ?? 'other'; let list: string[];
  if (label === 'poll_vote') list = c.vote && ctx.poll ? T.poll_opt : T.poll;
  else if (label === 'question' && ctx.nextLabel && /\b(when|next|part ?\d|cu[aá]ndo|quand|wann)\b/i.test(c.text)) list = [...T.question_when, ...T.question];
  else list = T[label as keyof typeof T] ?? T.other;
  const opt = c.vote && ctx.poll ? (c.vote === 'a' ? ctx.poll.a : ctx.poll.b) : '';
  const optName = opt ? opt.charAt(0).toUpperCase() + opt.slice(1).toLowerCase() : '';
  const next = ctx.nextLabel ?? 'soon';
  const r = rngFor('fb', c.commentId); const start = Math.floor(r() * list.length);
  return [...list.slice(start), ...list.slice(0, start)].map(t => t.replace('{OPT}', optName).replace('{NEXT_CAP}', next.charAt(0).toUpperCase() + next.slice(1)).replace('{NEXT}', next));
}

/** First fallback template that passes the guard (generic allowed), or null. */
export function safeFallback(c: Comment, g: Omit<GuardCtx, 'allowGeneric'>, ctx: FallbackCtx): string | null {
  for (const t of fallbackCandidates(c, ctx)) if (validateReply(t, { ...g, allowGeneric: true }).ok) return t;
  return null;
}

const SAFE_SUGGESTIONS: Record<Exclude<Safety, 'none'>, string[]> = {
  self_harm: [
    'I am really glad you told us. If you might hurt yourself, please contact your local emergency number or a crisis line right now. You matter more than any story.',
    'Please reach out to someone you trust tonight, or a local crisis line. You do not have to carry this alone.',
    'Thank you for saying this out loud. Please talk to someone who can help right now: a friend, family, or a crisis line in your country.',
  ],
  minors: [
    'Please talk to a grown-up you trust right now, like a parent, teacher or relative. If you are in danger, call your local emergency number.',
    'These stories are made up and cannot hurt you. Turn the lights on and talk to an adult you trust.',
    'You did the right thing by telling someone. Please tell a trusted adult too, and call emergency services if you are not safe.',
  ],
  health: [
    'Please take a break from the video. If symptoms do not settle, check in with a doctor or local health service.',
    'Your health comes first. Step away for a bit, and talk to a medical professional if you are worried.',
    'Thanks for telling us. We cannot give medical advice, so please check with a doctor or pharmacist.',
  ],
  legal: [
    'Thanks for raising this. Please use the contact on the channel About page so we can look at it properly.',
    'We take this seriously. Please send the details through the channel About page contact.',
    'Understood. We will review it privately; the About page has the contact details.',
  ],
  doxxing: [
    'We removed this to protect everyone’s privacy. Please do not share personal details here.',
    'Personal information is not allowed in the comments, so this was hidden.',
    'Hidden for privacy. Keep it about the story, please.',
  ],
  hate: [
    'Hate has no place here; this comment was hidden.',
    'This breaks the community rules and was hidden.',
    'We do not allow attacks on anyone in these comments.',
  ],
};
export function suggestionsFor(c: Comment, ctx: FallbackCtx): string[] {
  const s = c.safety ?? 'none';
  if (s !== 'none') return SAFE_SUGGESTIONS[s];
  return fallbackCandidates(c, ctx).slice(0, 3);
}
