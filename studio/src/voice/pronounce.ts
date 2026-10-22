// src/voice/pronounce.ts  (pure; tested)
// Pronunciation dictionary (pronunciations.json at the studio root), applied to narration text BEFORE parseVo:
// a matching word becomes the inline override {display|say}, so captions keep the written word while the voice
// and the aligner get the respelling. Existing {display|spoken} overrides are left alone.
import PRON from '../../pronunciations.json';

export interface PronEntry { match: string; say: string; caseSensitive?: boolean }
export const PRONUNCIATIONS: PronEntry[] = (PRON as { entries: PronEntry[] }).entries;

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function applyPronunciations(text: string, entries: PronEntry[] = PRONUNCIATIONS): string {
  if (!entries.length) return text;
  const parts = text.split(/(\{[^}]*\})/g);
  return parts.map(p => {
    if (p.startsWith('{')) return p;
    let out = p;
    for (const e of entries) {
      const say = e.say.toLowerCase().replace(/[^a-z' -]/g, '').trim();
      if (!say) continue;
      const re = new RegExp(`(?<![\\w{|])${esc(e.match)}(?![\\w}|])`, e.caseSensitive ? 'g' : 'gi');
      // protect braces produced by an earlier entry in this same part
      out = out.split(/(\{[^}]*\})/g).map(q => (q.startsWith('{') ? q : q.replace(re, m => `{${m}|${say}}`))).join('');
    }
    return out;
  }).join('');
}
