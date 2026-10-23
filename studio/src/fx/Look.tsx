import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { W, H, FONT } from '../design/tokens.ts';
import { gradeFilter, type Look } from '../design/looks.ts';
import { hashNoise } from '../motion/motion.ts';
import type { Timeline } from '../timing/timeline.ts';

/** Wraps the scene layers and re-grades them with the look's tritone map (no-op for ungraded looks). */
export const Graded: React.FC<{ look: Look; children: React.ReactNode }> = ({ look, children }) => {
  const g = look.grade;
  if (!g) return <>{children}</>;
  const f = gradeFilter(g);
  const id = `grade-${look.name}`;
  return (
    <AbsoluteFill>
      <svg width={0} height={0} style={{ position: 'absolute' }} aria-hidden>
        <filter id={id} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feColorMatrix type="matrix" values={f.matrix} />
          <feComponentTransfer>
            <feFuncR type="table" tableValues={f.tables[0]} />
            <feFuncG type="table" tableValues={f.tables[1]} />
            <feFuncB type="table" tableValues={f.tables[2]} />
          </feComponentTransfer>
        </filter>
      </svg>
      <AbsoluteFill style={{ filter: `url(#${id})` }}>{children}</AbsoluteFill>
    </AbsoluteFill>
  );
};

const Scanlines: React.FC<{ opacity: number; gap?: number }> = ({ opacity, gap = 6 }) => (
  <AbsoluteFill style={{ pointerEvents: 'none', opacity, background: `repeating-linear-gradient(180deg, rgba(0,0,0,0.9) 0px, rgba(0,0,0,0.9) 2px, rgba(0,0,0,0) 2px, rgba(0,0,0,0) ${gap}px)` }} />
);

const Stamp: React.FC<{ children: React.ReactNode; color: string }> = ({ children, color }) => (
  <div style={{ position: 'absolute', right: 0.12 * W, top: 262, fontFamily: FONT.mono, fontWeight: 600, fontSize: 30, letterSpacing: '0.14em', color, textShadow: '0 0 10px rgba(0,0,0,0.9), 0 2px 4px #000', display: 'flex', alignItems: 'center', gap: 14 }}>{children}</div>
);

