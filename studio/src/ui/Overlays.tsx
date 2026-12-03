import React from 'react';
import { spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { C, W, H } from '../design/tokens.ts';
import type { Timeline } from '../timing/timeline.ts';
import { Icon } from './Icons.tsx';
import { FACE, TYPE, COLUMN, Y, SAFE, BRAND, balanceLines, fitDisplay } from './system.ts';
import { resolveStyle } from './style.ts';
import { hookWindow, rehookAt, accentOwner } from './hook.ts';
import { ez, clamp01, envelope } from './anim.ts';
import { EASE } from '../motion/motion.ts';

export { RuleCards } from './RuleCard.tsx';

const POP = { damping: 12, stiffness: 220, mass: 0.8 };

/* ------------------------------ HOOK CARD (frame 0) ------------------------------ */
/** Index of the word that carries the accent: a number/time word if there is one, else the longest word. */
export function hookAccentWord(words: string[]): number {
  const num = words.findIndex(w => /\d/.test(w));
  if (num >= 0) return num;
  let best = 0;
  words.forEach((w, i) => { if (w.replace(/[^A-Z0-9]/gi, '').length > words[best].replace(/[^A-Z0-9]/gi, '').length) best = i; });
  return best;
}

export const HookCard: React.FC<{ tl: Timeline }> = ({ tl }) => {
  // V3 opening: the story's title, huge, with a red PART tag and underline (narration captions play below)
  const frame = useCurrentFrame();
  const win = hookWindow(tl);
  if (!win || frame >= win.end || !tl.hook) return null;
  const title = String(tl.series.title || tl.series.tag || tl.hook.screen).toUpperCase();
  const lines = balanceLines(title, 2, 11);
  const size = fitDisplay(lines, COLUMN.w - 24, TYPE.mega, TYPE.xl, 0.01);
  const pop = frame < 4 ? 1.18 - 0.18 * EASE.outBack(frame / 4) : 1 + 0.02 * EASE.inOutQuad(clamp01(frame / win.hold));
  const exit = clamp01((frame - win.hold) / (win.end - win.hold));
  const op = 1 - EASE.inCubic(exit);
  const bar = EASE.outCubic(clamp01((frame - 3) / 9));
  const part = tl.series.part ?? 1;
  return (
    <>
      <div style={{ position: 'absolute', inset: 0, opacity: op * 0.9, background: 'linear-gradient(180deg, rgba(5,7,15,0) 19.5%, rgba(5,7,15,0.55) 24%, rgba(5,7,15,0.35) 36%, rgba(5,7,15,0) 48%)' }} />
      <div data-hook="1" style={{ position: 'absolute', left: COLUMN.x0, width: COLUMN.w, top: 0.29 * H, transform: `translateY(-50%) scale(${pop})`, opacity: op, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div style={{ background: '#E0322B', color: '#fff', fontFamily: "'Montserrat', sans-serif", fontWeight: 900, fontSize: TYPE.m, padding: '6px 22px 4px', borderRadius: 4, letterSpacing: '0.04em', boxShadow: '0 5px 0 rgba(0,0,0,0.4)' }}>● PART {part}</div>
        <div style={{ textAlign: 'center', fontFamily: FACE.display, fontSize: size, lineHeight: 0.9, letterSpacing: '0.01em', color: '#FFFFFF', WebkitTextStroke: '8px #000', paintOrder: 'stroke fill', textShadow: '0 10px 0 rgba(0,0,0,0.75), 0 18px 40px rgba(0,0,0,0.6)', marginTop: 16 } as React.CSSProperties}>
          {lines.map((l, li) => <div key={li}>{l}</div>)}
        </div>
        <div style={{ width: `${70 * bar}%`, height: 12, background: '#E0322B', marginTop: 10, borderRadius: 2, boxShadow: '0 5px 0 rgba(0,0,0,0.5)' }} />
      </div>
    </>
  );
};

/* ------------------------------ RE-HOOK BEAT ------------------------------ */
/** Sound-cut style beat on scenes marked rehook:true: a 2-frame hard flash, a held frame (Episode freezes
 *  the shot for 4 frames) and thin letterbox bars that snap in and ease out. */
export const RehookFlash: React.FC<{ tl: Timeline }> = ({ tl }) => {
  const frame = useCurrentFrame();
  const r = rehookAt(tl, frame);
  if (!r) return null;
  const flash = r.d < 2 ? (r.d === 0 ? 0.62 : 0.28) : 0;
  const bars = r.d < 4 ? 1 : 1 - EASE.inOutQuad(clamp01((r.d - 4) / 9));
  const barH = 0.045 * H * bars;
  return (
    <>
      {flash > 0 && <div style={{ position: 'absolute', inset: 0, background: BRAND.paper, opacity: flash }} />}
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: barH, background: '#000' }} />
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: barH, background: '#000' }} />
    </>
  );
};

