import React from 'react';
import { useCurrentFrame } from 'remotion';
import { fitText } from '@remotion/layout-utils';
import { C, H } from '../design/tokens.ts';
import { activeToken } from '../timing/captions.ts';
import type { Timeline } from '../timing/timeline.ts';
import { FACE, TYPE, COLUMN, Y, snapType } from '../ui/system.ts';
import { resolveStyle } from '../ui/style.ts';
import { accentOwner, captionHiddenByHook } from '../ui/hook.ts';
import { wordEntrance } from './entrance.ts';
import { EASE } from '../motion/motion.ts';

const TRACK = '0.03em', WORD_GAP = 0.26, STROKE = 10;
const fitCache = new Map<string, number>();
/** Caption size: the largest step of the type scale (100 or 76, 56 as a last resort) that fits the safe column. */
function captionSize(text: string): number {
  let v = fitCache.get(text);
  if (v === undefined) {
    const fit = fitText({ text, withinWidth: COLUMN.w - 2 * STROKE, fontFamily: FACE.displayFamily, fontWeight: '400', textTransform: 'uppercase', additionalStyles: { wordSpacing: `${WORD_GAP}em`, letterSpacing: TRACK } as any }).fontSize;
    v = Math.max(TYPE.l, Math.min(TYPE.xxl, snapType(fit)));
    fitCache.set(text, v);
  }
  return v;
}

export const Captions: React.FC<{ tl: Timeline }> = ({ tl }) => {
  const frame = useCurrentFrame();
  const chunk = tl.chunks.find(c => frame >= c.fromFrame && frame < c.toFrame);
  if (!chunk || captionHiddenByHook(tl, frame)) return null;
  const { kit, accent } = resolveStyle(tl);
  const useAccent = accentOwner(tl, frame) === 'caption';
  const active = activeToken(chunk, frame);
  const words = chunk.tokens.map(t => t.text.toUpperCase());
  const size = captionSize(words.join(' '));
  const local = frame - chunk.fromFrame;
  const hasNext = tl.chunks.some(c => c.fromFrame === chunk.toFrame);
  const out = hasNext ? 1 : 1 - EASE.inQuad(Math.max(0, Math.min(1, (frame - (chunk.toFrame - 3)) / 3)));
  return (
    <div data-caption="1" style={{
      position: 'absolute', left: COLUMN.x0, width: COLUMN.w, top: Y.caption * H, transform: 'translateY(-50%)', opacity: out,
      display: 'flex', justifyContent: 'center', alignItems: 'baseline', gap: `${size * WORD_GAP}px`, fontFamily: FACE.display, fontWeight: 400, fontSize: size, lineHeight: 1,
      WebkitTextStroke: `${STROKE}px #000`, paintOrder: 'stroke fill', textShadow: '0 5px 12px rgba(0,0,0,0.55)', whiteSpace: 'nowrap', letterSpacing: TRACK,
    } as React.CSSProperties}>
      {words.map((w, i) => {
        const e = wordEntrance(kit.captionEntrance, local, i, w.length);
        const n = Math.ceil(e.reveal * w.length);
        const color = i === active && useAccent ? accent : C.white;
        return (
          <span key={i} style={{ position: 'relative', display: 'inline-block', color, opacity: e.opacity, transform: `translateY(${e.dy * size}px) scale(${e.scale})`, transformOrigin: '50% 70%' }}>
            {n >= w.length ? w : <>{w.slice(0, n)}<span style={{ opacity: 0 }}>{w.slice(n)}</span></>}
            {e.cursor && <span style={{ position: 'absolute', left: `${(n / Math.max(1, w.length)) * 100}%`, top: '8%', width: size * 0.12, height: '74%', background: color, WebkitTextStroke: '0px', boxShadow: '0 0 0 3px #000' }} />}
          </span>
        );
      })}
    </div>
  );
};
