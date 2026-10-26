import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { FontGate } from './design/fonts.tsx';
import { C } from './design/tokens.ts';
import type { Timeline, TimelineScene } from './timing/timeline.ts';
import { makeCtx } from './scenes/ctx.ts';
import { SCENES, vignetteFor } from './scenes/index.tsx';
import { Camera } from './fx/Camera.tsx';
import { Vignette, Grain } from './fx/Atmosphere.tsx';
import { Graded, LookOverlay } from './fx/Look.tsx';
import { lookOf, type Look } from './design/looks.ts';
import { FxLayer, shakeFramesFor, zoomPunchAt } from './fx/FxLayer.tsx';
import { transitionAt, TRANSITION_FRAMES, hashStr } from './motion/motion.ts';
import { Hud } from './hud/Hud.tsx';
import { Captions } from './captions/Captions.tsx';
import { RuleCards, KnockText, LowerThirds, PollCard, TeaserCard, PlaceholderBadge, DebugOverlay, HookCard, RehookFlash, Watermark } from './ui/Overlays.tsx';
import { resolveStyle, mapTransition } from './ui/style.ts';
import { rehookAt } from './ui/hook.ts';
import { hashNoise, EASE } from './motion/motion.ts';
import { beatAt } from './motion/beats.ts';
import { beatPunch } from './camera/factors.ts';
import { SceneExtras, LightWash } from './scenes/Extras.tsx';

export interface EpisodeProps { timeline: Timeline; debug?: boolean; placeholderVoice?: boolean; [k: string]: unknown }

/** In-scene cut: the beat's framing (scale toward the subject, slight tilt), landing with a short punch-in. */
const BeatFrame: React.FC<{ tl: Timeline; sc: TimelineScene; frame: number; off: boolean; children: React.ReactNode }> = ({ tl, sc, frame, off, children }) => {
  if (off) return <>{children}</>;
  const b = beatAt(tl, sc, frame);
  if (b.index === 0) return <>{children}</>;
  const punch = beatPunch(b.framing.s, b.since);   // V10: 2% on tight beats only (was 6% on every beat)
  const f = b.framing;
  return <AbsoluteFill style={{ transformOrigin: `${f.fx * 100}% ${f.fy * 100}%`, transform: `scale(${(f.s * punch).toFixed(4)}) rotate(${f.rot}deg)` }}>{children}</AbsoluteFill>;
};

const SceneLayer: React.FC<{ tl: Timeline; sc: TimelineScene; frame: number; backdrop?: boolean; look: Look }> = ({ tl, sc, frame, backdrop, look }) => {
  const ctx = makeCtx(tl, sc, frame, backdrop);
  const Comp = SCENES[sc.scene as keyof typeof SCENES] ?? SCENES.black;
  const tension = !!(sc.spec.ruleChip || sc.spec.knock?.length);
  // when used as the poll/teaser backdrop keep the camera drifting slowly past the scene end
  const camLocal = ctx.local;
  const camDur = backdrop ? Math.max(sc.dur, ctx.local + 1) : sc.dur;
  return (
    <AbsoluteFill style={{ background: C.nightBottom }}>
      <BeatFrame tl={tl} sc={sc} frame={frame} off={!!backdrop}>
        <Camera name={sc.cam} local={camLocal} dur={camDur} shakeFrames={shakeFramesFor(ctx)} seed={hashStr(sc.id)} extraScale={zoomPunchAt(ctx)} handheld={look.handheld}>
          <Comp ctx={ctx} />
          <SceneExtras ctx={ctx} />
        </Camera>
      </BeatFrame>
      <LightWash ctx={ctx} />
      <FxLayer ctx={ctx} />
      <Vignette strength={Math.min(0.95, vignetteFor(sc.scene, tension) * look.vignette)} />
    </AbsoluteFill>
  );
};

export const Episode: React.FC<EpisodeProps> = ({ timeline: tl, debug, placeholderVoice }) => {
  const frame = useCurrentFrame();
  const { look, kit } = resolveStyle(tl);
  void lookOf;
  // re-hook beat: the shot freezes for 4 frames (a 'sound cut'), then plays on
  const rh = rehookAt(tl, frame);
  // no frame freeze on the re-hook beat (a held frame reads as lag); the flash and bars carry it
  void rh;
  const sceneFrame = frame;
  const idx = tl.scenes.findIndex(s => frame >= s.from && frame < s.from + s.dur);
  const last = tl.scenes[tl.scenes.length - 1];
  let layers: React.ReactNode;
  if (idx < 0) {
    // poll + teaser: the final story scene continues as a drifting backdrop
    layers = <SceneLayer tl={tl} sc={last} frame={frame} backdrop look={look} />;
  } else {
    const sc = tl.scenes[idx];
    const played = mapTransition(kit.transitionPack, sc.transition ?? 'cut');
    const tr = played === 'glitch' ? 'whip' : played === 'breath' ? 'dip' : played;
    const n = TRANSITION_FRAMES[tr] * (played === 'breath' ? 1.6 : 1);
    const into = frame - sc.from;
    if (idx > 0 && n > 0 && into < n) {
      const t = transitionAt(tr, played === 'breath' ? Math.round(into / 1.6) : into);
      const prev = tl.scenes[idx - 1];
      layers = (
        <>
          <AbsoluteFill style={{ opacity: t.outOpacity, transform: `translateX(${t.outX}px)` }}><SceneLayer tl={tl} sc={prev} frame={frame} look={look} /></AbsoluteFill>
          <AbsoluteFill style={{ opacity: t.inOpacity, transform: `translateX(${t.inX}px)` }}><SceneLayer tl={tl} sc={sc} frame={frame} look={look} /></AbsoluteFill>
          {t.dip > 0 && <AbsoluteFill style={{ background: '#05070F', opacity: t.dip }} />}
          {played === 'glitch' && [0, 1, 2, 3].map(k => <div key={k} style={{ position: 'absolute', left: hashNoise(into * 5 + k) * 30, top: ((hashNoise(into * 3 + k * 7) + 1) / 2) * 1800, width: 1080, height: 40 + 60 * ((hashNoise(k + into) + 1) / 2), background: k % 2 ? 'rgba(255,60,80,0.22)' : 'rgba(60,220,255,0.22)' }} />)}
        </>
      );
    } else layers = <SceneLayer tl={tl} sc={sc} frame={sceneFrame} look={look} />;
  }
  return (
    <FontGate>
      <AbsoluteFill style={{ background: C.ink, fontKerning: 'normal', textRendering: 'geometricPrecision', WebkitFontSmoothing: 'antialiased', overflow: 'hidden' } as React.CSSProperties}>
        <Graded look={look}>{layers}</Graded>
        <LookOverlay look={look} tl={tl} />
        <Grain opacity={look.grain} />
        <RuleCards tl={tl} />
        <KnockText tl={tl} />
        <LowerThirds tl={tl} />
        <PollCard tl={tl} />
        <TeaserCard tl={tl} />
        <Hud tl={tl} />
        <Captions tl={tl} />
        <HookCard tl={tl} />
        <RehookFlash tl={tl} />
        <Watermark tl={tl} />
        {placeholderVoice && <PlaceholderBadge />}
        {debug && <DebugOverlay tl={tl} />}
      </AbsoluteFill>
    </FontGate>
  );
};
