import React from 'react';
import { spring } from 'remotion';
import { C, FONT, SPR, W } from '../design/tokens.ts';
import { PhotoArt } from './PhotoArt.tsx';
import type { Cue } from '../timing/timeline.ts';

export const PhoneFrame: React.FC<{ x: number; y: number; w: number; h: number; rot: number; children: React.ReactNode; screenBg?: string }> = ({ x, y, w, h, rot, children, screenBg = '#000' }) => {
  const bez = 14;
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: w, height: h, transform: `rotate(${rot}deg)`, transformOrigin: '50% 70%' }}>
      <div style={{ position: 'absolute', inset: -4, borderRadius: 100, background: 'linear-gradient(140deg,#3A3E4E,#14161E 40%,#2A2D38)', boxShadow: '0 40px 90px rgba(0,0,0,0.6), 0 0 0 2px rgba(255,255,255,0.06)' }} />
      <div style={{ position: 'absolute', inset: bez, borderRadius: 82, overflow: 'hidden', background: screenBg }}>
        {children}
        <div style={{ position: 'absolute', left: '50%', top: 28, width: 0.2 * W, height: 46, marginLeft: -0.1 * W, borderRadius: 23, background: '#000', zIndex: 50 }} />
        <div style={{ position: 'absolute', inset: 0, borderRadius: 82, background: 'linear-gradient(115deg, rgba(255,255,255,0.07) 0%, rgba(255,255,255,0) 35%)', pointerEvents: 'none', zIndex: 60 }} />
      </div>
    </div>
  );
};

/* ------------------------------ LOCK SCREEN ------------------------------ */
export const LockScreen: React.FC<{ clock: string; date?: string; notif?: { from: string; text: string }; notifLocal?: number; fps: number }> = ({ clock, date = 'Friday, October 23', notif, notifLocal = -1, fps }) => {
  const s = notifLocal >= 0 ? spring({ frame: notifLocal, fps, config: SPR.soft }) : 0;
  return (
    <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg,#2E2A5A 0%,#1F1B45 50%,#16122E 100%)', fontFamily: FONT.ui, color: '#E9E7F4' }}>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 150, textAlign: 'center', fontWeight: 600, fontSize: 30, opacity: 0.85 }}>{date}</div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 182, textAlign: 'center', fontWeight: 600, fontSize: 150, letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>{clock}</div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: '100%', background: 'radial-gradient(ellipse 80% 40% at 50% 100%, rgba(120,110,220,0.25), rgba(0,0,0,0))' }} />
      {notif && notifLocal >= 0 && (
        <div style={{ position: 'absolute', left: '6%', width: '88%', top: '30%', transform: `translateY(${(1 - s) * -160}px)`, opacity: Math.min(1, s * 1.4), borderRadius: 40, background: 'rgba(70,70,95,0.6)', backdropFilter: 'blur(0px)', padding: '22px 26px', display: 'flex', gap: 20, boxShadow: '0 12px 30px rgba(0,0,0,0.35)' }}>
          <div style={{ width: 56, height: 56, borderRadius: 14, background: '#34C759', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="34" height="34" viewBox="0 0 34 34"><path d="M17 6c-7 0-12 4.3-12 9.6 0 3 1.6 5.6 4.2 7.4-.3 2-1.3 3.7-2.6 4.8 2.7-.2 5-1.2 6.6-2.6 1.2.3 2.5.4 3.8.4 7 0 12-4.3 12-9.6S24 6 17 6z" fill="#fff" /></svg>
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ fontWeight: 700, fontSize: 28 }}>{notif.from}</span><span style={{ fontSize: 22, color: '#B9B7CC' }}>now</span></div>
            <div style={{ fontSize: 26, lineHeight: 1.3, marginTop: 4, color: '#F2F1FA' }}>{notif.text}</div>
          </div>
        </div>
      )}
      <div style={{ position: 'absolute', bottom: 40, left: '50%', marginLeft: -70, width: 140, height: 8, borderRadius: 4, background: 'rgba(255,255,255,0.7)' }} />
    </div>
  );
};

/* ------------------------------ THREAD ------------------------------ */
export const TypingDots: React.FC<{ frame: number; dir?: 'in' | 'out' }> = ({ frame, dir = 'in' }) => (
  <div style={{ display: 'flex', gap: 10, padding: '24px 28px', borderRadius: 36, background: dir === 'in' ? C.bubbleIn : C.imsgBlue, width: 'fit-content' }}>
    {[0, 1, 2].map(i => <span key={i} style={{ width: 14, height: 14, borderRadius: 7, background: '#9A9AA2', opacity: 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(((frame - i * 6) / 36) * Math.PI * 2)), transform: `translateY(${Math.sin(((frame - i * 4) / 12) * Math.PI * 2) * -2}px)` }} />)}
  </div>
);

interface ThreadProps { cues: Cue[]; local: number; sceneFrom: number; fps: number; contact?: { name: string; sub?: string }; typing?: { text: string; local: number; perChar: number }; headerTop?: number; scale?: number; bottomPad?: number }

