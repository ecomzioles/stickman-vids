// src/ui/RuleCard.tsx -- the four rule-card designs of the style kit. All use the display face for the
// rule text, slam in centred, hold, then dock small under the HUD (behaviour shared by every design).
import React from 'react';
import { spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { H } from '../design/tokens.ts';
import type { RuleCardStyle } from '../design/kit.ts';
import type { Timeline } from '../timing/timeline.ts';
import { FACE, TYPE, COLUMN, Y, RULE_CARD_SIGNATURE, balanceLines, fitDisplay } from './system.ts';
import { resolveStyle } from './style.ts';
import { accentOwner } from './hook.ts';
import { ez, clamp01 } from './anim.ts';
import { EASE, hashNoise } from '../motion/motion.ts';

const SOFT = { damping: 18, stiffness: 120, mass: 1.0 };
const DOCK_SCALE = 0.5;

interface BodyProps { n: number; lines: string[]; size: number; local: number; accent: string | null }

const AccentBar: React.FC<{ color: string | null; w?: number }> = ({ color, w = 84 }) =>
  color ? <div style={{ width: w, height: 6, borderRadius: 3, background: color, marginTop: 10 }} /> : <div style={{ height: 16 }} />;

const Stamp: React.FC<BodyProps> = ({ n, lines, size, accent }) => (
  <div style={{ transform: 'rotate(-3deg)', background: RULE_CARD_SIGNATURE.stamp, padding: '26px 40px 22px', borderRadius: 6, boxShadow: '0 16px 40px rgba(0,0,0,0.55), 0 2px 0 rgba(0,0,0,0.25)' }}>
    <div style={{ border: '7px solid #C8281F', outline: '3px solid #C8281F', outlineOffset: 6, padding: '14px 34px 8px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <div style={{ fontFamily: FACE.ui, fontWeight: 600, fontSize: TYPE.s, letterSpacing: '0.32em', color: '#C8281F' }}>RULE Nº {n}</div>
      <AccentBar color={accent} />
      <div style={{ fontFamily: FACE.display, fontSize: size, lineHeight: 0.94, color: '#B8231B', textAlign: 'center', letterSpacing: '0.02em', marginTop: 6 }}>
        {lines.map((l, i) => <div key={i}>{l}</div>)}
      </div>
    </div>
  </div>
);

const Sticky: React.FC<BodyProps> = ({ n, lines, size, accent }) => (
  <div style={{ position: 'relative', transform: 'rotate(2.5deg)' }}>
    <div style={{ position: 'absolute', left: '50%', top: -26, width: 210, height: 52, transform: 'translateX(-50%) rotate(-4deg)', background: 'rgba(236,232,220,0.78)', boxShadow: '0 2px 6px rgba(0,0,0,0.25)' }} />
    <div style={{ background: RULE_CARD_SIGNATURE.sticky, padding: '40px 46px 44px', borderRadius: '4px 4px 30px 4px', boxShadow: '0 22px 44px rgba(0,0,0,0.5), inset 0 -18px 30px rgba(160,120,0,0.18)', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', minWidth: 420 }}>
      <div style={{ fontFamily: FACE.ui, fontWeight: 600, fontSize: TYPE.s, letterSpacing: '0.18em', color: '#3A2E05' }}>RULE {n}</div>
      <AccentBar color={accent} />
      <div style={{ fontFamily: FACE.display, fontSize: size, lineHeight: 0.96, color: '#17130A', letterSpacing: '0.01em', marginTop: 6 }}>
        {lines.map((l, i) => <div key={i}>{l}</div>)}
      </div>
    </div>
  </div>
);

const Terminal: React.FC<BodyProps> = ({ n, lines, size, local, accent }) => {
  const total = lines.reduce((a, l) => a + l.length, 0);
  const shown = Math.ceil(EASE.outQuad(clamp01((local - 2) / 12)) * total);
  let left = shown;
  // the cursor sits on the line being typed (the last line once typing is done)
  let acc = 0, cursorLine = lines.length - 1;
  for (let i = 0; i < lines.length; i++) { if (shown < acc + lines[i].length) { cursorLine = i; break; } acc += lines[i].length; }
  const cursorOn = Math.floor(local / 8) % 2 === 0;
  const g = RULE_CARD_SIGNATURE.terminal;
  return (
    <div style={{ position: 'relative', background: '#040A06', border: `3px solid ${g}`, borderRadius: 10, padding: '24px 40px 30px', boxShadow: `0 0 0 6px rgba(4,10,6,0.85), 0 0 46px rgba(92,255,138,0.28), 0 20px 40px rgba(0,0,0,0.6)`, minWidth: 520 }}>
      <div style={{ position: 'absolute', inset: 0, borderRadius: 10, background: 'repeating-linear-gradient(180deg, rgba(92,255,138,0.05) 0px, rgba(92,255,138,0.05) 2px, rgba(0,0,0,0) 2px, rgba(0,0,0,0) 6px)' }} />
      <div style={{ fontFamily: FACE.ui, fontWeight: 600, fontSize: TYPE.s, letterSpacing: '0.08em', color: g }}>{`> RULE_${String(n).padStart(2, '0')}.TXT`}</div>
      <AccentBar color={accent} w={120} />
      <div style={{ fontFamily: FACE.display, fontSize: size, lineHeight: 0.98, color: g, letterSpacing: '0.03em', marginTop: 4, textShadow: '0 0 14px rgba(92,255,138,0.45)' }}>
        {lines.map((l, i) => {
          const k = Math.max(0, Math.min(l.length, left)); left -= l.length;
          const here = i === cursorLine;
          return (
            <div key={i}>
              <span style={{ position: 'relative' }}>{l.slice(0, k)}{here && <span style={{ position: 'absolute', left: '100%', marginLeft: size * 0.06, top: '6%', width: size * 0.4, height: '80%', background: g, opacity: cursorOn ? 0.95 : 0.2 }} />}</span>
              <span style={{ opacity: 0 }}>{l.slice(k)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const Plaque: React.FC<BodyProps> = ({ n, lines, size, accent }) => {
  const screw = (pos: React.CSSProperties) => (
    <div style={{ position: 'absolute', width: 26, height: 26, borderRadius: 13, background: 'radial-gradient(circle at 35% 35%, #F3DFA8, #8C6A2C 70%)', boxShadow: 'inset 0 0 0 2px rgba(60,40,10,0.5)', ...pos }}>
      <div style={{ position: 'absolute', left: 4, right: 4, top: 11, height: 4, background: '#5A4218', transform: 'rotate(35deg)' }} />
    </div>
  );
  return (
    <div style={{ position: 'relative', background: '#8C6A2C', padding: 10, borderRadius: 18, boxShadow: '0 22px 46px rgba(0,0,0,0.6)' }}>
      <div style={{ position: 'relative', background: RULE_CARD_SIGNATURE.plaque, borderRadius: 12, padding: '30px 70px 34px', boxShadow: 'inset 0 3px 0 rgba(255,240,200,0.6), inset 0 -4px 0 rgba(90,60,15,0.45)', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        {screw({ left: 16, top: 16 })}{screw({ right: 16, top: 16 })}{screw({ left: 16, bottom: 16 })}{screw({ right: 16, bottom: 16 })}
        <div style={{ fontFamily: FACE.ui, fontWeight: 600, fontSize: TYPE.s, letterSpacing: '0.34em', color: '#4A3410', textShadow: '0 1px 0 rgba(255,236,190,0.7)' }}>RULE {n}</div>
        <AccentBar color={accent} />
        <div style={{ fontFamily: FACE.display, fontSize: size, lineHeight: 0.95, color: '#2E2008', textAlign: 'center', letterSpacing: '0.04em', marginTop: 6, textShadow: '0 2px 0 rgba(255,236,190,0.55), 0 -1px 0 rgba(40,25,5,0.6)' }}>
          {lines.map((l, i) => <div key={i}>{l}</div>)}
        </div>
      </div>
    </div>
  );
};

/** V3 (the reference look): a red "RULE #n" tag over big white condensed text with a red underline. */
const Badge: React.FC<BodyProps> = ({ n, lines, size, local }) => {
  const bar = EASE.outCubic(clamp01((local - 4) / 8));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <div style={{ background: '#E0322B', padding: '8px 26px 6px', borderRadius: 4, fontFamily: "'Montserrat', sans-serif", fontWeight: 900, fontSize: TYPE.m + 4, letterSpacing: '0.02em', color: '#FFFFFF', boxShadow: '0 6px 0 rgba(0,0,0,0.35)', transform: 'rotate(-2deg)' }}>RULE #{n}</div>
      <div style={{ fontFamily: FACE.display, fontSize: size, lineHeight: 0.92, color: '#FFFFFF', textAlign: 'center', letterSpacing: '0.01em', marginTop: 14, WebkitTextStroke: '6px #000', paintOrder: 'stroke fill', textShadow: '0 7px 0 rgba(0,0,0,0.8)' } as React.CSSProperties}>
        {lines.map((l, i) => <div key={i}>{l}</div>)}
      </div>
      <div style={{ width: `${86 * bar}%`, height: 9, background: '#E0322B', borderRadius: 2, marginTop: 8, boxShadow: '0 4px 0 rgba(0,0,0,0.5)' }} />
    </div>
  );
};

const DESIGNS: Record<RuleCardStyle, React.FC<BodyProps>> = { stamp: Stamp, sticky: Sticky, terminal: Terminal, plaque: Plaque };
/** Inner text width each design leaves inside the safe column (padding + borders). */
const INNER_W: Record<RuleCardStyle | 'badge', number> = { badge: COLUMN.w - 20, stamp: COLUMN.w - 170, sticky: COLUMN.w - 110, terminal: COLUMN.w - 100, plaque: COLUMN.w - 180 };

export const RuleCards: React.FC<{ tl: Timeline }> = ({ tl }) => {
  const frame = useCurrentFrame(); const { fps } = useVideoConfig();
  const cue = tl.cues.find(c => {
    if (c.kind !== 'ruleChip') return false;
    const sc = tl.scenes.find(s => s.id === c.sceneId)!;
    return frame >= c.frame && frame < sc.from + sc.dur;
  });
  if (!cue) return null;
  const { kit, accent } = resolveStyle(tl);
  void kit;
  const design = 'badge' as const;
  const local = frame - cue.frame;
  const dockAt = Number(cue.args.dockAfterFrames ?? 48);
  const sc = tl.scenes.find(s => s.id === cue.sceneId)!;
  const inS = spring({ frame: local, fps, config: { damping: 11, stiffness: 240, mass: 0.8 } });
  const dock = spring({ frame: local - dockAt, fps, config: SOFT });
  const y = Y.rule * H + (Y.ruleDock * H - Y.rule * H) * dock;
  // slam: comes in big and settles with a small overshoot; a 2-frame anticipation pull back first
  const antic = local < 2 ? 1 + 0.03 * EASE.outQuad(local / 2) : 1;
  const slamScale = local < 2 ? antic * 1.32 : 1.32 + (1 - 1.32) * inS;
  const scale = slamScale * (1 + (DOCK_SCALE - 1) * dock);
  const jit = local >= 2 && local < 10 ? hashNoise(local * 3.1 + cue.frame) * 7 * (1 - (local - 2) / 8) : 0;
  const end = sc.from + sc.dur;
  const fadeOut = 1 - EASE.inQuad(clamp01((frame - (end - 5)) / 5));
  const opacity = ez(local, 0, 3, 0.35, 1, EASE.outQuad) * fadeOut;
  const scrim = ez(local, 0, 6, 0, 0.55) * (1 - dock) * fadeOut;
  const lines = balanceLines(String(cue.args.text).toUpperCase(), 2, 12);
  const size = fitDisplay(lines, INNER_W[design], TYPE.h2 + 12, TYPE.xl, 0.01);
  const Body = Badge;
  const owner = accentOwner(tl, frame) === 'rule';
  return (
    <>
      <div style={{ position: 'absolute', inset: 0, background: `radial-gradient(ellipse 72% 24% at 50% ${Y.rule * 100}%, rgba(5,7,15,${scrim}) 0%, rgba(5,7,15,${scrim * 0.6}) 55%, rgba(5,7,15,0) 100%)` }} />
      <div data-rulecard={design} style={{ position: 'absolute', left: COLUMN.x0, width: COLUMN.w, top: y, transform: `translate(${jit}px, -50%) scale(${scale})`, opacity, display: 'flex', justifyContent: 'center' }}>
        <Body n={Number(cue.args.n)} lines={lines} size={size} local={local} accent={owner ? accent : null} />
      </div>
    </>
  );
};
