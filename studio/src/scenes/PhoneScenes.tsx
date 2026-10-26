import React from 'react';
import { AbsoluteFill } from 'remotion';
import { W, H, C, FONT } from '../design/tokens.ts';
import { PhoneFrame, LockScreen, Thread } from '../ui/Phone.tsx';
import { PhotoArt } from '../ui/PhotoArt.tsx';
import { SceneSvg, Backdrop, Glow } from './common.tsx';
import { PlayerArm } from '../rig/Stickman.tsx';
import { DoorArt, doorLookFor } from './Door.tsx';
import { EASE } from '../motion/motion.ts';
import type { SceneCtx } from './ctx.ts';

const DarkRoom: React.FC<{ id: string }> = ({ id }) => (
  <SceneSvg>
    <Backdrop id={id} top="#493E35" bottom="#28221D" />
    <Glow id={`${id}-g`} cx={W / 2} cy={H * 0.45} rx={760} ry={900} color="#D4CBC4" o={0.22} />
  </SceneSvg>
);

export const PhoneLock: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const n = ctx.cues.find(c => c.kind === 'notification');
  const sway = Math.sin(ctx.local / 90 * Math.PI * 2) * 0.6;
  const pw = 0.66 * W, ph = pw * 2.1;
  const px = (W - pw) / 2 + 30, py = 0.15 * H;
  return (
    <AbsoluteFill>
      <DarkRoom id={`pl-${ctx.sc.id}`} />
      <svg width={W} height={H} style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
        <PlayerArm from={[-140, H + 200]} to={[px + 40, py + ph * 0.72]} width={0.075 * W} />
      </svg>
      <PhoneFrame x={px} y={py} w={pw} h={ph} rot={-3 + sway}>
        <LockScreen clock={ctx.sc.clock} date={(ctx.sc.spec.phone as any)?.lockDate} notif={ctx.sc.spec.phone?.notification} notifLocal={n ? ctx.local - (n.frame - ctx.sc.from) : -1} fps={ctx.fps} />
      </PhoneFrame>
      <Glow2 />
    </AbsoluteFill>
  );
};
const Glow2: React.FC = () => <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse 60% 40% at 50% 40%, rgba(120,140,255,0.10), rgba(0,0,0,0))', mixBlendMode: 'screen' }} />;

export const PhoneThread: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const sway = Math.sin(ctx.local / 90 * Math.PI * 2) * 0.6;
  const pw = 0.82 * W, ph = pw * 2.05;
  const screenBottom = 0.71 * H;
  const px = (W - pw) / 2, py = screenBottom + 14 - ph;
  const typing = ctx.cues.find(c => c.kind === 'typing');
  const headerTop = 0.08 * H - py - 14;
  return (
    <AbsoluteFill>
      <DarkRoom id={`pt-${ctx.sc.id}`} />
      <PhoneFrame x={px} y={py} w={pw} h={ph} rot={2.5 + sway}>
        <Thread cues={ctx.cues} local={ctx.local} sceneFrom={ctx.sc.from} fps={ctx.fps} contact={ctx.sc.spec.phone?.contact}
          headerTop={Math.max(60, headerTop)} bottomPad={screenBottom - 0.52 * H + 14}
          typing={typing ? { text: String(typing.args.text), local: typing.frame - ctx.sc.from, perChar: Number(typing.args.perCharFrames ?? 3) } : undefined} />
      </PhoneFrame>
    </AbsoluteFill>
  );
};

export const PhonePhoto: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const pr = ctx.params;
  const tag = pr.photo ?? (ctx.sc.spec.phone?.thread?.find(b => b.photo)?.photo) ?? 'IMG_0305 · 03:05 AM';
  const xf = ctx.anchor(pr.crossfadeAt, -1);
  const t = xf >= 0 ? Math.max(0, Math.min(1, (ctx.local - xf) / 12)) : 0;
  const zoom = 1 + 0.08 * EASE.linear(ctx.p);
  const nowTag = pr.nowTag ?? `NOW · ${ctx.sc.clock.padStart(5, '0')} AM`;
  return (
    <AbsoluteFill style={{ background: '#000' }}>
      <div style={{ position: 'absolute', inset: -60, transform: `scale(${zoom})` }}>
        <div style={{ position: 'absolute', inset: 0 }}><PhotoArt w={W + 120} h={H + 120} id="pp-a" portrait /></div>
        <div style={{ position: 'absolute', inset: 0, opacity: t }}><PhotoArt w={W + 120} h={H + 120} id="pp-b" cold portrait /></div>
      </div>
      <div style={{ position: 'absolute', right: 0.14 * W, top: 0.09 * H, fontFamily: FONT.mono, fontWeight: 500, fontSize: 30, color: t > 0.5 ? '#C3CBE0' : C.nvText, letterSpacing: '0.06em' }}>{t > 0.5 ? nowTag : tag}</div>
    </AbsoluteFill>
  );
};

export const Split: React.FC<{ ctx: SceneCtx }> = ({ ctx }) => {
  const push = 1 + 0.04 * ctx.p;
  const look = doorLookFor({ ...ctx, params: { light: 'cone', shadows: true, ...ctx.params } });
  return (
    <AbsoluteFill style={{ background: '#201B17' }}>
      {/* right: the door */}
      <div style={{ position: 'absolute', left: W / 2, top: 0, width: W / 2, height: H, overflow: 'hidden' }}>
        <div style={{ position: 'absolute', left: -W / 4, top: 0, width: W, height: H, transform: `scale(${push})`, transformOrigin: '50% 50%' }}>
          <SceneSvg><DoorArt id={`sp-${ctx.sc.id}`} look={look} frame={ctx.local} compact /></SceneSvg>
        </div>
      </div>
      {/* left: the phone */}
      <div style={{ position: 'absolute', left: 0, top: 0, width: W / 2, height: H, overflow: 'hidden', background: 'linear-gradient(180deg,#493E35,#28221D)' }}>
        <div style={{ position: 'absolute', left: 0, top: 0, width: W, height: H, transform: `scale(${0.56 * push})`, transformOrigin: '0% 0%' }}>
          <div style={{ position: 'absolute', left: 50, top: 560, width: W - 140, height: (W - 140) * 2.05 }}>
            <PhoneFrame x={0} y={0} w={W - 140} h={(W - 140) * 2.05} rot={0}>
              <Thread cues={ctx.cues} local={ctx.local} sceneFrom={ctx.sc.from} fps={ctx.fps} contact={ctx.sc.spec.phone?.contact ?? { name: 'The Building' }} headerTop={60} bottomPad={(W - 140) * 2.05 - 980} />
            </PhoneFrame>
          </div>
        </div>
      </div>
      <div style={{ position: 'absolute', left: W / 2 - 1, top: 0, width: 2, height: H, background: 'rgba(255,255,255,0.35)' }} />
    </AbsoluteFill>
  );
};
