import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig, random, Easing } from 'remotion';
import { lookOf } from '../design/looks.ts';
import { C, FONT, LAYOUT, SPR, W, H } from '../design/tokens.ts';
import type { Timeline } from '../timing/timeline.ts';
import { Icon } from './Icons.tsx';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

function balance(text: string): string[] {
  const w = text.split(' ');
  if (text.length <= 14 || w.length < 2) return [text];
  let best = 1, bd = 1e9;
  for (let i = 1; i < w.length; i++) { const d = Math.abs(w.slice(0, i).join(' ').length - w.slice(i).join(' ').length); if (d < bd) { bd = d; best = i; } }
  return [w.slice(0, best).join(' '), w.slice(best).join(' ')];
}

/* ------------------------------ RULE CARD ------------------------------ */
export const RuleCards: React.FC<{ tl: Timeline }> = ({ tl }) => {
  const frame = useCurrentFrame(); const { fps } = useVideoConfig();
  const cue = tl.cues.find(c => {
    if (c.kind !== 'ruleChip') return false;
    const sc = tl.scenes.find(s => s.id === c.sceneId)!;
    return frame >= c.frame && frame < sc.from + sc.dur;
  });
  if (!cue) return null;
  const local = frame - cue.frame;
  const dockAt = Number(cue.args.dockAfterFrames ?? 48);
  const inS = spring({ frame: local, fps, config: SPR.soft });
  const dock = spring({ frame: local - dockAt, fps, config: SPR.soft });
  const y = interpolate(dock, [0, 1], [LAYOUT.ruleCenterY, LAYOUT.ruleDockY]);
  const scale = interpolate(dock, [0, 1], [1, LAYOUT.ruleDockScale]) * interpolate(inS, [0, 1], [0.92, 1]);
  const slam = local < 10 ? (random(`rule-${local}`) - 0.5) * 8 * (1 - local / 10) : 0;
  const lines = balance(String(cue.args.text).toUpperCase());
  const sc = tl.scenes.find(s => s.id === cue.sceneId)!;
  const fadeOut = interpolate(frame, [sc.from + sc.dur - 4, sc.from + sc.dur], [1, 0], clamp);
  const scrim = interpolate(local, [0, 6], [0, 0.5], clamp) * (1 - dock) * fadeOut;
  return (
    <>
    <div style={{ position: 'absolute', inset: 0, background: `radial-gradient(ellipse 70% 22% at 50% ${(LAYOUT.ruleCenterY / H) * 100}%, rgba(5,7,15,${scrim}) 0%, rgba(5,7,15,${scrim * 0.6}) 55%, rgba(5,7,15,0) 100%)` }} />
    <div style={{ position: 'absolute', left: 0, right: 0, top: y, transform: `translate(${slam}px, -50%) scale(${scale})`, opacity: interpolate(local, [0, 6], [0, 1], clamp) * fadeOut, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
      <div style={{ background: lookOf(tl.series.style).hud, borderRadius: 6, padding: '6px 18px 2px', fontFamily: FONT.display, fontSize: 36, letterSpacing: '0.1em', color: lookOf(tl.series.style).name === 'ice' || lookOf(tl.series.style).name === 'toxic' ? '#04110A' : '#fff', boxShadow: `0 0 30px rgba(${lookOf(tl.series.style).teaserGlow},0.65)` }}>RULE #{String(cue.args.n)}</div>
      <div style={{ fontFamily: FONT.display, fontSize: 124, lineHeight: 0.95, color: '#E8EAF2', textAlign: 'center', maxWidth: 0.86 * W, textShadow: '0 6px 18px rgba(0,0,0,0.75), 0 0 2px #000', WebkitTextStroke: '2px rgba(0,0,0,0.4)' } as React.CSSProperties}>
        {lines.map((l, i) => <div key={i}>{l}</div>)}
      </div>
    </div>
    </>
  );
};

/* ------------------------------ KNOCK ------------------------------ */
export const KnockText: React.FC<{ tl: Timeline }> = ({ tl }) => {
  const frame = useCurrentFrame();
  const hits = tl.cues.filter(c => {
    if (c.kind !== 'knock' || frame < c.frame) return false;
    const sc = tl.scenes.find(s => s.id === c.sceneId)!;
    return frame < sc.from + sc.dur;
  });
  if (!hits.length) return null;
  return (
    <>
      {hits.map(c => {
        const i = Number(c.args.index ?? 0); const local = frame - c.frame;
        const sc = local < 5 ? interpolate(local, [0, 5], [1.6, 1], clamp) : 1;
        const glow = interpolate(local, [0, 4, 10], [0, 40, 20], clamp);
        return (
          <div key={`${c.sceneId}-${i}`} style={{ position: 'absolute', left: (0.20 + i * 0.075) * W, top: (0.30 + i * 0.062) * H, transform: `scale(${sc}) rotate(${-4 + i * 3}deg)`, transformOrigin: 'left center', opacity: interpolate(local, [0, 3], [0, 1], clamp),
            fontFamily: FONT.display, fontSize: 150, color: lookOf(tl.series.style).hud, letterSpacing: '0.02em', textShadow: `0 0 ${glow * 0.45}px rgba(${lookOf(tl.series.style).teaserGlow},0.9), 0 0 ${glow}px rgba(${lookOf(tl.series.style).teaserGlow},0.55), 0 6px 18px rgba(0,0,0,0.6)` }}>{String(c.args.text)}</div>
        );
      })}
    </>
  );
};

/* ------------------------------ LOWER THIRD ------------------------------ */
const TONE: Record<string, string> = { blue: '#8FC3FF', orange: '#F2A33C', white: '#DADFEA' };
export const LowerThirds: React.FC<{ tl: Timeline }> = ({ tl }) => {
  const frame = useCurrentFrame();
  const cue = tl.cues.find(c => { if (c.kind !== 'lowerThird') return false; const sc = tl.scenes.find(s => s.id === c.sceneId)!; return frame >= c.frame && frame < sc.from + sc.dur; });
  if (!cue) return null;
  const sc = tl.scenes.find(s => s.id === cue.sceneId)!;
  const local = frame - cue.frame;
  const end = sc.from + sc.dur;
  const op = interpolate(local, [0, 8], [0, 1], clamp) * interpolate(frame, [end - 8, end], [1, 0], clamp);
  const x = interpolate(local, [0, 8], [-40, 0], clamp);
  const tone = TONE[String(cue.args.tone)] ?? TONE.white;
  const text = String(cue.args.text).toUpperCase();
  if (cue.args.style === 'box') {
    return (
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0.20 * H, display: 'flex', justifyContent: 'center', opacity: op }}>
        <div style={{ border: `2px solid ${tone}`, borderRadius: 6, padding: '8px 20px', fontFamily: FONT.mono, fontWeight: 500, fontSize: 26, letterSpacing: '0.22em', color: tone, background: 'rgba(5,7,15,0.45)' }}>{text}</div>
      </div>
    );
  }
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: LAYOUT.lowerThirdY - 60, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 18, opacity: op, transform: `translateX(${x}px)`, fontFamily: FONT.mono, fontWeight: 600, fontSize: 28, letterSpacing: '0.2em', color: tone, textShadow: '0 2px 10px rgba(0,0,0,0.9), 0 0 2px #000' }}>
      <span style={{ width: 44, height: 2, background: tone }} /><span style={{ background: 'rgba(5,7,15,0.55)', padding: '6px 14px', borderRadius: 4 }}>{text}</span><span style={{ width: 44, height: 2, background: tone }} />
    </div>
  );
};

