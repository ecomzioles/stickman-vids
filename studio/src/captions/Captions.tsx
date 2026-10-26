import React from 'react';
import { useCurrentFrame } from 'remotion';
import { fitText } from '@remotion/layout-utils';
import { C, H } from '../design/tokens.ts';
import { activeToken } from '../timing/captions.ts';
import type { Timeline } from '../timing/timeline.ts';
import { TYPE, COLUMN, Y } from '../ui/system.ts';
import { resolveStyle } from '../ui/style.ts';
import { captionHiddenByHook } from '../ui/hook.ts';
import { CAPTION_ACCENT_HEX } from '../design/kit.ts';
import { EASE } from '../motion/motion.ts';

// V3 captions: chunky Montserrat Black, white with a thick black outline, one keyword per chunk in the
// accent colour, and the word being spoken pops slightly larger.
const FAMILY = "'Montserrat', 'Inter', sans-serif";
const TRACK = '0.005em', WORD_GAP = 0.3, STROKE = 12;
const STOP = new Set(('A AN THE AND OR BUT SO TO OF IN ON AT BY FOR FROM WITH IS ARE WAS WERE BE BEEN IT ITS IT\'S THAT THIS THESE THOSE ' +
  'YOU YOUR YOU\'RE I ME MY WE OUR HE HIM HIS SHE HER THEY THEM THEIR THERE THEN THAN JUST NOT NO DO DOES DID HAVE HAS HAD ' +
  'WILL WOULD CAN COULD ONE UP OUT INTO OVER ABOUT AS IF WHEN WHAT WHO WHY HOW ALL ANY SOME VERY STILL BACK AGAIN DON\'T EVERY NEVER ONLY EVEN').split(' '));

const clean = (w: string) => w.replace(/[^A-Z0-9']/g, '');

/** The chunk's keyword: its longest content word (4+ letters); none when every word is filler. */
export function keywordIndex(words: string[]): number {
  let best = -1, len = 3;
  words.forEach((w, i) => { const c = clean(w); if (!STOP.has(c) && c.length > len) { best = i; len = c.length; } });
  return best;
}

const fitCache = new Map<string, number>();
function captionSize(text: string): number {
  let v = fitCache.get(text);
  if (v === undefined) {
    const fit = fitText({ text, withinWidth: COLUMN.w - 2 * STROKE, fontFamily: 'Montserrat', fontWeight: '900', textTransform: 'uppercase', additionalStyles: { wordSpacing: `${WORD_GAP}em`, letterSpacing: TRACK } as any }).fontSize;
    v = Math.round(Math.max(30, Math.min(TYPE.xl, fit * 0.97)));
    fitCache.set(text, v);
  }
  return v;
}

export const Captions: React.FC<{ tl: Timeline }> = ({ tl }) => {
  const frame = useCurrentFrame();
  const chunk = tl.chunks.find(c => frame >= c.fromFrame && frame < c.toFrame);
  if (!chunk || captionHiddenByHook(tl, frame)) return null;
  const { kit } = resolveStyle(tl);
  const accent = kit.captionAccent === 'paper' ? C.lime : CAPTION_ACCENT_HEX[kit.captionAccent];
  const active = activeToken(chunk, frame);
  const words = chunk.tokens.map(t => t.text.toUpperCase());
  const key = keywordIndex(words);
  // a line spoken by a character (not the narrator) reads in orange, like a quote
  const sv = (tl.scenes.find(x => x.id === chunk.sceneId)?.spec as { voice?: string } | undefined)?.voice;
  const quote = !!sv && sv !== 'narrator';
  const base = quote ? '#FFA53A' : C.white;
  const fitted = captionSize(words.join(' '));
  const wrap = fitted < 50;
  const size = wrap ? 54 : fitted;
  const local = frame - chunk.fromFrame;
  const hasNext = tl.chunks.some(c => c.fromFrame === chunk.toFrame);
  const out = hasNext ? 1 : 1 - EASE.inQuad(Math.max(0, Math.min(1, (frame - (chunk.toFrame - 3)) / 3)));
  // the whole chunk pops in: 0.86 -> 1.06 -> 1 over 6 frames
  const pop = local < 3 ? 0.86 + 0.2 * EASE.outCubic(local / 3) : local < 7 ? 1.06 - 0.06 * EASE.inOutQuad((local - 3) / 4) : 1;
  return (
    <div data-caption="1" style={{
      position: 'absolute', left: COLUMN.x0, width: COLUMN.w, top: Y.caption * H, transform: `translateY(-50%) scale(${pop})`, opacity: out,
      display: 'flex', justifyContent: 'center', alignItems: 'baseline', gap: `${size * WORD_GAP}px`, fontFamily: FAMILY, fontWeight: 900, fontSize: size, lineHeight: 1,
      WebkitTextStroke: `${STROKE}px #000`, paintOrder: 'stroke fill', textShadow: '0 6px 0 rgba(0,0,0,0.85), 0 10px 18px rgba(0,0,0,0.5)', whiteSpace: 'nowrap', letterSpacing: TRACK, flexWrap: wrap ? 'wrap' : 'nowrap', rowGap: wrap ? size * 0.12 : 0, alignContent: 'center',
    } as React.CSSProperties}>
      {words.map((w, i) => {
        const on = i === active;
        const wl = frame - chunk.tokens[i].startFrame;
        const lift = on && wl >= 0 && wl < 6 ? -0.07 * size * Math.sin((wl / 6) * Math.PI) : 0;
        return (
          <span key={i} style={{ display: 'inline-block', flexShrink: 0, color: i === key ? (quote ? C.white : accent) : base, transform: `translateY(${lift}px)` }}>{w}</span>
        );
      })}
    </div>
  );
};
