// Small text helpers shared by the classifier, the seed validator and the reply guard. Deterministic, no deps.

/** Lowercase, strip accents/punctuation, collapse whitespace. Keeps digits and apostrophes inside words. */
export function normalise(s: string): string {
  return s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[’‘`]/g, "'").replace(/[^\p{L}\p{N}'%\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}
export const tokens = (s: string) => normalise(s).split(' ').filter(Boolean);

export const STOPWORDS = new Set(('a an the and or but if so of to in on at by for with from is are was were be been am i you he she it we they me my your our their this that these those ' +
  'do does did not no yes just very really too also than then there here what who why how when where which will would can could should ' +
  "i'm you're it's that's im its dont don't u ur lol ok oh").split(' '));
export const contentTokens = (s: string) => tokens(s).filter(t => !STOPWORDS.has(t) && t.length > 1);

export function jaccard<T>(a: Set<T>, b: Set<T>): number {
  if (!a.size && !b.size) return 0;
  let inter = 0; for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}
export const tokenJaccard = (a: string, b: string) => jaccard(new Set(tokens(a)), new Set(tokens(b)));
export function wordNgrams(s: string, n = 3): Set<string> {
  const t = tokens(s); const out = new Set<string>();
  for (let i = 0; i + n <= t.length; i++) out.add(t.slice(i, i + n).join(' '));
  return out;
}
export const trigramJaccard = (a: string, b: string) => jaccard(wordNgrams(a), wordNgrams(b));
/** Similarity used by the reply guard: the larger of token Jaccard and word-trigram Jaccard. */
export const similarity = (a: string, b: string) => Math.max(tokenJaccard(a, b), trigramJaccard(a, b));

/** URLs, bare domains, @-less handles with a TLD, "dot com" spellings. */
const LINK_RE = /(https?:\/\/|www\.|\b[a-z0-9-]{2,}\s?(?:\.|\(dot\)|\sdot\s)\s?(?:com|net|org|io|gg|tv|ly|me|co|be|app|xyz|link|shop|site|info|us|uk)\b|\b(?:bit\.ly|t\.me|youtu\.be|linktr\.ee)\b)/i;
export const hasLink = (s: string) => LINK_RE.test(s);

const EMOJI_RE = /\p{Extended_Pictographic}/gu;
export const emojiCount = (s: string) => (s.match(EMOJI_RE) ?? []).length;

export function sentences(s: string): string[] {
  return s.replace(/\.{3}|…/g, '…').split(/(?<=[.!?…])\s+/).map(x => x.trim()).filter(x => /[\p{L}\p{N}]/u.test(x));
}

/** FNV-1a 32-bit hash: stable seed from a string. */
export function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
/** mulberry32 PRNG in [0, 1). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const rngFor = (...parts: (string | number)[]) => rng(hash32(parts.join('|')));
export const between = (r: () => number, lo: number, hi: number) => lo + (hi - lo) * r();
