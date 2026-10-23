// src/design/looks.ts -- one visual style per story arc (part 2s keep their arc's look).
// A look re-grades the drawn world (a tritone gradient map blended over the scene art), adds its own
// atmosphere layer, and recolours the on-screen UI (caption highlight, HUD, teaser). Pure data.

export const LOOK_NAMES = ['midnight', 'crimson', 'sodium', 'ice', 'toxic', 'vhs', 'noir', 'dawn', 'storm', 'pine'] as const;
export type LookName = typeof LOOK_NAMES[number];

export interface Grade {
  /** tritone gradient map: shadows -> mids -> highlights */
  shadow: string; mid: string; high: string;
  /** 0..1 blend of the gradient map over the original colours */
  strength: number;
  /** linear contrast around mid-grey after the blend (1 = none) */
  contrast?: number;
  /** horizontal red-channel offset in px (VHS chroma bleed) */
  chroma?: number;
}

export type Overlay = 'dust' | 'emergency' | 'rain' | 'snow' | 'cctv' | 'vhs' | 'film';

export interface Look {
  name: LookName;
  label: string;
  /** one-line description the writer sees when choosing a look */
  mood: string;
  grade: Grade | null;
  overlay: Overlay;
  /** caption highlight colours for the scene accents lime / blue / orange */
  accent: { lime: string; blue: string; orange: string };
  caption: { family: 'Montserrat' | 'Bebas Neue' | 'IBM Plex Mono'; weight: '900' | '400' | '600'; tracking: string; maxPx: number; stroke: number };
  /** HUD live dot, NIGHT label and clock-flash colour */
  hud: string;
  /** teaser headline colour and glow rgb */
  teaser: string; teaserGlow: string;
  grain: number;
  /** multiplier on the per-scene vignette strength */
  vignette: number;
  /** handheld camera drift in px (0 = locked-off, like a security camera) */
  handheld: number;
  /** a short on-screen tag for CCTV / VHS overlays */
  stamp?: string;
}

const MONT = { family: 'Montserrat', weight: '900', tracking: '0.01em', maxPx: 70, stroke: 10 } as const;

