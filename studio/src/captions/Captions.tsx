import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { fitText } from '@remotion/layout-utils';
import { ACCENT, C, FONT, LAYOUT, SPR } from '../design/tokens.ts';
import { activeToken } from '../timing/captions.ts';
import type { Timeline } from '../timing/timeline.ts';

const fitCache = new Map<string, number>();
function fitSize(text: string): number {
  let v = fitCache.get(text);
  if (v === undefined) {
    v = fitText({ text, withinWidth: LAYOUT.captionMaxW - 40, fontFamily: 'Montserrat', fontWeight: '900', textTransform: 'uppercase', additionalStyles: { wordSpacing: '0.28em' } as any }).fontSize;
    fitCache.set(text, v);
  }
  return v;
}

export const Captions: React.FC<{ tl: Timeline }> = ({ tl }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const chunk = tl.chunks.find(c => frame >= c.fromFrame && frame < c.toFrame);
  if (!chunk) return null;
  const scene = tl.scenes.find(s => s.id === chunk.sceneId);
  const accent = ACCENT[scene?.accent ?? 'lime'];
  const active = activeToken(chunk, frame);
  const text = chunk.tokens.map(t => t.text).join(' ').toUpperCase();
  const size = Math.max(54, Math.min(LAYOUT.captionFont, fitSize(text)));
  const local = frame - chunk.fromFrame;
  const pop = spring({ frame: local, fps, config: SPR.pop, durationInFrames: 10 });
  const hasNext = tl.chunks.some(c => c.fromFrame === chunk.toFrame);
  // fade with a dip-to-black at the next scene boundary
  const op = interpolate(local, [0, 4], [0, 1], { extrapolateRight: 'clamp' })
    * (hasNext ? 1 : interpolate(frame, [chunk.toFrame - 3, chunk.toFrame], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }));
  return (
    <div data-caption="1" style={{
      position: 'absolute', left: 0, right: 0, top: LAYOUT.captionY, transform: `translateY(-50%) scale(${interpolate(pop, [0, 1], [0.86, 1])})`,
      opacity: op, display: 'flex', justifyContent: 'center', gap: `${size * 0.28}px`, fontFamily: FONT.caption, fontWeight: 900, fontSize: size, lineHeight: 1,
      WebkitTextStroke: '10px #000', paintOrder: 'stroke fill', textShadow: '0 4px 10px rgba(0,0,0,0.6)', whiteSpace: 'nowrap', letterSpacing: '0.01em',
    } as React.CSSProperties}>
      {chunk.tokens.map((t, i) => <span key={i} style={{ color: i === active ? accent : C.white }}>{t.text.toUpperCase()}</span>)}
    </div>
  );
};