export const Thread: React.FC<ThreadProps> = ({ cues, local, sceneFrom, fps, contact, typing, headerTop = 0, bottomPad = 150 }) => {
  const bubbles = cues.filter(c => c.kind === 'bubble').map(c => ({ ...(c.args as any), lf: c.frame - sceneFrom }));
  const visible: { b: any; lf: number; until: number }[] = [];
  bubbles.forEach((b, i) => {
    if (local < b.lf) return;
    const next = bubbles[i + 1];
    if (b.typing && next && local >= next.lf) return; // dots replaced by the real bubble
    visible.push({ b, lf: b.lf, until: next?.lf ?? 1e9 });
  });
  // typed reply
  let typed = '', sent = false, sentAt = 0;
  if (typing && local >= typing.local) {
    const n = Math.floor((local - typing.local) / typing.perChar);
    typed = typing.text.slice(0, Math.min(typing.text.length, n + 1));
    sentAt = typing.local + typing.text.length * typing.perChar + 6;
    sent = local >= sentAt;
  }
  const initials = (contact?.name ?? 'Me').split(/\s+/).filter(w => !/^the$/i.test(w)).map(w => w[0]).join('').slice(0, 2).toUpperCase();
  const caret = Math.floor(local / 8) % 2 === 0;
  return (
    <div style={{ position: 'absolute', inset: 0, background: '#000', fontFamily: FONT.ui, color: '#fff' }}>
      {/* messages area: newest at the bottom, above the compose bar */}
      <div style={{ position: 'absolute', left: 0, right: 0, top: headerTop + 250, bottom: bottomPad, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 10, padding: '0 28px', overflow: 'hidden' }}>
        {visible.map(({ b, lf }, i) => {
          const s = spring({ frame: local - lf, fps, config: SPR.pop });
          const grow = Math.min(1, (local - lf) / 8);
          const out = b.dir === 'out';
          return (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: out ? 'flex-end' : 'flex-start', maxHeight: 40 + grow * 600, flexShrink: 0 }}>
              {b.time && <div style={{ alignSelf: 'center', fontSize: 22, fontWeight: 500, color: C.bubbleGrey, margin: '8px 0 10px' }}>{b.time}</div>}
              <div style={{ transform: `scale(${0.8 + 0.2 * s})`, transformOrigin: out ? 'bottom right' : 'bottom left', opacity: Math.min(1, (local - lf) / 6) }}>
                {b.typing ? <TypingDots frame={local} dir={b.dir} /> : b.photo ? (
                  <div style={{ borderRadius: 36, overflow: 'hidden', width: 0.30 * W * 1.25, height: 0.36 * W * 1.25 }}><PhotoArt w={0.30 * W * 1.25} h={0.36 * W * 1.25} id={`pb${i}`} tag={b.photo} tagSize={34} /></div>
                ) : (
                  <div style={{ maxWidth: 600, padding: '20px 30px', borderRadius: 40, background: out ? C.imsgBlue : C.bubbleIn, fontSize: 38, lineHeight: 1.28 }}>{b.text}</div>
                )}
              </div>
            </div>
          );
        })}
        {sent && typing && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', flexShrink: 0 }}>
            <div style={{ transform: `scale(${0.8 + 0.2 * spring({ frame: local - sentAt, fps, config: SPR.pop })})`, transformOrigin: 'bottom right', maxWidth: 600, padding: '20px 30px', borderRadius: 40, background: C.imsgBlue, fontSize: 38 }}>{typing.text}</div>
          </div>
        )}
      </div>
      {/* sticky header */}
      <div style={{ position: 'absolute', left: 0, right: 0, top: headerTop, height: 240, background: 'linear-gradient(180deg, rgba(22,22,26,0.98), rgba(22,22,26,0.92))', borderBottom: '1px solid #2A2A2E', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 18 }}>
        <div style={{ position: 'absolute', left: 30, bottom: 96, fontSize: 64, color: C.imsgBlue, fontWeight: 300 }}>‹</div>
        <div style={{ width: 110, height: 110, borderRadius: 55, background: 'linear-gradient(180deg,#A1A1A8,#7C7C84)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 44, fontWeight: 600 }}>{initials}</div>
        <div style={{ marginTop: 10, fontSize: 30, fontWeight: 600 }}>{contact?.name ?? 'Me'} <span style={{ color: C.bubbleGrey }}>›</span></div>
        {contact?.sub && <div style={{ fontSize: 22, color: C.bubbleGrey, marginTop: 2 }}>{contact.sub}</div>}
      </div>
      {/* compose bar */}
      <div style={{ position: 'absolute', left: 26, right: 26, bottom: 46, height: 76, borderRadius: 38, border: '1.5px solid #3A3A3C', display: 'flex', alignItems: 'center', padding: '0 12px 0 28px', fontSize: 30 }}>
        <span style={{ color: typed && !sent ? '#fff' : '#6E6E73', flex: 1 }}>{typed && !sent ? typed : 'iMessage'}{typed && !sent && caret ? <span style={{ display: 'inline-block', width: 3, height: 34, background: C.imsgBlue, marginLeft: 2, verticalAlign: 'middle' }} /> : null}</span>
        {typed && !sent && <span style={{ width: 54, height: 54, borderRadius: 27, background: C.imsgBlue, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><svg width="26" height="26" viewBox="0 0 26 26"><path d="M13 21V6M6 12l7-7 7 7" stroke="#fff" strokeWidth="3.4" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg></span>}
      </div>
    </div>
  );
};