/* ------------------------------ POLL ------------------------------ */
export const PollCard: React.FC<{ tl: Timeline }> = ({ tl }) => {
  const frame = useCurrentFrame(); const { fps } = useVideoConfig();
  if (frame < tl.poll.from || frame >= tl.teaser.from) return null;
  const hl = frame - tl.poll.headlineFrame;
  const pill = (f: number) => spring({ frame: frame - f, fps, config: SPR.pop });
  const a = pill(tl.poll.pillAFrame), b = pill(tl.poll.pillBFrame);
  const spec = tl.poll.spec;
  const out = interpolate(frame, [tl.teaser.from - 6, tl.teaser.from], [1, 0], clamp);
  const Pill = ({ o, s }: { o: typeof spec.a; s: number }) => (
    <div style={{ width: 0.345 * W, height: 120, borderRadius: 60, background: o.color === 'blue' ? `linear-gradient(180deg,#4A86F0,${C.pollBlue})` : `linear-gradient(180deg,#F58A4E,${C.pollOrange})`, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14,
      transform: `translateY(${(1 - s) * 80}px) scale(${0.8 + 0.2 * s})`, opacity: Math.min(1, s * 1.5), boxShadow: `0 12px 40px ${o.color === 'blue' ? 'rgba(47,111,224,0.55)' : 'rgba(232,105,42,0.55)'}, inset 0 2px 0 rgba(255,255,255,0.3)` }}>
      <Icon name={o.icon} size={56} />
      <span style={{ fontFamily: FONT.display, fontSize: 60, letterSpacing: '0.02em', color: '#fff', paddingTop: 6 }}>{o.label.toUpperCase()}</span>
    </div>
  );
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: out }}>
      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(5,7,15,0.65) 0%, rgba(5,7,15,0.15) 45%, rgba(5,7,15,0) 60%)', opacity: interpolate(hl, [0, 8], [0, 1], clamp) }} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: LAYOUT.pollHeadlineY, transform: `translateY(-50%) scale(${interpolate(hl, [0, 8], [0.9, 1], clamp)})`, opacity: interpolate(hl, [0, 8], [0, 1], clamp), textAlign: 'center', fontFamily: FONT.display, fontSize: 118, color: '#fff', textShadow: '0 6px 24px rgba(0,0,0,0.8)' }}>{spec.question.toUpperCase()}</div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: LAYOUT.pollPillsY, display: 'flex', justifyContent: 'center', gap: 0.04 * W }}>
        <Pill o={spec.a} s={a} /><Pill o={spec.b} s={b} />
      </div>
    </div>
  );
};

