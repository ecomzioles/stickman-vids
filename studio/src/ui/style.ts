// src/ui/style.ts -- resolves the episode's style kit into everything the renderer needs (pure; tested).
// kit.grade wins when a kit exists; without a kit the legacy series.style is the grade and every other
// field comes from DEFAULT_KIT.
import { DEFAULT_KIT, CAPTION_ACCENT_HEX, TRANSITION_PACKS, type StyleKit, type TransitionPack } from '../design/kit.ts';
import { lookOf, LOOK_NAMES, type Look, type LookName } from '../design/looks.ts';

export interface ResolvedStyle { kit: StyleKit; look: Look; accent: string; hasKit: boolean }

interface SeriesLike { style?: string; kit?: Partial<StyleKit> }

export function resolveKit(series: SeriesLike | undefined): StyleKit {
  const k = series?.kit;
  const legacy = series?.style && (LOOK_NAMES as readonly string[]).includes(series.style) ? series.style as LookName : undefined;
  if (!k) return { ...DEFAULT_KIT, grade: legacy ?? DEFAULT_KIT.grade };
  return { ...DEFAULT_KIT, ...k, grade: (k.grade && (LOOK_NAMES as readonly string[]).includes(k.grade) ? k.grade : legacy ?? DEFAULT_KIT.grade) as LookName };
}

const cache = new WeakMap<object, ResolvedStyle>();
export function resolveStyle(tl: { series: SeriesLike }): ResolvedStyle {
  const hit = cache.get(tl.series as object);
  if (hit) return hit;
  const kit = resolveKit(tl.series);
  const r: ResolvedStyle = { kit, look: lookOf(kit.grade), accent: CAPTION_ACCENT_HEX[kit.captionAccent] ?? CAPTION_ACCENT_HEX.amber, hasKit: !!tl.series?.kit };
  if (tl.series && typeof tl.series === 'object') cache.set(tl.series as object, r);
  return r;
}

/** What the renderer actually plays for a writer transition under a transition pack. 'cut' is always allowed.
 *  clean: dip/whip soften to fade · hard: fade hardens to dip · glitch: fade/dip become a glitch cut
 *  · breath: whip becomes a dip, dips are slow 'breath' dips. */
export type PlayedTransition = 'cut' | 'fade' | 'dip' | 'whip' | 'glitch' | 'breath';
export function mapTransition(pack: TransitionPack, t: 'cut' | 'fade' | 'dip' | 'whip'): PlayedTransition {
  if (t === 'cut') return 'cut';
  const allowed = TRANSITION_PACKS[pack] ?? TRANSITION_PACKS.clean;
  switch (pack) {
    case 'glitch': return t === 'whip' ? 'whip' : 'glitch';
    case 'breath': return t === 'fade' ? 'fade' : 'breath';
    case 'hard': return t === 'fade' ? 'dip' : t;
    default: return allowed.includes(t) ? t : 'fade';
  }
}
