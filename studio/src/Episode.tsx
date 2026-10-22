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
import { RuleCards, KnockText, LowerThirds, PollCard, TeaserCard, PlaceholderBadge, DebugOverlay } from './ui/Overlays.tsx';

export interface EpisodeProps { timeline: Timeline; debug?: boolean; placeholderVoice?: boolean; [k: string]: unknown }

const SceneLayer: React.FC<{ tl: Timeline; sc: TimelineScene; frame: number; backdrop?: boolean; look: Look }> = ({ tl, sc, frame, backdrop, look }) => {
  const ctx = makeCtx(tl, sc, frame, backdrop);
  const Comp = SCENES[sc.scene as keyof typeof SCENES] ?? SCENES.black;
  const tension = !!(sc.spec.ruleChip || sc.spec.knock?.length);
  // when used as the poll/teaser backdrop keep the camera drifting slowly past the scene end
  const camLocal = ctx.local;
  const camDur = backdrop ? Math.max(sc.dur, ctx.local + 1) : sc.dur;
  return (
    <AbsoluteFill style={{ background: C.nightBottom }}>
      <Camera name={sc.cam} local={camLocal} dur={camDur} shakeFrames={shakeFramesFor(ctx)} seed={hashStr(sc.id)} extraScale={zoomPunchAt(ctx)} handheld={look.handheld}>
        <Comp ctx={ctx} />
      </Camera>
      <FxLayer ctx={ctx} />
      <Vignette strength={Math.min(0.95, vignetteFor(sc.scene, tension) * look.vignette)} />
    </AbsoluteFill>
  );
};

export const Episode: React.FC<EpisodeProps> = ({ timeline: tl, debug, placeholderVoice }) => {
  const frame = useCurrentFrame();
  const look = lookOf(tl.series.style);
  const idx = tl.scenes.findIndex(s => frame >= s.from && frame < s.from + s.dur);
  const last = tl.scenes[tl.scenes.length - 1];
  let layers: React.ReactNode;
  if (idx < 0) {
    // poll + teaser: the final story scene continues as a drifting backdrop
    layers = <SceneLayer tl={tl} sc={last} frame={frame} backdrop look={look} />;
  } else {
    const sc = tl.scenes[idx];
    const tr = sc.transition ?? 'cut';
    const n = TRANSITION_FRAMES[tr];
    const into = frame - sc.from;
    if (idx > 0 && n > 0 && into < n) {
      const t = transitionAt(tr, into);
      const prev = tl.scenes[idx - 1];
      layers = (
        <>
          <AbsoluteFill style={{ opacity: t.outOpacity, transform: `translateX(${t.outX}px)` }}><SceneLayer tl={tl} sc={prev} frame={frame} look={look} /></AbsoluteFill>
          <AbsoluteFill style={{ opacity: t.inOpacity, transform: `translateX(${t.inX}px)` }}><SceneLayer tl={tl} sc={sc} frame={frame} look={look} /></AbsoluteFill>
          {t.dip > 0 && <AbsoluteFill style={{ background: '#05070F', opacity: t.dip }} />}
        </>
      );
    } else layers = <SceneLayer tl={tl} sc={sc} frame={frame} look={look} />;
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
        {placeholderVoice && <PlaceholderBadge />}
        {debug && <DebugOverlay tl={tl} />}
      </AbsoluteFill>
    </FontGate>
  );
};
