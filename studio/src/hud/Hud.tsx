import React from 'react';
import { interpolate, useCurrentFrame } from 'remotion';
import { C, FONT, LAYOUT } from '../design/tokens.ts';
import { lookOf } from '../design/looks.ts';
import type { Timeline } from '../timing/timeline.ts';

export const Hud: React.FC<{ tl: Timeline }> = ({ tl }) => {
  const frame = useCurrentFrame();
  const si = Math.max(0, tl.scenes.findIndex(s => frame >= s.from && frame < s.from + s.dur));
  const inPoll = frame >= tl.poll.from && frame < tl.teaser.from, inTeaser = frame >= tl.teaser.from;
  const vis = (i: number) => (i < 0 ? 1 : tl.scenes[i]?.hud ? 1 : 0);
  const cur = inTeaser ? 0 : inPoll ? 1 : vis(si);
  const prev = inTeaser ? 1 : inPoll ? vis(tl.scenes.length - 1) : vis(si - 1);
  const sc = tl.scenes[si];
  const local = inTeaser ? frame - tl.teaser.from : inPoll ? frame - tl.poll.from : frame - sc.from;
  const opacity = interpolate(local, [0, 5], [prev, cur], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
    * interpolate(frame, [0, 12], [0.35, 1], { extrapolateRight: 'clamp' });
  if (opacity <= 0.001) return null;
  const clock = inPoll || inTeaser ? tl.scenes[tl.scenes.length - 1].clock : sc.clock;
  const punch = [...tl.cues].reverse().find(c => c.kind === 'clockPunch' && c.frame <= frame && frame - c.frame < 14);
  const pf = punch ? frame - punch.frame : 99;
  const scale = punch ? interpolate(pf, [0, 4, 10], [1, 1.25, 1], { extrapolateRight: 'clamp' }) : 1;
  const flash = punch && (punch.args as any).flash ? interpolate(pf, [0, 2, 8, 13], [0, 0.85, 0.85, 0], { extrapolateRight: 'clamp' }) : 0;
  const [h, m] = clock.split(':');
  const red = lookOf(tl.series.style).hud;
  const dot = 0.55 + 0.45 * Math.abs(Math.sin(frame / 20));
  return (
    <div style={{ position: 'absolute', left: LAYOUT.hud.x, top: LAYOUT.hud.top, opacity, fontFamily: FONT.mono, color: C.white, textShadow: '0 2px 12px rgba(0,0,0,0.6)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontWeight: 600, fontSize: 26, letterSpacing: '0.14em', color: red }}>
        <span style={{ width: 14, height: 14, borderRadius: 14, background: red, opacity: dot, boxShadow: `0 0 12px ${red}` }} />NIGHT {tl.series.night}
      </div>
      <div style={{ position: 'relative', marginTop: 4, transform: `scale(${scale})`, transformOrigin: 'left center', display: 'inline-block' }}>
        <div style={{ position: 'absolute', inset: '8px -14px 4px -14px', borderRadius: 8, background: red, opacity: flash }} />
        <span style={{ position: 'relative', fontWeight: 600, fontSize: 100, letterSpacing: '0.02em', fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>{h}:{m}</span>
        <span style={{ position: 'relative', fontWeight: 600, fontSize: 26, marginLeft: 8 }}>AM</span>
      </div>
      <div style={{ fontWeight: 500, fontSize: 20, letterSpacing: '0.16em', color: C.hudGrey, marginTop: 4 }}>{tl.series.unit}</div>
    </div>
  );
};
