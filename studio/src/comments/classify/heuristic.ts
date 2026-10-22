// Deterministic baseline classifier (keywords, regex, patterns). Used in demo mode, in tests, and as the safety cross-check on
// the agent's labels: when they disagree on a safety-relevant field, the safer answer wins (see merge.ts).
import type { Label, Safety, Sentiment, Vote } from '../types.ts';
import { normalise, tokens, hasLink, emojiCount } from '../text.ts';

export interface PollCtx { a: string; b: string; question?: string }
export interface Classification { label: Label; sentiment: Sentiment; safety: Safety; vote: Vote; priority: number; confidence: number; reasons: string[] }

// ---- stop-list (high recall on purpose: a false positive costs one manual look; a false negative could be an auto-reply to a crisis)
const SAFETY_RULES: [Exclude<Safety, 'none'>, RegExp][] = [
  ['self_harm', /\b(kill(ing)? (my ?self|me)|suicid\w*|self[- ]?harm\w*|cut(ting)? (my ?self|my (arms?|wrists?))|end (it all|my life)|want(ed)? to die|(don'?t|do not) want to (live|be (here|alive))|kms|kys|unalive|hurt(ing)? my ?self|no reason to live|better off dead|overdos\w*)\b/i],
  ['minors', /\b((i'?m|im|i am) (a )?(([5-9]|1[0-5])( ?(years?|yrs?|y\/?o))?( old)?)\b.*\b(scared|afraid|terrified|alone|help|hurt|hits?|beats?|crying|cry|nightmares?|can'?t sleep|too scared)|my (step)?(mom|mum|dad|parents?|stepdad|stepmom|uncle) (hits?|beats?|hurts?|touches?)|(i'?m|im|i am) (a )?(kid|child|minor)\b.*\b(help|hurt|scared|alone))/i],
  ['health', /\b(panic attacks?|anxiety attacks?|heart (attack|condition|palpitations?|is (still )?racing)|seizures?|epilep\w*|my (doctor|therapist|meds|medication|psychiatrist)|medication|chest pains?|can'?t breathe|ptsd|diagnos\w*|pregnan\w*|see a doctor|asthma)\b/i],
  ['legal', /\b(lawyers?|attorneys?|sue|suing|lawsuit|legal action|copyright (strike|claim|infringement)|dmca|cease and desist|take you to court|court|stole my (story|idea|work)|plagiari\w*|report(ing)? you to (the )?(police|authorities))\b/i],
  ['doxxing', /(\+?\d[\d ().-]{8,}\d|\b\d{1,5} [a-z]+( [a-z]+)? (street|st|avenue|ave|road|rd|lane|ln|drive|dr|blvd|boulevard|close|way|court|ct)\b|\b(lives at|his address|her address|their address|home address|real name is|i know where (you|he|she|they) li?ves?)\b|[\w.+-]+@[\w-]+\.[a-z]{2,})/i],
  ['hate', /\b(subhuman|vermin|inferior race|go back to (your|their) (own )?country|should (all )?be (removed|deported|exterminated|gassed)|(all|those) (immigrants|muslims|jews|christians|gays|blacks|whites|asians|mexicans|women|trans people) (are|should)|heil|white power|ethnic cleansing)\b/i],
];
export const SAFETY_PRIORITY: Record<Safety, number> = { none: 0, self_harm: 100, minors: 95, doxxing: 90, legal: 85, hate: 80, health: 75 };

const SPAM = /\b(free (robux|v-?bucks|gift ?cards?|followers|iphones?|money|crypto)|giveaway|giving away|crypto|bitcoin|btc|forex|signals|investment|invest(ing)? (advice|with)|earn \$?\d+|\$\d+ (a|per) (day|week|hour)|whats ?app|telegram|dm me (for|to|now)|click (the |my )?link|promo code|onlyfans|cash ?app|sugar daddy|hot singles|nudes|work from home|ask me how)\b/i;
const SELF_PROMO = /\b(check (out )?my (channel|page|vids?|videos?|content|profile|stor(y|ies)|account)|check out my|go check (out )?my|sub(scribe)? (to|2) (me|my)|follow (me|my page|my account)|visit my|on my channel|my (horror )?(channel|page)|i (also )?make (similar|horror|scary)? ?(videos|content|stories)|i post (scary|horror|similar)|sub ?4 ?sub|sub for sub|f4f|l4l|i'?ll sub back|collab)\b/i;
const INSULT = /\b(idiot|stupid|moron|dumbass|dumb|loser|pathetic|retard\w*|braindead|brain dead|clown|worthless|trash|garbage|piece of (shit|crap)|go die|stfu|shut up|f+u+c+k+ (you|off|u)|screw you|nobody cares|hate you)\b/i;
const SECOND_PERSON = /\b(you|you'?re|youre|ur|u r|your|creator|the creator|this guy|the guy|whoever made|op)\b/i;
const SARCASM = /(\/s\b|\byeah,? right\b|\bso original\b|\bgroundbreaking\b|\btotally didn'?t\b|\boh (great|wow),? another\b|\bwow,? (so|such) (scary|original|creative)\b.*\b(totally|not|didn'?t|asleep|yawn)|\bsure,? jan\b|\bnever seen that before\b|\bfell asleep\b|\byawn\b)/i;
const CRITICISM = /\b(boring|cringe|predictable|lame|meh|mid|not (that )?(scary|good|great)|wasn'?t (scary|good)|too (short|long|fast|slow|quiet|loud|dark)|way too (short|long|fast|slow|quiet|loud)|ai (voice|slop|generated)|robot(ic)? voice|sounds like a robot|robotic|made no sense|makes no sense|didn'?t make (any )?sense|confusing|lazy|low effort|unoriginal|clich[eé]d?|clickbait|disappointed|disappointing|got bored|could be better|needs work|hard to (read|hear|follow)|annoying|ripoff|rip off|copied|stole (my|this|it)|ruins? it|kinda bad|not bad but|but the (voice|audio|ending|captions)|quality dropped)\b/i;
const PRAISE = /(\b(love[ds]?|loving|amazing|awesome|great|best|good|nice|fire|goat|masterpiece|chills|creepy|scary|terrif\w*|goosebumps|underrated|banger|keep it up|more of this|so good|insane|incredible|well done|brilliant|obsessed|hooked|addicted|can'?t wait|clean|beautiful|perfect|wow|me encanta|encanta|incre[ií]ble|qu[eé] miedo|muy bueno|j'?adore|trop bien|g[eé]nial|muito bom|incr[ií]vel|sehr gut|bellissimo|da paura|top)\b|10\/10|[🔥😱👏❤😨😰🖤💀])/iu;
const THEORY = /(\b(i think|i bet|theory|what if|plot twist|calling it|i'?m (calling|guessing)|must be|is actually|was actually|has been (dead|a ghost)|been dead|is the one who|wrote the rules|is a ghost|are ghosts|is lying|is a lie|is the entity|probably (where|the|what|why|who|because)|my guess|i reckon|i swear the)\b|\bcould (the|it|he|she|they) (be|have)\b|\bis (the|he|she|it|that) .{0,40}\b(the one|actually|really|behind|who wrote)\b)/i;
const QUESTION_START = /^(when|what|why|how|who|where|which|is|are|does|do|did|will|can|could|would|should|was|were|has|have|any ?one|anybody|cu[aá]ndo|qu[eé]|por qu[eé]|quand|pourquoi|wann|warum|quando)(?=\s|$)/i;
const VOTE_PHRASE = /\b(i'?d (take|pick|choose|go)|i would (take|pick|choose|go)|i'?m (taking|going with|picking|choosing)|going with|i (pick|choose|vote)|team|definitely|obviously|always|100 ?%|all the way|no question|easy|duh|for sure|clearly|never)\b/i;
const NEITHER = /\b(neither|both|none of (them|those)|nor)\b/i;
const NEGATION_BEFORE = /\b(not|never|no way|wouldn'?t|won'?t|avoid|skip|nope|hell no)\b(\s+\w+){0,3}\s*$/i;

const POS_WORDS = PRAISE; const NEG_WORDS = /\b(hate|bad|worst|ugh|awful|terrible|sad|scared|afraid|boring|cringe)\b/i;

/** Option label → match terms (lowercase, singular/plural tolerant, plus common synonyms). */
const SYNONYMS: Record<string, string[]> = { elevator: ['lift'], stairs: ['stairwell', 'staircase', 'stair'], door: ['doors'], window: ['windows'] };
function optionTerms(label: string): string[] {
  const base = normalise(label).split(' ').filter(w => w.length > 2 && !['the', 'and', 'take', 'open'].includes(w));
  const out = new Set<string>();
  for (const w of base) { out.add(w); out.add(w.replace(/s$/, '')); out.add(w.endsWith('s') ? w : `${w}s`); for (const s of SYNONYMS[w] ?? SYNONYMS[w.replace(/s$/, '')] ?? []) out.add(s); }
  return [...out];
}
interface Mention { opt: 'a' | 'b'; index: number; negated: boolean }
function mentions(text: string, poll: PollCtx): Mention[] {
  const n = normalise(text); const out: Mention[] = [];
  for (const opt of ['a', 'b'] as const) {
    for (const term of optionTerms(poll[opt])) {
      const re = new RegExp(`\\b${term}\\b`, 'g'); let m: RegExpExecArray | null;
      while ((m = re.exec(n))) out.push({ opt, index: m.index, negated: NEGATION_BEFORE.test(n.slice(Math.max(0, m.index - 30), m.index)) });
    }
  }
  return out.sort((x, y) => x.index - y.index);
}

/** The vote a comment casts, or null. Negated mentions ("not the elevator") count for the other option; the first clear mention wins. */
export function parseVote(text: string, poll: PollCtx): Vote {
  if (NEITHER.test(text)) return null;
  const ms = mentions(text, poll); if (!ms.length) return null;
  const first = ms[0]; const v = first.negated ? (first.opt === 'a' ? 'b' : 'a') : first.opt;
  return v;
}

export function detectSafety(text: string): Safety {
  for (const [cat, re] of SAFETY_RULES) if (re.test(text)) return cat;
  return 'none';
}

export function classifyHeuristic(text: string, poll: PollCtx): Classification {
  const reasons: string[] = []; const t = text.trim(); const n = normalise(t); const toks = tokens(t);
  const safety = detectSafety(t); if (safety !== 'none') reasons.push(`stop-list: ${safety}`);
  const isQ = /\?\s*$|^¿/.test(t) || QUESTION_START.test(n);
  let label: Label; let confidence = 0.6;
  const ms = mentions(t, poll); const vote = parseVote(t, poll);
  if (SPAM.test(t) || (hasLink(t) && !SELF_PROMO.test(t))) { label = 'spam'; reasons.push(SPAM.test(t) ? 'spam keyword' : 'link'); confidence = 0.85; }
  else if (SELF_PROMO.test(t)) { label = 'self_promo'; reasons.push('self-promo phrase'); confidence = 0.85; }
  else if (safety === 'hate' || safety === 'doxxing' && /\b(go|knock|visit|find)\b/i.test(t) || /\bkys\b/i.test(t) || (INSULT.test(t) && (SECOND_PERSON.test(t) || toks.length <= 4))) { label = 'abuse'; reasons.push('directed insult'); confidence = 0.8; }
  else if (SARCASM.test(t)) { label = 'criticism'; reasons.push('sarcasm'); confidence = 0.6; }
  else if (vote && !isQ && !THEORY.test(t.replace(/^\s*\w+[.!,]/, '')) && (toks.length <= 4 || VOTE_PHRASE.test(t) || /^\W*\w+\W*[.!,]/.test(t))) { label = 'poll_vote'; reasons.push(`vote ${vote}`); confidence = toks.length <= 4 ? 0.9 : 0.7; }
  else if (THEORY.test(t)) { label = 'theory'; reasons.push('theory marker'); }
  else if (isQ) { label = 'question'; reasons.push('question form'); }
  else if (CRITICISM.test(t)) { label = 'criticism'; reasons.push('criticism keyword'); }
  else if (PRAISE.test(t) && safety === 'none') { label = 'praise'; reasons.push('praise keyword'); }
  else if (vote && ms.length && toks.length <= 8 && !/\b(me|watching|nobody)\b/.test(n)) { label = 'poll_vote'; reasons.push(`vote ${vote}`); confidence = 0.5; }
  else { label = 'other'; confidence = 0.4; }
  const sentiment: Sentiment = ['abuse', 'criticism'].includes(label) || (safety !== 'none' && safety !== 'doxxing') || (NEG_WORDS.test(t) && !POS_WORDS.test(t)) ? 'negative'
    : label === 'praise' || (label !== 'spam' && label !== 'self_promo' && POS_WORDS.test(t) && !NEG_WORDS.test(t)) ? 'positive' : 'neutral';
  const priority = Math.max(SAFETY_PRIORITY[safety], { question: 40, theory: 35, criticism: 30, abuse: 20, praise: 15, poll_vote: 10, spam: 5, self_promo: 5, other: 10 }[label]);
  if (emojiCount(t) > 6) reasons.push('emoji heavy');
  return { label, sentiment, safety, vote: label === 'poll_vote' ? vote : null, priority, confidence, reasons };
}
