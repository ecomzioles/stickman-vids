import React from 'react';
import { camAt, shake } from '../motion/motion.ts';

/** Wraps a scene stage: cinematic drift/push/pan from CAMS plus decaying shake after hits. */
export const Camera: React.FC<{ name: string; local: number; dur: number; shakeFrames?: number[]; shakeAmp?: number; seed?: number; children: React.ReactNode; extraScale?: number }> = ({ name, local, dur, shakeFrames = [], shakeAmp = 14, seed = 0, children, extraScale = 1 }) => {
  const c = camAt(name, local, dur);
  let sx = 0, sy = 0, sr = 0;
  for (const f of shakeFrames) {
    const d = local - f;
    if (d >= 0 && d < 12) { const s = shake(d, shakeAmp, 12, seed + f); sx += s.x; sy += s.y; sr += s.r; }
  }
  return (
    <div style={{ position: 'absolute', inset: 0, transformOrigin: '50% 46%', transform: `translate(${c.x + sx}px, ${c.y + sy}px) rotate(${sr}deg) scale(${c.scale * extraScale})` }}>
      {children}
    </div>
  );
};
