// episode.json for "Animated Auto Vids" — see reference/animated-auto/CONTRACT.md.

export type ShotKind = 'shot' | 'card' | 'flash';
export type ShotSize = 'ECU' | 'CU' | 'MCU' | 'MS' | 'FS' | 'WS' | 'INSERT';
export type ShotAngle = 'eye' | 'low' | 'high' | 'ots' | 'pov';

export interface CastMember {
  id: string;
  name: string;
  /** Full visual description, reused verbatim in every prompt. */
  sheet: string;
  voice: string;
}

export interface SetSheet {
  id: string;
  sheet: string;
  lighting: string;
}

/** A censored word: either the word itself (shown as the default substitute) or `{ word, as }`. */
export type CensorEntry = string | { word: string; as?: string };

export interface Line {
  speaker: string;
  text: string;
  censor?: CensorEntry[];
}

interface ShotBase {
  n: number;
  kind: ShotKind;
  /** Seconds on screen (0.2–4.5). */
  dur: number;
}

export interface FilmShot extends ShotBase {
  kind: 'shot';
  set?: string;
  cast?: string[];
  size?: ShotSize | string;
  angle?: ShotAngle | string;
  /** push-in | pull-out | pan-left | pan-right | tilt-up | tilt-down | whip | shake | static (also: track, orbit, tilt; "slow …" = gentler). */
  camera?: string;
  action?: string;
  line?: Line | null;
  sfx?: string[];
  /** Path relative to the episode dir, filled in by the shot generator. */
  clip?: string | null;
  /** Second within the clip to start from (default 0.3). */
  clipIn?: number;
  /** FREE mode: 9:16 still image (relative to the episode dir), animated with a camera move when there is no usable clip. */
  still?: string | null;
  /** FREE mode: the shot's dialogue audio (e.g. Kokoro TTS wav), played from the shot's start. */
  audio?: string | null;
  /** Length of `audio` in seconds; captions are spread over it when present. */
  audioDur?: number | null;
}

export interface CardShot extends ShotBase {
  kind: 'card';
  text: string;
}

export interface FlashShot extends ShotBase {
  kind: 'flash';
}

export type Shot = FilmShot | CardShot | FlashShot;

export interface Music {
  mood?: string;
  gainDb?: number;
  /** Optional music file, relative to the episode dir (served via staticFile). */
  file?: string | null;
}

export interface Cost {
  veoSeconds: number;
  usd: number;
}

export interface AutoVidEpisode {
  id: string;
  format: 'autovid';
  title: string;
  hook?: string;
  /** Watermark text. */
  handle: string;
  /** Draw the watermark (default false). */
  watermark?: boolean;
  fps: number;
  width: number;
  height: number;
  cast: CastMember[];
  sets: SetSheet[];
  shots: Shot[];
  music?: Music | null;
  cost?: Cost;
  /** Optional caption substitute for censored words (default PLACEHOLDER). */
  censorWord?: string;
}

export interface AutoVidProps {
  episode: AutoVidEpisode;
  [key: string]: unknown;
}
