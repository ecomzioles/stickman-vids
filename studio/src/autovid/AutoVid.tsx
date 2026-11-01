// "Animated Auto Vids" compositor: Veo clips cut to `dur` — or, in FREE mode, still images animated with a camera move —
// plus per-shot dialogue audio, one-word captions, cards, flashes, optional watermark and music.
import React, { useId, useMemo } from 'react';
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig, type CalculateMetadataFunction } from 'remotion';
import { measureText } from '@remotion/layout-utils';
import type { AutoVidEpisode, AutoVidProps, CardShot, FilmShot } from './types.ts';
import { AV_CONDENSED, AV_FONT, useAutoVidFonts } from './fonts.ts';
import { STYLE } from './style.ts';
import { DEFAULT_CLIP_IN, captionAt, dbToGain, fitFontSize, shotAudio, shotRanges, totalFrames, wordTimings, type CaptionWord, type ShotAudio, type ShotRange } from './timing.ts';
import { stillCss, stillTransform } from './motion.ts';

export const calculateAutoVidMetadata: CalculateMetadataFunction<AutoVidProps> = ({ props }) => {
  const ep = props.episode;
  const fps = ep.fps || 30;
  return { durationInFrames: Math.max(1, totalFrames(ep.shots, fps)), fps, width: ep.width || 1080, height: ep.height || 1920 };
};

/** staticFile for paths relative to the episode dir; absolute http(s) URLs pass through. */
function src(p: string): string {
  return /^https?:\/\//.test(p) ? p : staticFile(p.replace(/^\.?\//, ''));
}

const Placeholder: React.FC<{ shot: FilmShot }> = ({ shot }) => (
  <AbsoluteFill style={{ background: 'linear-gradient(160deg, #2a2f45 0%, #14161f 55%, #07080c 100%)', alignItems: 'center', justifyContent: 'flex-start', padding: 90, paddingTop: 380 }}>
    <div style={{ fontFamily: AV_FONT, fontWeight: 900, fontSize: 150, color: 'rgba(255,255,255,0.18)', lineHeight: 1 }}>{String(shot.n).padStart(2, '0')}</div>
    <div style={{ fontFamily: AV_FONT, fontWeight: 700, fontSize: 34, color: 'rgba(255,255,255,0.55)', textAlign: 'center', marginTop: 30, lineHeight: 1.35 }}>
      {[shot.size, shot.angle, shot.camera].filter(Boolean).join(' · ')}
    </div>
    {shot.action ? <div style={{ fontFamily: AV_FONT, fontWeight: 700, fontSize: 38, color: 'rgba(255,255,255,0.75)', textAlign: 'center', marginTop: 18, lineHeight: 1.35 }}>{shot.action}</div> : null}
  </AbsoluteFill>
);

/** A still image moved per the shot's camera word inside an overscan (see motion.ts), with a horizontal motion blur on whips. */
const StillView: React.FC<{ shot: FilmShot; frame: number; frames: number }> = ({ shot, frame, frames }) => {
  const { fps, width, height } = useVideoConfig();
  const id = `avblur${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const t = stillTransform({ camera: shot.camera, size: shot.size, sfx: !!shot.sfx?.length, n: shot.n, frame, frames, fps, width, height });
  const blur = t.blurX > 0.05;
  return (
    <AbsoluteFill style={{ transform: stillCss(t), transformOrigin: `${t.originX * 100}% ${t.originY * 100}%` }}>
      {blur ? (
        <svg width={0} height={0} style={{ position: 'absolute' }}>
          <filter id={id} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
            <feGaussianBlur stdDeviation={`${t.blurX.toFixed(2)} 0`} edgeMode="duplicate" />
          </filter>
        </svg>
      ) : null}
      <Img src={src(shot.still!)} style={{ width: '100%', height: '100%', objectFit: 'cover', filter: blur ? `url(#${id})` : undefined }} />
    </AbsoluteFill>
  );
};