/** The look's own atmosphere, above the graded scene and below every UI layer. */
export const LookOverlay: React.FC<{ look: Look; tl: Timeline }> = ({ look, tl }) => {
  const frame = useCurrentFrame();
  const curScene = tl.scenes.find(s => frame >= s.from && frame < s.from + s.dur);
  // no camera stamp over a phone screen or the poll/teaser end
  const inEnd = frame >= tl.poll.from || !!curScene?.scene.startsWith('phone.');
  switch (look.overlay) {
    case 'dust': return null;
    case 'emergency': {
      // a slow rotating alarm beacon washing in from the top corners
      const ph = (frame / 75) * Math.PI * 2;
      const a = Math.max(0, Math.sin(ph)), b = Math.max(0, Math.sin(ph + Math.PI));
      return (
        <AbsoluteFill style={{ pointerEvents: 'none' }}>
          <AbsoluteFill style={{ background: `radial-gradient(ellipse 70% 45% at 0% 0%, rgba(255,40,30,${0.28 * a}), rgba(255,40,30,0) 70%)` }} />
          <AbsoluteFill style={{ background: `radial-gradient(ellipse 70% 45% at 100% 0%, rgba(255,40,30,${0.28 * b}), rgba(255,40,30,0) 70%)` }} />
          <FilmScratches frame={frame} n={2} opacity={0.18} />
        </AbsoluteFill>
      );
    }
    case 'rain': {
      const bolt = (frame % 211) - 140; // a far lightning flash every ~7 s
      const flash = bolt >= 0 && bolt < 10 ? [0.22, 0.05, 0.3, 0.12, 0.06, 0.03, 0.02, 0.01, 0, 0][bolt] : 0;
      return (
        <AbsoluteFill style={{ pointerEvents: 'none' }}>
          <svg width={W} height={H} style={{ position: 'absolute', inset: 0 }}>
            {Array.from({ length: 90 }, (_, i) => {
              const z = 0.45 + ((hashNoise(i * 5.1) + 1) / 2) * 0.55;
              const x = ((hashNoise(i * 3.3) + 1) / 2) * (W + 300) - 100 - ((frame * 9 * z) % (W + 300));
              const y = ((((hashNoise(i * 1.7) + 1) / 2) * H + frame * 52 * z) % (H + 240)) - 120;
              return <line key={i} x1={x} y1={y} x2={x - 14 * z} y2={y + 80 * z} stroke="#FFE2B8" strokeOpacity={0.14 + 0.2 * z} strokeWidth={1.5 + 2 * z} strokeLinecap="round" />;
            })}
          </svg>
          {flash > 0 && <AbsoluteFill style={{ background: '#E8EEFF', opacity: flash }} />}
        </AbsoluteFill>
      );
    }
    case 'snow':
      return (
        <AbsoluteFill style={{ pointerEvents: 'none' }}>
          <svg width={W} height={H} style={{ position: 'absolute', inset: 0 }}>
            {Array.from({ length: 80 }, (_, i) => {
              const z = 0.35 + ((hashNoise(i * 2.9) + 1) / 2) * 0.65;
              const x = ((hashNoise(i * 4.3) + 1) / 2) * W + Math.sin(frame / (40 + i % 17) + i) * 30 * z;
              const y = ((((hashNoise(i * 1.3) + 1) / 2) * H + frame * 3.2 * z) % (H + 40)) - 20;
              return <circle key={i} cx={x} cy={y} r={2 + 5 * z * z} fill="#F2FBFF" opacity={0.25 + 0.5 * z} />;
            })}
          </svg>
          <AbsoluteFill style={{ background: 'radial-gradient(ellipse 85% 70% at 50% 48%, rgba(220,245,255,0) 62%, rgba(220,245,255,0.16) 100%)' }} />
        </AbsoluteFill>
      );
    case 'cctv': {
      const sc = tl.scenes.find(s => frame >= s.from && frame < s.from + s.dur) ?? tl.scenes[tl.scenes.length - 1];
      const sec = String(Math.floor(frame / 30) % 60).padStart(2, '0');
      const rec = Math.floor(frame / 18) % 2 === 0;
      return (
        <AbsoluteFill style={{ pointerEvents: 'none' }}>
          <Scanlines opacity={0.18} />
          <AbsoluteFill style={{ background: `rgba(160,255,190,${0.015 + 0.015 * ((hashNoise(frame) + 1) / 2)})` }} />
          {!inEnd && (
            <Stamp color="#CFFFDB">
              <span style={{ width: 16, height: 16, borderRadius: 16, background: '#FF3B30', opacity: rec ? 1 : 0.2 }} />
              {look.stamp} · {sc.clock}:{sec}
            </Stamp>
          )}
        </AbsoluteFill>
      );
    }
    case 'vhs': {
      const band = ((frame * 7) % (H + 400)) - 200;
      const jitter = frame % 97 < 3 ? hashNoise(frame) * 10 : 0;
      return (
        <AbsoluteFill style={{ pointerEvents: 'none' }}>
          <Scanlines opacity={0.22} gap={5} />
          <div style={{ position: 'absolute', left: 0, top: band, width: W, height: 90, background: 'linear-gradient(180deg, rgba(255,255,255,0), rgba(255,255,255,0.07) 45%, rgba(255,255,255,0.13) 50%, rgba(255,255,255,0.05) 60%, rgba(255,255,255,0))', transform: `translateX(${jitter}px)` }} />
          {!inEnd && <Stamp color="#FFFFFF">{look.stamp} ▶ <span style={{ opacity: 0.8 }}>SP</span></Stamp>}
        </AbsoluteFill>
      );
    }
    case 'film': {
      const flick = 0.03 + 0.05 * ((hashNoise(frame * 1.31) + 1) / 2);
      return (
        <AbsoluteFill style={{ pointerEvents: 'none' }}>
          <AbsoluteFill style={{ background: '#000', opacity: flick }} />
          <FilmScratches frame={frame} n={3} opacity={0.35} />
        </AbsoluteFill>
      );
    }
  }
};

const FilmScratches: React.FC<{ frame: number; n: number; opacity: number }> = ({ frame, n, opacity }) => {
  const seg = Math.floor(frame / 4);
  return (
    <svg width={W} height={H} style={{ position: 'absolute', inset: 0 }}>
      {Array.from({ length: n }, (_, i) => {
        if (hashNoise(seg * 7 + i * 13) < 0.1) return null;
        const x = ((hashNoise(seg * 3 + i * 11) + 1) / 2) * W;
        const y0 = ((hashNoise(seg + i) + 1) / 2) * H * 0.4;
        return <line key={i} x1={x} y1={y0} x2={x + hashNoise(seg + i * 5) * 6} y2={y0 + H * 0.6} stroke="#F4F4F4" strokeOpacity={opacity * ((hashNoise(seg * 9 + i) + 1) / 2)} strokeWidth={1.6} />;
      })}
    </svg>
  );
};
