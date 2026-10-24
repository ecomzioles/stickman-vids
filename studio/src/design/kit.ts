// src/design/kit.ts -- the V2 variation engine. Every episode draws a STYLE KIT from these pools; the kit is
// stored in the episode (series.kit) and in the premise ledger. Rules:
//  - a new story never repeats the full combination of any of the last 5 episodes;
//  - a PART n+1 keeps its arc's grade and character (continuity) and varies the rest.
// Pure data + a seeded picker; rendering and sound read these ids.
import { LOOK_NAMES, type LookName } from './looks.ts';

export const KIT_POOLS = {
  /** colour grade = a look from looks.ts (cold blue = ice, sodium amber = sodium, sickly green = toxic,
   *  red emergency = crimson, grey dawn = dawn, monochrome + accent = noir; plus midnight (brand) and vhs) */
  grade: LOOK_NAMES,
  captionAccent: ['amber', 'lime', 'cyan', 'red', 'paper'] as const,
  captionEntrance: ['pop', 'rise', 'type'] as const,
  ruleCard: ['stamp', 'sticky', 'terminal', 'plaque'] as const,
  locationSet: ['apartment', 'service', 'nightshift', 'home', 'outside'] as const,
  transitionPack: ['clean', 'hard', 'glitch', 'breath'] as const,
  character: ['hoodie', 'hair', 'tall'] as const,
  bed: ['drone', 'hum', 'wind', 'rain', 'tape', 'pulse', 'sea', 'forest', 'house', 'hospital', 'church'] as const,
  sting: ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8'] as const,
};

export type CaptionAccent = typeof KIT_POOLS.captionAccent[number];
export type CaptionEntrance = typeof KIT_POOLS.captionEntrance[number];
export type RuleCardStyle = typeof KIT_POOLS.ruleCard[number];
export type LocationSet = typeof KIT_POOLS.locationSet[number];
export type TransitionPack = typeof KIT_POOLS.transitionPack[number];
export type CharacterVariant = typeof KIT_POOLS.character[number];
export type BedTexture = typeof KIT_POOLS.bed[number];
export type Sting = typeof KIT_POOLS.sting[number];

export interface StyleKit {
  grade: LookName;
  captionAccent: CaptionAccent;
  captionEntrance: CaptionEntrance;
  ruleCard: RuleCardStyle;
  locationSet: LocationSet;
  transitionPack: TransitionPack;
  character: CharacterVariant;
  bed: BedTexture;
  sting: Sting;
}

export const CAPTION_ACCENT_HEX: Record<CaptionAccent, string> = {
  amber: '#F6A94A', lime: '#B6F23A', cyan: '#7FE3FF', red: '#FF4B3E', paper: '#F4F1EA',
};

/** Scene kinds that belong to each location set (the writer must mostly use these). */
export const LOCATION_SCENES: Record<LocationSet, string[]> = {
  apartment: ['bedroom', 'window', 'door', 'doorSide', 'hallway', 'elevator', 'stairwell', 'bathroom', 'closet', 'mirror'],
  service: ['basementCorridor', 'laundryRoom', 'parkingGarage', 'stairwell', 'elevator', 'switch'],
  nightshift: ['lobbyDesk', 'securityMonitors', 'intercomPanel', 'hallway', 'elevator', 'door'],
  home: ['kitchenNight', 'atticHatch', 'bedroom', 'bathroom', 'closet', 'window', 'door', 'mirror'],
  outside: ['rooftop', 'street', 'busInterior', 'building', 'parkingGarage'],
};

/** Transitions allowed by each pack (cut is always allowed). */
export const TRANSITION_PACKS: Record<TransitionPack, ('cut' | 'fade' | 'dip' | 'whip')[]> = {
  clean: ['cut', 'fade'], hard: ['cut', 'dip', 'whip'], glitch: ['cut', 'whip'], breath: ['cut', 'dip', 'fade'],
};

export const kitKey = (k: StyleKit) => [k.grade, k.captionAccent, k.captionEntrance, k.ruleCard, k.locationSet, k.transitionPack, k.character, k.bed, k.sting].join('|');

/** mulberry32: small deterministic PRNG */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export interface PickKitOpts {
  seed: number;
  /** kits of previous episodes, newest first */
  recent: StyleKit[];
  /** continuing arc: keep these from the arc's kit */
  continueFrom?: StyleKit | null;
  /** owner's preferred grade for a new story ("auto" = rotate) */
  preferGrade?: string | null;
}

/** Draw a kit that differs from each of the last 5 kits in its full combination, and (for a new story)
 *  uses a grade and location set not used by the previous story. */
export function pickKit(o: PickKitOpts): StyleKit {
  const r = rng(o.seed);
  const pick = <T,>(xs: readonly T[], avoid: T[] = []) => { const pool = xs.filter(x => !avoid.includes(x)); const p = pool.length ? pool : xs; return p[Math.floor(r() * p.length)]; };
  const last5 = o.recent.slice(0, 5).map(kitKey);
  const prev = o.recent[0];
  for (let attempt = 0; attempt < 200; attempt++) {
    const cont = o.continueFrom;
    const grade = cont ? cont.grade
      : (o.preferGrade && o.preferGrade !== 'auto' && (LOOK_NAMES as readonly string[]).includes(o.preferGrade)) ? o.preferGrade as LookName
      : pick(KIT_POOLS.grade, o.recent.slice(0, 4).map(k => k.grade));
    const kit: StyleKit = {
      grade,
      captionAccent: pick(KIT_POOLS.captionAccent, prev ? [prev.captionAccent] : []),
      captionEntrance: pick(KIT_POOLS.captionEntrance, prev ? [prev.captionEntrance] : []),
      ruleCard: pick(KIT_POOLS.ruleCard, prev ? [prev.ruleCard] : []),
      locationSet: cont ? cont.locationSet : pick(KIT_POOLS.locationSet, prev ? [prev.locationSet] : []),
      transitionPack: pick(KIT_POOLS.transitionPack, prev ? [prev.transitionPack] : []),
      character: cont ? cont.character : pick(KIT_POOLS.character, prev ? [prev.character] : []),
      bed: pick(KIT_POOLS.bed, prev ? [prev.bed] : []),
      sting: pick(KIT_POOLS.sting, o.recent.slice(0, 2).map(k => k.sting)),
    };
    if (!last5.includes(kitKey(kit))) return kit;
  }
  throw new Error('pickKit: could not find an unused combination');
}

export const DEFAULT_KIT: StyleKit = { grade: 'midnight', captionAccent: 'amber', captionEntrance: 'pop', ruleCard: 'stamp', locationSet: 'apartment', transitionPack: 'clean', character: 'hoodie', bed: 'drone', sting: 's1' };