/* ------------------------------ TEASER ------------------------------ */
export const TeaserCard: React.FC<{ tl: Timeline }> = ({ tl }) => {
  const frame = useCurrentFrame();
  if (frame < tl.teaser.from) return null;
  const local = frame - tl.teaser.from;
  const look = lookOf(tl.series.style);
  const dim = interpolate(local, [0, 12], [0, 0.85], clamp);
  const item = (delay: number) => ({ opacity: interpolate(local, [delay, delay + 10], [0, 1], clamp), transform: `translateY(${interpolate(local, [delay, delay + 10], [24, 0], clamp)}px)` });
  const breathe = 0.85 + 0.15 * (0.5 + 0.5 * Math.sin((local / 60) * Math.PI * 2));
  const n = tl.teaser.nextNight;
  const done = tl.teaser.complete;
  // headline letters settle in one by one (tracking closes from wide to tight)
  const track = interpolate(local, [6, 26], [0.3, 0.02], { ...clamp, easing: Easing.out(Easing.cubic) });
  const head = done ? 'THE END' : `NIGHT ${n}`;
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <div style={{ position: 'absolute', inset: 0, background: '#000', opacity: dim }} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0.345 * H, textAlign: 'center', fontFamily: FONT.mono, fontWeight: 500, fontSize: 38, letterSpacing: '0.35em', color: '#E6E8F0', ...item(0) }}>{done ? `${tl.teaser.tag} · COMPLETE` : `FROM: ${tl.teaser.tag}`}</div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0.44 * H, transform: `translateY(-50%) ${item(6).transform}`, opacity: item(6).opacity, textAlign: 'center', fontFamily: FONT.display, fontSize: done ? 230 : 250, letterSpacing: `${track}em`, lineHeight: 1, color: look.teaser, textShadow: `0 0 24px rgba(${look.teaserGlow},${0.7 * breathe}), 0 0 70px rgba(${look.teaserGlow},${0.35 * breathe})` }}>{head}</div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0.515 * H, textAlign: 'center', fontFamily: FONT.mono, fontWeight: 500, fontSize: 34, letterSpacing: '0.2em', color: '#D9DCE8', ...item(12) }}>{done ? 'A NEW STORY STARTS TOMORROW' : tl.teaser.nextTime}</div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0.555 * H, display: 'flex', justifyContent: 'center', ...item(18) }}>
        <div style={{ border: '2px solid #fff', borderRadius: 999, padding: '16px 44px 10px', fontFamily: FONT.display, fontSize: 40, letterSpacing: '0.12em', color: '#fff' }}>{done ? 'FOLLOW FOR THE NEXT ONE' : `FOLLOW FOR NIGHT ${n}`}</div>
      </div>
    </div>
  );
};

export const PlaceholderBadge: React.FC = () => (
  <div style={{ position: 'absolute', left: 40, bottom: 60, padding: '8px 16px', background: 'rgba(224,70,60,0.9)', color: '#fff', fontFamily: FONT.mono, fontWeight: 600, fontSize: 24, letterSpacing: '0.12em', borderRadius: 6 }}>PLACEHOLDER VOICE</div>
);

export const DebugOverlay: React.FC<{ tl: Timeline }> = ({ tl }) => {
  const frame = useCurrentFrame();
  const sc = tl.scenes.find(s => frame >= s.from && frame < s.from + s.dur);
  const s = LAYOUT.safe;
  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      <div style={{ position: 'absolute', left: s.left, top: s.top, right: s.right, bottom: s.bottom, border: '3px dashed red' }} />
      <div style={{ position: 'absolute', left: (W - LAYOUT.captionMaxW) / 2, width: LAYOUT.captionMaxW, top: LAYOUT.captionY - 50, height: 100, border: '3px solid cyan' }} />
      <div style={{ position: 'absolute', left: 50, top: 170, width: 420, height: 190, border: '3px solid lime' }} />
      {[1, 2].map(i => <div key={i} style={{ position: 'absolute', left: (W * i) / 3, top: 0, bottom: 0, width: 1, background: 'rgba(255,255,255,0.3)' }} />)}
      {[1, 2].map(i => <div key={i} style={{ position: 'absolute', top: (H * i) / 3, left: 0, right: 0, height: 1, background: 'rgba(255,255,255,0.3)' }} />)}
      <div style={{ position: 'absolute', right: 20, top: 20, color: '#fff', fontFamily: FONT.mono, fontSize: 24, background: 'rgba(0,0,0,0.6)', padding: 8 }}>{sc?.id ?? (frame >= tl.teaser.from ? 'teaser' : 'poll')} · f{frame}</div>
    </div>
  );
};
