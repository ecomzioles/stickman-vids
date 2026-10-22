import React from 'react';
import { camAt, shake } from '../motion/motion.ts';

/** Wraps a scene stage: cinematic drift/push/pan from CAMS plus decaying shake after hits. */
export const Camera: React.FC<{ name: string; local: number; dur: number; shakeFrames?: number[]; shakeAmp?: number; seed?: number; children: React.ReactNode; extraScale?: number; handheld?: number }> = ({ name, local, dur, shakeFrames = [], shakeAmp = 14, seed = 0, children, extraScale = 1, handheld = 0 }) => {
  const c = camAt(name, local, dur);
  // slow 'operator' drift: layered sines, never repeating within a scene
  const t = local + seed;
  let sx = handheld * (Math.sin(t / 37) * 0.6 + Math.sin(t / 13.3) * 0.25), sy = handheld * (Math.sin(t / 43 + 1.3) * 0.6 + Math.sin(t / 17.9) * 0.2), sr = handheld * 0.02 * Math.sin(t / 51);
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