/* ------------------------------ WATERMARK ------------------------------ */
export const WATERMARK_FROM_SEC = 3;
export const Watermark: React.FC<{ tl: Timeline }> = ({ tl }) => {
  const frame = useCurrentFrame();
  const from = WATERMARK_FROM_SEC * tl.fps;
  if (frame < from || frame >= tl.teaser.from) return null;
  const op = 0.4 * ez(frame, from, from + 15, 0, 1, EASE.inOutQuad) * (1 - EASE.inQuad(clamp01((frame - (tl.teaser.from - 8)) / 8)));
  // a slow breathing glow on the dot keeps it alive without drawing the eye
  const dot = 0.75 + 0.25 * Math.sin((frame / 90) * Math.PI * 2);
  return (
    <div data-watermark="1" style={{ position: 'absolute', right: SAFE.right * W, top: Y.watermark * H, opacity: op, display: 'flex', alignItems: 'center', gap: 10, fontFamily: FACE.display, fontSize: TYPE.m, letterSpacing: '0.16em', color: BRAND.paper, textShadow: '0 2px 8px rgba(0,0,0,0.6)' }}>
      <span style={{ width: 12, height: 12, borderRadius: 2, background: BRAND.amber, opacity: dot, transform: 'rotate(45deg)' }} />
      {BRAND.name}
    </div>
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
  const { look } = resolveStyle(tl);
  return (
    <>
      {hits.map(c => {
        const i = Number(c.args.index ?? 0); const local = frame - c.frame;
        const sc = tl.scenes.find(s => s.id === c.sceneId)!;
        // lands big and settles with an 8 % overshoot, 2-frame anticipation is the hit itself (sound leads 1 frame)
        const s = local < 2 ? 1.5 - 0.1 * EASE.outQuad(local / 2) : local < 6 ? ez(local, 2, 6, 1.4, 0.94, EASE.outCubic) : ez(local, 6, 11, 0.94, 1, EASE.inOutQuad);
        const glow = ez(local, 0, 4, 0, 40, EASE.outQuad) - ez(local, 4, 12, 0, 20, EASE.inOutQuad);
        const out = 1 - EASE.inQuad(clamp01((frame - (sc.from + sc.dur - 5)) / 5));
        return (
          <div key={`${c.sceneId}-${i}`} style={{ position: 'absolute', left: (0.17 + i * 0.07) * W, top: (Y.knock + i * 0.062) * H, transform: `scale(${s}) rotate(${-4 + i * 3}deg)`, transformOrigin: 'left center', opacity: ez(local, 0, 2, 0.6, 1, EASE.outQuad) * out,
            fontFamily: FACE.display, fontSize: TYPE.h1, color: look.hud, letterSpacing: '0.02em', textShadow: `0 0 ${glow * 0.45}px rgba(${look.teaserGlow},0.9), 0 0 ${glow}px rgba(${look.teaserGlow},0.55), 0 6px 18px rgba(0,0,0,0.6)` }}>{String(c.args.text)}</div>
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
  const op = envelope(frame, cue.frame, end, 8, 8);
  const x = ez(local, 0, 10, -40, 0, EASE.outCubic);
  const tone = TONE[String(cue.args.tone)] ?? TONE.white;
  const text = String(cue.args.text).toUpperCase();
  if (cue.args.style === 'box') {
    return (
      <div style={{ position: 'absolute', left: COLUMN.x0, width: COLUMN.w, top: 0.20 * H, display: 'flex', justifyContent: 'center', opacity: op }}>
        <div style={{ border: `2px solid ${tone}`, borderRadius: 6, padding: '8px 20px', fontFamily: FACE.ui, fontWeight: 500, fontSize: TYPE.xs, letterSpacing: '0.22em', color: tone, background: 'rgba(5,7,15,0.45)', whiteSpace: 'nowrap' }}>{text}</div>
      </div>
    );
  }
  // side rules only when the label leaves room for them inside the safe column
  const lines = text.length * TYPE.s * 0.8 + 2 * 62 < COLUMN.w;
  return (
    <div style={{ position: 'absolute', left: COLUMN.x0, width: COLUMN.w, top: Y.lowerThird * H - 60, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 18, opacity: op, transform: `translateX(${x}px)`, fontFamily: FACE.ui, fontWeight: 600, fontSize: text.length * TYPE.s * 0.8 > COLUMN.w - 40 ? TYPE.xs : TYPE.s, letterSpacing: '0.2em', color: tone, textShadow: '0 2px 10px rgba(0,0,0,0.9), 0 0 2px #000', whiteSpace: 'nowrap' }}>
      {lines && <span style={{ width: 44, height: 2, background: tone }} />}<span style={{ background: 'rgba(5,7,15,0.55)', padding: '6px 14px', borderRadius: 4 }}>{text}</span>{lines && <span style={{ width: 44, height: 2, background: tone }} />}
    </div>
  );
};

/* ------------------------------ POLL ------------------------------ */
export const PollCard: React.FC<{ tl: Timeline }> = ({ tl }) => {
  const frame = useCurrentFrame(); const { fps } = useVideoConfig();
  if (frame < tl.poll.from || frame >= tl.teaser.from) return null;
  const hl = frame - tl.poll.headlineFrame;
  const pill = (f: number) => spring({ frame: frame - f, fps, config: POP });
  const a = pill(tl.poll.pillAFrame), b = pill(tl.poll.pillBFrame);
  const spec = tl.poll.spec;
  const out = 1 - EASE.inQuad(clamp01((frame - (tl.teaser.from - 6)) / 6));
  const q = spec.question.toUpperCase();
  const qLines = balanceLines(q, 2, 16);
  const qSize = fitDisplay(qLines, COLUMN.w, TYPE.h2, TYPE.xl);
  const labelSize = (label: string) => fitDisplay([label.toUpperCase()], 0.345 * W - 120, TYPE.l, TYPE.m, 0.02);
  const Pill = ({ o, s, k }: { o: typeof spec.a; s: number; k: 0 | 1 }) => {
    const col = k === 0 ? '#3BD16F' : '#FF4B3E';
    return (
      <div style={{ width: 0.345 * W, height: 112, borderRadius: 56, background: 'rgba(8,10,16,0.82)', border: `7px solid ${col}`, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12,
        transform: `translateY(${(1 - s) * 80}px) scale(${0.8 + 0.2 * s})`, opacity: Math.min(1, s * 1.5), boxShadow: `0 0 30px ${k === 0 ? 'rgba(59,209,111,0.45)' : 'rgba(255,75,62,0.45)'}, 0 10px 0 rgba(0,0,0,0.5)` }}>
        <Icon name={o.icon} size={48} />
        <span style={{ fontFamily: "'Montserrat', sans-serif", fontWeight: 900, fontSize: Math.min(46, labelSize(o.label) * 0.72), color: col, letterSpacing: '0.01em' }}>{o.label.toUpperCase()}</span>
      </div>
    );
  };
  const hlIn = ez(hl, 0, 9, 0, 1, EASE.outCubic);
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: out }}>
      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(5,7,15,0.65) 0%, rgba(5,7,15,0.15) 45%, rgba(5,7,15,0) 60%)', opacity: hlIn }} />
      <div style={{ position: 'absolute', left: COLUMN.x0, width: COLUMN.w, top: Y.pollHead * H, transform: `translateY(-50%) scale(${0.9 + 0.1 * hlIn})`, opacity: hlIn, textAlign: 'center', fontFamily: FACE.display, fontSize: qSize, lineHeight: 0.95, color: '#fff', WebkitTextStroke: '7px #000', paintOrder: 'stroke fill', textShadow: '0 8px 0 rgba(0,0,0,0.75)' } as React.CSSProperties}>
        {qLines.map((l, i) => <div key={i}>{l}</div>)}
      </div>
      {(() => { const c = ez(frame - Math.max(tl.poll.pillAFrame, tl.poll.pillBFrame), 4, 14, 0, 1, EASE.outCubic); const bob = 8 * Math.sin(frame / 5); return (
        <div style={{ position: 'absolute', left: COLUMN.x0, width: COLUMN.w, top: Y.pollPills * H + (qLines.length > 1 ? 40 : 0) + 150, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, opacity: c }}>
          <div style={{ fontFamily: "'Montserrat', sans-serif", fontWeight: 900, fontSize: TYPE.m, color: '#fff', letterSpacing: '0.04em', WebkitTextStroke: '5px #000', paintOrder: 'stroke fill' } as React.CSSProperties}>COMMENT BELOW</div>
          <div style={{ width: 64, height: 64, borderRadius: 10, background: '#E0322B', display: 'flex', alignItems: 'center', justifyContent: 'center', transform: `translateY(${bob}px)`, fontFamily: "'Montserrat', sans-serif", fontWeight: 900, fontSize: 44, color: '#fff' }}>↓</div>
        </div>
      ); })()}
      <div style={{ position: 'absolute', left: COLUMN.x0, width: COLUMN.w, top: Y.pollPills * H + (qLines.length > 1 ? 40 : 0), display: 'flex', justifyContent: 'center', gap: 0.04 * W }}>
        <Pill o={spec.a} s={a} k={0} /><Pill o={spec.b} s={b} k={1} />
      </div>
    </div>
  );
};

/* ------------------------------ TEASER + END CARD ------------------------------ */
export const TeaserCard: React.FC<{ tl: Timeline }> = ({ tl }) => {
  const frame = useCurrentFrame();
  if (frame < tl.teaser.from) return null;
  const local = frame - tl.teaser.from;
  const { look } = resolveStyle(tl);
  const dim = ez(local, 0, 12, 0, 0.88, EASE.inOutQuad);
  const item = (delay: number) => ({ opacity: ez(local, delay, delay + 10, 0, 1, EASE.outCubic), transform: `translateY(${ez(local, delay, delay + 12, 24, 0, EASE.outCubic)}px)` });
  const breathe = 0.85 + 0.15 * (0.5 + 0.5 * Math.sin((local / 60) * Math.PI * 2));
  const n = tl.teaser.nextNight;
  const done = tl.teaser.complete;
  const track = ez(local, 6, 26, 0.3, 0.02, EASE.outCubic);
  const nextPart = (tl.series.part ?? 1) + 1;
  const head = done ? 'THE END' : tl.series.arc === 'continues' || tl.series.part === 1 ? `PART ${nextPart}` : `NIGHT ${n}`;
  const RED = '#FF3B30';
  const brand = item(26);
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <div style={{ position: 'absolute', inset: 0, background: BRAND.navy, opacity: dim * 0.45 }} />
      <div style={{ position: 'absolute', left: COLUMN.x0, width: COLUMN.w, top: 0.335 * H, textAlign: 'center', fontFamily: FACE.display, fontSize: TYPE.xxl, letterSpacing: '0.01em', color: '#FFFFFF', whiteSpace: 'nowrap', ...item(0) }}>{String(tl.series.title || tl.teaser.tag).toUpperCase()}{done ? ' · THE END' : ''}</div>
      <div style={{ position: 'absolute', left: COLUMN.x0, width: COLUMN.w, top: 0.44 * H, transform: `translateY(-50%) ${item(6).transform}`, opacity: item(6).opacity, textAlign: 'center', fontFamily: FACE.display, fontSize: TYPE.mega, letterSpacing: `${track}em`, lineHeight: 1, color: RED, whiteSpace: 'nowrap', textShadow: `0 0 24px rgba(255,59,48,${0.7 * breathe}), 0 0 70px rgba(255,59,48,${0.35 * breathe})` }}>{head}</div>
      <div style={{ position: 'absolute', left: COLUMN.x0, width: COLUMN.w, top: 0.515 * H, textAlign: 'center', fontFamily: FACE.ui, fontWeight: 500, fontSize: TYPE.s, letterSpacing: '0.2em', color: '#D9DCE8', ...item(12) }}>{done ? 'NEXT STORY ON MY PROFILE' : 'ON MY PROFILE'}</div>
      <div style={{ position: 'absolute', left: COLUMN.x0, width: COLUMN.w, top: 0.555 * H, display: 'flex', justifyContent: 'center', ...item(18) }}>
        <div style={{ border: `5px solid ${RED}`, borderRadius: 999, padding: '14px 40px 12px', fontFamily: "'Montserrat', sans-serif", fontWeight: 900, fontSize: TYPE.m - 4, letterSpacing: '0.04em', color: '#FFFFFF', background: 'rgba(0,0,0,0.4)' }}>{done ? 'FOLLOW FOR THE NEXT ONE' : `FOLLOW FOR ${head}`}</div>
      </div>
      {/* end-card variant of the brand mark */}
      <div data-endcard="1" style={{ position: 'absolute', left: COLUMN.x0, width: COLUMN.w, top: 0.725 * H, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, ...brand }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, fontFamily: FACE.display, fontSize: TYPE.xl, letterSpacing: `${0.1 + 0.08 * (1 - EASE.outCubic(clamp01((local - 26) / 20)))}em`, color: BRAND.paper }}>
          <span style={{ width: 22, height: 22, background: BRAND.amber, transform: 'rotate(45deg)', boxShadow: `0 0 ${18 * breathe}px rgba(246,169,74,0.7)` }} />{BRAND.name}
        </div>
        <div style={{ width: 0.3 * W, height: 2, background: BRAND.amber, opacity: 0.8 }} />
        <div style={{ fontFamily: FACE.ui, fontWeight: 500, fontSize: TYPE.xs, letterSpacing: '0.24em', color: BRAND.amber }}>{BRAND.tagline.toUpperCase()}</div>
      </div>
    </div>
  );
};