export const LOOKS = {
  midnight: {
    name: 'midnight', label: 'Midnight', mood: 'navy night, warm amber lamplight, moon; the classic look',
    grade: null, overlay: 'dust',
    accent: { lime: '#F6A94A', blue: '#5BB6FF', orange: '#F6A94A' }, caption: MONT,
    hud: '#E0463C', teaser: '#E0463C', teaserGlow: '224,70,60', grain: 0.06, vignette: 1, handheld: 2,
  },
  crimson: {
    name: 'crimson', label: 'Crimson', mood: 'blood-red emergency light, deep black, slow alarm pulse; for dread and danger',
    grade: { shadow: '#070103', mid: '#9A2A26', high: '#FFE0CF', strength: 0.74, contrast: 1.12 }, overlay: 'emergency',
    accent: { lime: '#FF5A4E', blue: '#FFB3A6', orange: '#FF8A3D' }, caption: MONT,
    hud: '#FF4B3E', teaser: '#FF4B3E', teaserGlow: '255,75,62', grain: 0.07, vignette: 1.15, handheld: 2.5,
  },
  sodium: {
    name: 'sodium', label: 'Sodium', mood: 'orange sodium streetlight, rain on the glass, wet city; for outside / roads / late walks',
    grade: { shadow: '#0B0603', mid: '#8C4C17', high: '#FFE6B5', strength: 0.7, contrast: 1.06 }, overlay: 'rain',
    accent: { lime: '#FFB347', blue: '#9CD3FF', orange: '#FF8A2A' }, caption: MONT,
    hud: '#FF9A2E', teaser: '#FF9A2E', teaserGlow: '255,154,46', grain: 0.07, vignette: 1.05, handheld: 2.5,
  },
  ice: {
    name: 'ice', label: 'Ice', mood: 'cold cyan winter night, falling snow, frosted edges; for isolation and cold places',
    grade: { shadow: '#02080D', mid: '#2C6C8A', high: '#EEFBFF', strength: 0.72, contrast: 1.05 }, overlay: 'snow',
    accent: { lime: '#8FE3FF', blue: '#C7F1FF', orange: '#FFC37A' },
    caption: { family: 'Bebas Neue', weight: '400', tracking: '0.04em', maxPx: 96, stroke: 9 },
    hud: '#8FE3FF', teaser: '#BFF0FF', teaserGlow: '143,227,255', grain: 0.05, vignette: 1.1, handheld: 1.8,
  },
  toxic: {
    name: 'toxic', label: 'Toxic', mood: 'green fluorescent tubes, security-camera feed; for buildings, offices, hospitals, surveillance',
    grade: { shadow: '#020A05', mid: '#1F6E3C', high: '#E2FFE8', strength: 0.75, contrast: 1.1 }, overlay: 'cctv',
    accent: { lime: '#5CFF8A', blue: '#B8FFCB', orange: '#E9FF6B' },
    caption: { family: 'IBM Plex Mono', weight: '600', tracking: '0', maxPx: 62, stroke: 9 },
    hud: '#5CFF8A', teaser: '#5CFF8A', teaserGlow: '92,255,138', grain: 0.08, vignette: 1.1, handheld: 0, stamp: 'CAM 04',
  },
  vhs: {
    name: 'vhs', label: 'VHS', mood: 'found camcorder tape: magenta-violet, scanlines, tracking noise; for old houses, the past, recordings',
    grade: { shadow: '#0B0412', mid: '#6A2D7A', high: '#FFE3F6', strength: 0.62, contrast: 1.08, chroma: 5 }, overlay: 'vhs',
    accent: { lime: '#FF4FD8', blue: '#7FF6FF', orange: '#FFD34F' },
    caption: { family: 'Bebas Neue', weight: '400', tracking: '0.05em', maxPx: 96, stroke: 9 },
    hud: '#FF4FD8', teaser: '#FF4FD8', teaserGlow: '255,79,216', grain: 0.09, vignette: 1.1, handheld: 4.5, stamp: 'PLAY',
  },
  noir: {
    name: 'noir', label: 'Noir', mood: 'black-and-white film, hard contrast, flicker, red only in the text; for mysteries and doubles',
    grade: { shadow: '#030303', mid: '#6C6C6C', high: '#F4F4F4', strength: 1, contrast: 1.22 }, overlay: 'film',
    accent: { lime: '#E3342B', blue: '#FFFFFF', orange: '#E3342B' },
    caption: { family: 'Bebas Neue', weight: '400', tracking: '0.05em', maxPx: 100, stroke: 9 },
    hud: '#E3342B', teaser: '#E3342B', teaserGlow: '227,52,43', grain: 0.12, vignette: 1.3, handheld: 1.5,
  },
} as Record<LookName, Look>;

LOOKS.dawn = {
  name: 'dawn', label: 'Grey dawn', mood: 'the grey hour before sunrise, washed-out blue-grey, low fog; for the night ending wrong',
  grade: { shadow: '#06080B', mid: '#59626E', high: '#EEF0F2', strength: 0.82, contrast: 1.04 }, overlay: 'dust',
  accent: { lime: '#F6A94A', blue: '#BFD3E6', orange: '#F6A94A' }, caption: MONT,
  hud: '#F6A94A', teaser: '#F4F1EA', teaserGlow: '246,169,74', grain: 0.07, vignette: 1.05, handheld: 1.5,
};

LOOKS.storm = {
  name: 'storm', label: 'Storm', mood: 'sea-teal night, driving rain, lightning, one warm lamp beam; for coasts, boats and lighthouses',
  grade: { shadow: '#020709', mid: '#3B5963', high: '#FFE7BD', strength: 0.5, contrast: 1.12 }, overlay: 'rain',
  accent: { lime: '#FFC46B', blue: '#BFE3EC', orange: '#FFC46B' },
  caption: { family: 'Bebas Neue', weight: '400', tracking: '0.05em', maxPx: 100, stroke: 9 },
  hud: '#FFC46B', teaser: '#FFE7BD', teaserGlow: '255,196,107', grain: 0.09, vignette: 1.2, handheld: 2.2,
};

