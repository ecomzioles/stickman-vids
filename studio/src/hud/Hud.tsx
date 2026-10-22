import React from 'react';
import { useCurrentFrame } from 'remotion';
import { C, LAYOUT } from '../design/tokens.ts';
import type { Timeline } from '../timing/timeline.ts';
import { FACE, TYPE } from '../ui/system.ts';
import { resolveStyle } from '../ui/style.ts';
import { rehookAt } from '../ui/hook.ts';
import { ez, clamp01 } from '../ui/anim.ts';
import { EASE } from '../motion/motion.ts';

export const Hud: React.FC<{ tl: Timeline }> = ({ tl }) => {
  const frame = useCurrentFrame();
  const si = Math.max(0, tl.scenes.findIndex(s => frame >= s.from && frame < s.from + s.dur));
  const inPoll = frame >= tl.poll.from && frame < tl.teaser.from, inTeaser = frame >= tl.teaser.from;
  const vis = (i: number) => (i < 0 ? 1 : tl.scenes[i]?.hud ? 1 : 0);
  const cur = inTeaser ? 0 : inPoll ? 1 : vis(si);
  const prev = inTeaser ? 1 : inPoll ? vis(tl.scenes.length - 1) : vis(si - 1);
  const sc = tl.scenes[si];
  const local = inTeaser ? frame - tl.teaser.from : inPoll ? frame - tl.poll.from : frame - sc.from;
  const opacity = ez(local, 0, 6, prev, cur, EASE.inOutQuad) * ez(frame, 0, 12, 0.35, 1, EASE.outQuad);
  if (opacity <= 0.001) return null;
  const clock = inPoll || inTeaser ? tl.scenes[tl.scenes.length - 1].clock : sc.clock;
  const punch = [...tl.cues].reverse().find(c => c.kind === 'clockPunch' && c.frame <= frame && frame - c.frame < 14);
  const re = rehookAt(tl, frame);
  // a re-hook punches the clock even when the time did not change
  const pf = punch ? frame - punch.frame : re ? re.d : 99;
  const punchAmt = pf < 4 ? EASE.outCubic(pf / 4) : pf < 12 ? 1 - EASE.inOutQuad((pf - 4) / 8) : 0;
  const scale = 1 + (re && !punch ? 0.18 : 0.25) * punchAmt;
  const flashOn = punch ? !!(punch.args as { flash?: boolean }).flash : !!re;
  const flash = flashOn && pf < 14 ? (pf < 2 ? EASE.outQuad(pf / 2) : pf < 8 ? 1 : 1 - EASE.inQuad(clamp01((pf - 8) / 5))) * 0.85 : 0;
  const [h, m] = clock.split(':');
  const red = resolveStyle(tl).look.hud;
  const dot = 0.55 + 0.45 * Math.abs(Math.sin(frame / 20));
  return (
    <div style={{ position: 'absolute', left: LAYOUT.hud.x, top: LAYOUT.hud.top, opacity, fontFamily: FACE.ui, color: C.white, textShadow: '0 2px 12px rgba(0,0,0,0.6)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontWeight: 600, fontSize: TYPE.xs, letterSpacing: '0.14em', color: red }}>
        <span style={{ width: 14, height: 14, borderRadius: 14, background: red, opacity: dot, boxShadow: `0 0 12px ${red}` }} />NIGHT {tl.series.night}
      </div>
      <div style={{ position: 'relative', marginTop: 4, transform: `scale(${scale})`, transformOrigin: 'left center', display: 'inline-block' }}>
        <div style={{ position: 'absolute', inset: '8px -14px 4px -14px', borderRadius: 8, background: red, opacity: flash }} />
        <span style={{ position: 'relative', fontWeight: 600, fontSize: TYPE.xxl, letterSpacing: '0.02em', fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>{h}:{m}</span>
        <span style={{ position: 'relative', fontWeight: 600, fontSize: TYPE.xs, marginLeft: 8 }}>AM</span>
      </div>
      <div style={{ fontWeight: 500, fontSize: TYPE.xs, letterSpacing: '0.16em', color: C.hudGrey, marginTop: 4 }}>{tl.series.unit}</div>
    </div>
  );
};
