export const W = 1080, H = 1920, FPS = 30;

export const C = {
  nightTop: '#141B3A', nightBottom: '#0B1026', room: '#2A3358', roomDark: '#1B2142', wall: '#222A4D',
  amber: '#F2A33C', amberSoft: '#F7C97A', amberDeep: '#8A5A1E', amberHot: '#FFE3A8',
  red: '#E0463C', redGlow: 'rgba(224,70,60,0.65)',
  nvGreen: '#3FB36B', nvGreenDark: '#0F3A24', nvText: '#9FE3B5',
  imsgBlue: '#0B84FF', pollBlue: '#2F6FE0', pollOrange: '#E8692A',
  lime: '#B6F23A', capBlue: '#5BB6FF', capOrange: '#F2A33C',
  stick: '#F5F5F2', stickShade: '#DCDCD7', stickLine: '#15161B', white: '#FFFFFF', ink: '#05070F',
  hudGrey: '#8B93A8', bubbleIn: '#26262A', bubbleGrey: '#8E8E93', phoneBezel: '#1B1D26',
  coldBlue: '#6C7894', coldInk: '#1B2236', moon: '#B9C1E8', moonGlow: 'rgba(185,193,232,0.35)',
} as const;

export const ACCENT = { lime: C.lime, blue: C.capBlue, orange: C.capOrange } as const;

export const FONT = {
  caption: "'Montserrat', 'Inter', sans-serif",
  display: "'Bebas Neue', 'Oswald', Impact, sans-serif",
  mono: "'IBM Plex Mono', ui-monospace, monospace",
  ui: "'Inter', -apple-system, 'Helvetica Neue', Arial, sans-serif",
  marker: "'Permanent Marker', 'Comic Sans MS', cursive",
} as const;

export const LAYOUT = {
  captionY: 0.646 * H,
  captionMaxW: 0.86 * W,
  captionFont: 70,
  hud: { x: 62, top: 180 },
  ruleCenterY: 0.40 * H, ruleDockY: 0.245 * H, ruleDockScale: 0.5,
  lowerThirdY: 0.606 * H,
  pollHeadlineY: 0.262 * H, pollPillsY: 0.372 * H,
  safe: { top: 0.08 * H, bottom: 0.22 * H, right: 0.14 * W, left: 0.04 * W },
} as const;

/** Overscan box: every scene background extends this far beyond the frame. */
export const OVER = { x: -80, y: -140, w: W + 160, h: H + 280 } as const;

export const SPR = {
  pop: { damping: 12, stiffness: 220, mass: 0.8 },
  soft: { damping: 18, stiffness: 120, mass: 1.0 },
  heavy: { damping: 20, stiffness: 90, mass: 1.4 },
} as const;