/** `offset`: frames of this shot already shown earlier (under a preceding flash). */
const FilmShotView: React.FC<{ shot: FilmShot; frames: number; offset?: number }> = ({ shot, frames, offset = 0 }) => {
  const frame = useCurrentFrame() + offset;
  const { fps } = useVideoConfig();
  if (!shot.clip && shot.still) {
    return (
      <AbsoluteFill style={{ backgroundColor: '#000', overflow: 'hidden' }}>
        <StillView shot={shot} frame={frame} frames={frames + offset} />
      </AbsoluteFill>
    );
  }
  const scale = interpolate(frame, [0, Math.max(1, frames + offset)], [STYLE.pushIn[0], STYLE.pushIn[1]], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill style={{ backgroundColor: '#000', overflow: 'hidden' }}>
      <AbsoluteFill style={{ transform: `scale(${scale})`, transformOrigin: '50% 50%' }}>
        {shot.clip
          ? <OffthreadVideo src={src(shot.clip)} trimBefore={Math.max(0, Math.round((shot.clipIn ?? DEFAULT_CLIP_IN) * fps)) + offset} muted={false}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          : <Placeholder shot={shot} />}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const CardView: React.FC<{ shot: CardShot }> = ({ shot }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const k = width / 1080;
  const opacity = interpolate(frame, [0, STYLE.card.fadeFrames], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const text = shot.text.toUpperCase();
  const size = fitFontSize(text, STYLE.card.fontSize * k, width * 0.9, (t, s) => measureText({ text: t, fontFamily: AV_FONT, fontWeight: STYLE.card.weight, fontSize: s }).width);
  return (
    <AbsoluteFill style={{ backgroundColor: '#000' }}>
      <svg width={width} height={height} style={{ position: 'absolute', inset: 0, opacity }}>
        <text x={width / 2} y={height * STYLE.card.baseline} textAnchor="middle" fill="#FFFFFF"
          style={{ fontFamily: AV_FONT, fontWeight: STYLE.card.weight, fontSize: size, filter: 'drop-shadow(0px 0px 3px rgba(255,255,255,0.35))' }}>{text}</text>
      </svg>
    </AbsoluteFill>
  );
};

/** White flash fading 1 → 0, revealing the start of the next film shot (which then continues from there). */
const FlashView: React.FC<{ frames: number; next: ShotRange | null }> = ({ frames, next }) => {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, Math.max(1, frames)], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill style={{ backgroundColor: '#000' }}>
      {next && next.shot.kind === 'shot' ? <FilmShotView shot={next.shot} frames={next.frames + frames} /> : null}
      <AbsoluteFill style={{ backgroundColor: '#FFFFFF', opacity }} />
    </AbsoluteFill>
  );
};

export const Caption: React.FC<{ word: CaptionWord | null }> = ({ word }) => {
  const { width, height } = useVideoConfig();
  if (!word) return null;
  const k = width / 1080;
  const c = STYLE.caption;
  const size = fitFontSize(word.text, c.fontSize * k, width * c.maxWidth, (t, s) => measureText({ text: t, fontFamily: AV_FONT, fontWeight: c.weight, fontSize: s }).width);
  return (
    <svg width={width} height={height} style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
      <text x={width / 2} y={height * c.baseline} textAnchor="middle" fill={c.color} stroke={c.outline} strokeWidth={c.outlineWidth * k} strokeLinejoin="round"
        paintOrder="stroke" style={{ fontFamily: AV_FONT, fontWeight: c.weight, fontSize: size, filter: c.shadow }}>{word.text}</text>
    </svg>
  );
};

/** Instagram glyph: rounded square, lens ring, flash dot (white, line art). */
export const InstagramGlyph: React.FC<{ size: number; x: number; y: number }> = ({ size, x, y }) => {
  const s = size / 24;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill="none" stroke="#FFFFFF" strokeWidth={2.15}>
      <rect x={1.6} y={1.6} width={20.8} height={20.8} rx={6.2} />
      <circle cx={12} cy={12} r={4.9} />
      <circle cx={18.05} cy={5.95} r={1.25} fill="#FFFFFF" stroke="none" />
    </g>
  );
};

