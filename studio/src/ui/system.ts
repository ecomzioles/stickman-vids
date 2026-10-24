// src/ui/system.ts -- the V2 on-screen design system (pure data + small pure helpers; no React).
// One DISPLAY face (captions, hook card, rule cards, knocks, poll, teaser, wordmark) and one UI face
// (HUD, lower thirds, labels, stamps). Inter / Permanent Marker appear only inside diegetic scene art
// (phone screens, mirror writing). Every on-screen text size comes from TYPE.
import { W, H } from '../design/tokens.ts';

export const FACE = {
  display: "'Bebas Neue', 'Oswald', Impact, sans-serif",
  displayFamily: 'Bebas Neue',
  ui: "'IBM Plex Mono', ui-monospace, monospace",
  uiFamily: 'IBM Plex Mono',
} as const;

/** Strict type scale (px at 1080 wide). Nothing on screen uses a size outside this list. */
export const TYPE = { xs: 24, s: 30, m: 40, l: 56, xl: 76, xxl: 100, h2: 132, h1: 176, mega: 240 } as const;
export type TypeStep = keyof typeof TYPE;
export const TYPE_STEPS: number[] = Object.values(TYPE).sort((a, b) => a - b);

/** Largest scale step <= px (never below the smallest step). */
export function snapType(px: number): number {
  let out = TYPE_STEPS[0];
  for (const s of TYPE_STEPS) if (s <= px + 1e-6) out = s;
  return out;
}

export const BRAND = { navy: '#070B1A', amber: '#F6A94A', paper: '#F4F1EA', name: 'HUSHFLOOR', tagline: 'Stories after midnight.' } as const;

/** Safe areas as fractions of the frame: the bottom 20 % and the right 12 % carry no important text.
 *  Text is centred in a symmetric column (12 % margins both sides) so it never enters the right band. */
export const SAFE = { top: 0.06, bottom: 0.20, right: 0.12, left: 0.12 } as const;
export const COLUMN = { x0: SAFE.left * W, x1: (1 - SAFE.right) * W, w: (1 - SAFE.left - SAFE.right) * W, cx: W / 2 } as const;
export const SAFE_BOTTOM_Y = (1 - SAFE.bottom) * H;

/** Vertical anchors (fractions of H). */
export const Y = {
  hook: 0.385, caption: 0.646, captionHook: 0.70, rule: 0.40, ruleDock: 0.245, lowerThird: 0.606,
  knock: 0.30, pollHead: 0.262, pollPills: 0.372, watermark: 0.072,
} as const;

/** Balanced line breaking: split into at most `maxLines` lines minimising the longest line
 *  (ties: the earlier break), never breaking inside a word. */
export function balanceLines(text: string, maxLines = 2, minCharsForSplit = 14): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [''];
  const joined = words.join(' ');
  if (maxLines < 2 || words.length < 2 || joined.length <= minCharsForSplit) return [joined];
  let best: string[] = [joined], bestCost = Infinity;
  const tryLines = (lines: string[]) => {
    const lens = lines.map(l => l.length);
    const cost = Math.max(...lens) * 100 + (Math.max(...lens) - Math.min(...lens));
    if (cost < bestCost) { bestCost = cost; best = lines; }
  };
  for (let i = 1; i < words.length; i++) {
    tryLines([words.slice(0, i).join(' '), words.slice(i).join(' ')]);
    if (maxLines >= 3) for (let j = i + 1; j < words.length; j++) tryLines([words.slice(0, i).join(' '), words.slice(i, j).join(' '), words.slice(j).join(' ')]);
  }
  return best;
}

/** Approximate advance width of upper-case Bebas Neue text, in em (measured average ~0.40 em per glyph). */
export function displayWidthEm(text: string, trackingEm = 0): number {
  let w = 0;
  for (const ch of text) {
    if (ch === ' ') w += 0.20;
    else if ('IJ1.,:;\'!|'.includes(ch)) w += 0.20;
    else if ('MW'.includes(ch)) w += 0.56;
    else w += 0.40;
    w += trackingEm;
  }
  return w;
}

/** Largest TYPE step whose estimated width fits `maxW` for every line (capped at `maxPx`). */
export function fitDisplay(lines: string[], maxW: number, maxPx: number, minPx: number = TYPE.xl, trackingEm = 0): number {
  const widest = Math.max(...lines.map(l => displayWidthEm(l, trackingEm)), 0.01);
  return Math.max(minPx, snapType(Math.min(maxPx, maxW / widest)));
}

/** The one colour each rule-card design is made of (QA looks for it in the centre, then the dock box).
 *  UI layers are never colour-graded, so these values reach the encoder unchanged. */
export const RULE_CARD_SIGNATURE: Record<'stamp' | 'sticky' | 'terminal' | 'plaque', string> = {
  stamp: '#F4F1EA', sticky: '#F7D44C', terminal: '#5CFF8A', plaque: '#D2AE62',
};