LOOKS.pine = {
  name: 'pine', label: 'Pine night', mood: 'cold moonlit forest, blue-green shadows, one warm fire or window; for woods, cabins and the tall creature',
  grade: { shadow: '#020406', mid: '#34506A', high: '#F2E6CF', strength: 0.5, contrast: 1.1 }, overlay: 'dust',
  accent: { lime: '#FFB067', blue: '#BFD6EE', orange: '#FFB067' },
  caption: { family: 'Bebas Neue', weight: '400', tracking: '0.05em', maxPx: 100, stroke: 9 },
  hud: '#FFB067', teaser: '#F2E6CF', teaserGlow: '255,176,103', grain: 0.08, vignette: 1.2, handheld: 1.6,
};

export function lookOf(name: string | undefined | null): Look {
  return (name && (LOOKS as Record<string, Look>)[name]) || LOOKS.midnight;
}

const hex = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const LUM = [0.2126, 0.7152, 0.0722];

/**
 * The grade as two pure colour filters (GPU-cheap, no offscreen passes):
 * 1) a 4x5 matrix: linear shadow->highlight duotone of luminance, blended with the source by `strength`;
 * 2) a per-channel lookup table that bends each channel through the look's mid tone and applies contrast.
 */
export function gradeFilter(g: Grade): { matrix: string; tables: [string, string, string] } {
  const [sh, md, hi] = [hex(g.shadow), hex(g.mid), hex(g.high)];
  const s = g.strength, c = g.contrast ?? 1;
  const rows: number[][] = [0, 1, 2].map(ch => [0, 1, 2].map(k => s * (hi[ch] - sh[ch]) * LUM[k] + (ch === k ? 1 - s : 0)).concat([0, s * sh[ch]]));
  rows.push([0, 0, 0, 1, 0]);
  const tables = [0, 1, 2].map(ch => {
    // value of this channel for a grey input of luminance L after the matrix
    const lin = (L: number) => s * (sh[ch] + (hi[ch] - sh[ch]) * L) + (1 - s) * L;
    const tri = (L: number) => (L < 0.5 ? sh[ch] + (md[ch] - sh[ch]) * (L / 0.5) : md[ch] + (hi[ch] - md[ch]) * ((L - 0.5) / 0.5));
    const want = (L: number) => s * tri(L) + (1 - s) * L;
    const a0 = lin(0), a1 = lin(1);
    const pts: string[] = [];
    for (let i = 0; i <= 16; i++) {
      const x = i / 16;
      const L = Math.max(0, Math.min(1, (x - a0) / Math.max(1e-4, a1 - a0)));
      const v = (want(L) - 0.5) * c + 0.5;
      pts.push(Math.max(0, Math.min(1, v)).toFixed(4));
    }
    return pts.join(' ');
  }) as [string, string, string];
  return { matrix: rows.map(r => r.map(v => +v.toFixed(5)).join(' ')).join('  '), tables };
}

/** SVG filter table values for a grade (per channel: shadow mid high). */
export function gradeTables(g: Grade): { r: string; g: string; b: string } {
  const [s, m, h] = [hex(g.shadow), hex(g.mid), hex(g.high)];
  const t = (i: number) => [s[i], m[i], h[i]].map(v => v.toFixed(4)).join(' ');
  return { r: t(0), g: t(1), b: t(2) };
}

/** Pick the next look for a NEW story: never the current one, avoid the last few used. */
export function nextLook(recent: string[], preferred?: string | null): LookName {
  if (preferred && preferred !== 'auto' && (LOOK_NAMES as readonly string[]).includes(preferred)) return preferred as LookName;
  const avoid = new Set(recent.slice(0, 4));
  const pool = LOOK_NAMES.filter(n => !avoid.has(n));
  const list = pool.length ? pool : LOOK_NAMES.filter(n => n !== recent[0]);
  return list[recent.length % list.length];
}
