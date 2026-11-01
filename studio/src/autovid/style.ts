// On-screen design constants for AutoVid, in px at 1080×1920 (scaled for other sizes).
// Positions were measured from reference/animated-auto/ref01 (720×1280 source, ×1.5).

export const STYLE = {
  caption: {
    fontSize: 64,
    weight: 900,
    /** Baseline of the caption word, as a share of frame height (reference: 720/1280 = 0.5625). */
    baseline: 0.5625,
    maxWidth: 0.86,
    color: '#FFFFFF',
    shadow: 'drop-shadow(0px 4px 10px rgba(0,0,0,0.55))',
    /** 2 px dark outline (drawn as a 4 px stroke behind the fill). */
    outline: 'rgba(0,0,0,0.35)',
    outlineWidth: 4,
  },
  watermark: {
    x: 87,
    /** Glyph centre (reference: 723.5/1280 → 1085). */
    glyphCy: 1085,
    glyphSize: 61,
    /** Handle baseline (reference: 785/1280 → 1178). */
    handleBaseline: 1178,
    /** 'condensed' (Bebas Neue, closest to the reference) or 'montserrat' (Montserrat 700, per CONTRACT.md). */
    handleFont: 'condensed' as 'condensed' | 'montserrat',
    /** Reference cap height is 22 px → 31 px Bebas Neue; Montserrat 700 at 22 px per CONTRACT.md. */
    handleSize: 31,
    handleSizeMontserrat: 22,
    handleWeight: 700,
    /** Reference handle is pure white (CONTRACT.md says 90 %). */
    opacity: 1,
    hiddenFor: 2.0,
  },
  card: {
    fontSize: 84,
    weight: 900,
    /** Card text baseline (reference: cap band 930–990 at 1080×1920). */
    baseline: 990 / 1920,
    fadeFrames: 6,
  },
  /** Constant extra digital push-in over every film shot. */
  pushIn: [1.0, 1.04] as const,
  music: { defaultGainDb: -18, duckDb: -7, rampFrames: 6 },
} as const;