export const PlaceholderBadge: React.FC = () => (
  <div style={{ position: 'absolute', left: SAFE.left * W, top: 0.76 * H, padding: '8px 16px', background: 'rgba(224,70,60,0.9)', color: '#fff', fontFamily: FACE.ui, fontWeight: 600, fontSize: TYPE.xs, letterSpacing: '0.12em', borderRadius: 6 }}>PLACEHOLDER VOICE</div>
);

export const DebugOverlay: React.FC<{ tl: Timeline }> = ({ tl }) => {
  const frame = useCurrentFrame();
  const sc = tl.scenes.find(s => frame >= s.from && frame < s.from + s.dur);
  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      <div style={{ position: 'absolute', left: SAFE.left * W, top: SAFE.top * H, right: SAFE.right * W, bottom: SAFE.bottom * H, border: '3px dashed red' }} />
      <div style={{ position: 'absolute', left: COLUMN.x0, width: COLUMN.w, top: Y.caption * H - 50, height: 100, border: '3px solid cyan' }} />
      <div style={{ position: 'absolute', left: 50, top: 170, width: 420, height: 190, border: '3px solid lime' }} />
      {[1, 2].map(i => <div key={i} style={{ position: 'absolute', left: (W * i) / 3, top: 0, bottom: 0, width: 1, background: 'rgba(255,255,255,0.3)' }} />)}
      {[1, 2].map(i => <div key={i} style={{ position: 'absolute', top: (H * i) / 3, left: 0, right: 0, height: 1, background: 'rgba(255,255,255,0.3)' }} />)}
      <div style={{ position: 'absolute', left: 20, top: 0.84 * H, color: '#fff', fontFamily: FACE.ui, fontSize: TYPE.xs, background: 'rgba(0,0,0,0.6)', padding: 8 }}>{sc?.id ?? (frame >= tl.teaser.from ? 'teaser' : 'poll')} · f{frame} · accent:{accentOwner(tl, frame)}</div>
    </div>
  );
};