export const Watermark: React.FC<{ handle: string }> = ({ handle }) => {
  const { width, height, fps } = useVideoConfig();
  const frame = useCurrentFrame();
  const w = STYLE.watermark;
  if (frame < Math.round(w.hiddenFor * fps)) return null;
  const k = width / 1080;
  return (
    <svg width={width} height={height} style={{ position: 'absolute', inset: 0, opacity: w.opacity }}>
      <g style={{ filter: 'drop-shadow(0px 1px 2px rgba(0,0,0,0.35))' }}>
        <InstagramGlyph size={w.glyphSize * k} x={w.x * k} y={(w.glyphCy - w.glyphSize / 2) * k} />
        <text x={w.x * k} y={w.handleBaseline * k} fill="#FFFFFF"
          style={w.handleFont === 'condensed'
            ? { fontFamily: AV_CONDENSED, fontWeight: 400, fontSize: w.handleSize * k, letterSpacing: 1.9 * k }
            : { fontFamily: AV_FONT, fontWeight: w.handleWeight, fontSize: w.handleSizeMontserrat * k }}>{handle.toUpperCase()}</text>
      </g>
    </svg>
  );
};

/** Frames of a film shot already played under the flash right before it. */
function flashOffset(ranges: ShotRange[], index: number): number {
  const prev = ranges[index - 1];
  return prev && prev.shot.kind === 'flash' ? prev.frames : 0;
}

/** Frame spans [from, to) where someone is speaking (from the caption estimate). */
function dialogueSpans(words: CaptionWord[]): [number, number][] {
  const spans: [number, number][] = [];
  for (const w of words) {
    const last = spans[spans.length - 1];
    if (last && w.from <= last[1] + 1) last[1] = Math.max(last[1], w.to);
    else spans.push([w.from, w.to]);
  }
  return spans;
}

export function duckFactor(spans: [number, number][], frame: number, ramp: number): number {
  let d = 0;
  for (const [a, b] of spans) {
    const dist = frame < a ? a - frame : frame >= b ? frame - b + 1 : 0;
    d = Math.max(d, 1 - Math.min(1, dist / Math.max(1, ramp)));
  }
  return d;
}

/** Duck spans: where recorded dialogue plays; without any recorded dialogue (clip mode), the caption estimate. */
function duckSpans(audio: ShotAudio[], words: CaptionWord[]): [number, number][] {
  if (!audio.length) return dialogueSpans(words);
  return audio.map(a => [a.from, a.from + a.speaking] as [number, number]);
}

const MusicBed: React.FC<{ ep: AutoVidEpisode; words: CaptionWord[]; audio: ShotAudio[] }> = ({ ep, words, audio }) => {
  const music = ep.music;
  const spans = useMemo(() => duckSpans(audio, words), [audio, words]);
  if (!music?.file) return null;
  const base = dbToGain(music.gainDb ?? STYLE.music.defaultGainDb);
  const duck = dbToGain(STYLE.music.duckDb);
  return <Audio src={src(music.file)} loop volume={f => base * (1 - (1 - duck) * duckFactor(spans, f, STYLE.music.rampFrames))} />;
};

export const AutoVid: React.FC<AutoVidProps> = ({ episode }) => {
  const ready = useAutoVidFonts();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const ranges: ShotRange[] = useMemo(() => shotRanges(episode.shots, fps), [episode.shots, fps]);
  const words = useMemo(() => wordTimings({ ...episode, fps }), [episode, fps]);
  const audio = useMemo(() => shotAudio(episode.shots, fps), [episode.shots, fps]);
  if (!ready) return null;
  return (
    <AbsoluteFill style={{ backgroundColor: '#000' }}>
      {ranges.map(r => (
        <Sequence key={`${r.index}-${r.shot.n}`} from={r.from} durationInFrames={r.frames} name={`${r.shot.kind} ${r.shot.n}`}>
          {r.shot.kind === 'shot' ? <FilmShotView shot={r.shot} frames={r.frames} offset={flashOffset(ranges, r.index)} />
            : r.shot.kind === 'card' ? <CardView shot={r.shot} />
            : <FlashView frames={r.frames} next={ranges[r.index + 1] ?? null} />}
        </Sequence>
      ))}
      {audio.map(a => (
        <Sequence key={`audio-${a.n}-${a.from}`} from={a.from} durationInFrames={a.frames} name={`line ${a.n}`} layout="none">
          <Audio src={src(a.src)} volume={1} />
        </Sequence>
      ))}
      {episode.watermark === true ? <Watermark handle={episode.handle} /> : null}
      <Caption word={captionAt(words, frame)} />
      <MusicBed ep={episode} words={words} audio={audio} />
    </AbsoluteFill>
  );
};
