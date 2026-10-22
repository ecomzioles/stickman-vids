// src/text/spoken.ts  (dependency-free; tested)
// Turns narration text into (a) display tokens for captions and (b) spoken words for TTS/alignment.
// Inline override syntax:  {display|spoken}   e.g.  {3:07|three oh seven}

export interface DisplayTok {
  display: string;        // what the caption shows (no terminal . , ; :  but keeps ? ! …)
  tts: string;            // what the voice engine reads (original casing; numbers spelled out)
  spoken: string[];       // lowercase spoken words this token represents
  sentenceEnd: boolean;   // . ? ! …  after this token
  clauseEnd: boolean;     // , ; : after this token
  keyword: boolean;       // clock times / numbers: allowed to stand alone as a one-word chunk
}

export interface ParsedVo {
  tokens: DisplayTok[];
  spoken: string[];       // flat list of spoken words
  ttsText: string;        // text to send to the TTS engine (spoken forms, punctuation kept, breaks inserted)
}

const ONES = ['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
const TENS = ['', '', 'twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];

export function numberToWords(n: number): string[] {
  if (!Number.isInteger(n) || n < 0 || n > 9999) return [String(n)];
  if (n < 20) return [ONES[n]];
  if (n < 100) return n % 10 ? [TENS[Math.floor(n / 10)], ONES[n % 10]] : [TENS[Math.floor(n / 10)]];
  if (n < 1000) {
    const h = Math.floor(n / 100), r = n % 100;
    return [ONES[h], 'hundred', ...(r ? numberToWords(r) : [])];
  }
  const t = Math.floor(n / 1000), r = n % 1000;
  return [...numberToWords(t), 'thousand', ...(r ? numberToWords(r) : [])];
}

/** "3:07" -> three oh seven ; "3:33" -> three thirty-three ; "12:00" -> twelve o'clock ; "2:40" -> two forty */
export function timeToWords(h: number, m: number): string[] {
  const hw = numberToWords(h);
  if (m === 0) return [...hw, "o'clock"];
  if (m < 10) return [...hw, 'oh', ONES[m]];
  return [...hw, ...numberToWords(m)];
}

const SMART: [RegExp, string][] = [
  [/[‘’‛]/g, "'"], [/[“”]/g, '"'],
  [/\s*[—–]\s*/g, ', '], [/ /g, ' '], [/\.{3,}/g, '…'],
];

export function normalizeText(s: string): string {
  let t = s.normalize('NFC');
  for (const [re, rep] of SMART) t = t.replace(re, rep);
  return t.replace(/\s+/g, ' ').trim();
}

// Wrap bare times and numbers in {display|spoken} unless already inside braces.
function autoWrap(s: string): string {
  const parts = s.split(/(\{[^}]*\})/g); // keep braces groups intact
  return parts.map(p => {
    if (p.startsWith('{')) return p;
    return p.replace(/\b(\d{1,2}):(\d{2})\b|\b(\d{1,4})\b/g, (_m, h, mm, d) =>
      d !== undefined ? `{${d}|${numberToWords(+d).join(' ')}}` : `{${h}:${mm}|${timeToWords(+h, +mm).join(' ')}}`);
  }).join('');
}

function cleanSpokenWord(w: string): string {
  return w.toLowerCase().replace(/[^a-z0-9']/g, '');
}

export function parseVo(voIn: string, opts: { pauseSec?: number } = {}): ParsedVo {
  const vo = autoWrap(normalizeText(voIn));
  const re = /\{([^|}]*)\|([^}]*)\}|(\S+)/g;
  const tokens: DisplayTok[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(vo))) {
    let display: string, spokenRaw: string, trailing = '';
    if (m[1] !== undefined) {
      display = m[1].trim();
      spokenRaw = m[2].trim();
      // punctuation directly after the closing brace belongs to this token
      const after = /^[.,;:!?…]+/.exec(vo.slice(re.lastIndex));
      if (after) { trailing = after[0]; re.lastIndex += after[0].length; }
    } else {
      const w = m[3];
      const t = /[.,;:!?…]+$/.exec(w);
      trailing = t ? t[0] : '';
      display = w.slice(0, w.length - trailing.length);
      spokenRaw = display;
    }
    const spoken = spokenRaw.split(/[\s-]+/).map(cleanSpokenWord).filter(Boolean);
    if (!spoken.length) continue;
    const sentenceEnd = /[.?!…]/.test(trailing);
    const clauseEnd = !sentenceEnd && /[,;:]/.test(trailing);
    const keepP = trailing.replace(/[.,;:]/g, ''); // captions keep ? ! …
    const ttsWord = m[1] !== undefined ? spokenRaw.replace(/-/g, ' ') : display.replace(/^["']|["']$/g, '').replace(/[^A-Za-z0-9'\-]/g, '');
    tokens.push({
      tts: ttsWord || spoken.join(' '),
      display: display.replace(/^["']|["']$/g, '') + keepP,
      spoken, sentenceEnd, clauseEnd,
      keyword: /\d/.test(display),
    });
  }
  const spokenFlat = tokens.flatMap(t => t.spoken);
  // TTS text: spoken forms with original sentence punctuation so prosody is natural.
  const tts = tokens.map(t => {
    const sp = t.tts;
    const p = t.sentenceEnd ? (t.display.endsWith('?') ? '?' : t.display.endsWith('!') ? '!' : t.display.endsWith('…') ? '…' : '.') : t.clauseEnd ? ',' : '';
    return sp + p;
  }).join(' ');
  const pause = opts.pauseSec && opts.pauseSec > 0 ? ` <break time="${Math.min(3, opts.pauseSec).toFixed(1)}s" />` : '';
  return { tokens, spoken: spokenFlat, ttsText: tts + pause };
}
