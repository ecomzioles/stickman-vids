// Pure timing helpers for the AutoVid compositor (no React, no DOM) — unit-tested in tests/autovid-timing.test.ts.
import type { AutoVidEpisode, CensorEntry, Line, Shot } from './types.ts';

export const DEFAULT_CLIP_IN = 0.3;
export const DEFAULT_CENSOR_WORD = 'PLACEHOLDER';
/** Speech starts this long into a shot. */
export const SPEECH_LEAD = 0.12;
/** Words are spread over this share of the shot's duration. */
export const SPEECH_SPAN = 0.92;
/** With recorded dialogue (`audioDur`), words start this long into the shot and are spread to the end of the audio. */
export const AUDIO_LEAD = 0.08;
/** Seconds per weight unit used to decide whether a line is too long for its shot (weight = letters + 2 per word). */
export const SECONDS_PER_WEIGHT = 0.06;

export interface ShotRange {
  index: number;
  shot: Shot;
  /** First frame (inclusive). */
  from: number;
  /** Length in frames (>= 1). */
  frames: number;
  /** Start / end in seconds, derived from the frame grid. */
  start: number;
  end: number;
}

/** Frame ranges for every shot. Boundaries are rounded from cumulative seconds so rounding never drifts. */
export function shotRanges(shots: Shot[], fps: number): ShotRange[] {
  const out: ShotRange[] = [];
  let acc = 0;
  let prevEnd = 0;
  shots.forEach((shot, index) => {
    acc += Math.max(0, shot.dur);
    const end = Math.max(prevEnd + 1, Math.round(acc * fps));
    out.push({ index, shot, from: prevEnd, frames: end - prevEnd, start: prevEnd / fps, end: end / fps });
    prevEnd = end;
  });
  return out;
}

export function totalFrames(shots: Shot[], fps: number): number {
  const r = shotRanges(shots, fps);
  return r.length ? r[r.length - 1].from + r[r.length - 1].frames : 1;
}

/** Lowercase letters/digits/apostrophes only, for matching censor entries. */
export function normalizeWord(w: string): string {
  return w.toLowerCase().replace(/[’`]/g, "'").replace(/[^a-z0-9']/g, '').replace(/^'+|'+$/g, '');
}

/** Display form of a spoken word: uppercase letters/digits/apostrophes/inner hyphens; punctuation dropped (as in the reference). */
export function displayWord(w: string): string {
  const cleaned = w.replace(/[’`]/g, "'").replace(/[^\p{L}\p{N}'-]/gu, '').replace(/^['-]+|['-]+$/g, '');
  return cleaned.toUpperCase();
}

export function censorSubstitute(word: string, censor: CensorEntry[] | undefined, fallback = DEFAULT_CENSOR_WORD): string | null {
  if (!censor?.length) return null;
  const n = normalizeWord(word);
  if (!n) return null;
  for (const c of censor) {
    const target = typeof c === 'string' ? c : c.word;
    if (normalizeWord(target) === n) return (typeof c === 'string' ? fallback : c.as ?? fallback).toUpperCase();
  }
  return null;
}

export interface LineWord { spoken: string; text: string; weight: number }

/** Split a line into caption words, applying censor substitution. Weight is by the spoken word's character count. */
export function lineWords(line: Line, censorWord = DEFAULT_CENSOR_WORD): LineWord[] {
  return line.text.split(/\s+/).filter(Boolean).map(spoken => {
    const sub = censorSubstitute(spoken, line.censor, censorWord);
    const text = sub ?? displayWord(spoken);
    const letters = normalizeWord(spoken).replace(/'/g, '').length;
    return { spoken, text, weight: Math.max(1, letters) + 2 };
  }).filter(w => w.text.length > 0);
}

export function requiredSeconds(words: LineWord[]): number {
  return words.reduce((s, w) => s + w.weight, 0) * SECONDS_PER_WEIGHT;
}

export interface CaptionWord {
  text: string;
  /** Seconds. */
  start: number;
  end: number;
  /** Frames: shown on [from, to). */
  from: number;
  to: number;
  /** Shot number (n) the line belongs to. */
  shot: number;
  speaker: string;
}

/**
 * Estimated word timings for the whole episode.
 * - Speech starts 0.12 s into the shot (or later, if the previous line carried over into this shot).
 * - Words are spaced by character weight across dur × 0.92.
 * - Shots with recorded dialogue (`audioDur`): words start 0.08 s in and are spaced across [0.08 s, audioDur] (the audio
 *   plays from the shot start), and the last word holds at least until the shot ends.
 * - A line longer than its shot carries over into the following consecutive film shots that have no line of their own.
 * - Each word stays up until the next one starts; the last word holds until the line's window ends.
 * - Captions never run into a card.
 */
export function wordTimings(ep: Pick<AutoVidEpisode, 'shots' | 'fps' | 'censorWord'>): CaptionWord[] {
  const fps = ep.fps;
  const ranges = shotRanges(ep.shots, fps);
  const total = ranges.length ? ranges[ranges.length - 1].end : 0;
  const out: CaptionWord[] = [];
  let carry = 0; // end (s) of the previous line
  for (let i = 0; i < ranges.length; i++) {
    const r = ranges[i];
    const shot = r.shot;
    if (shot.kind !== 'shot' || !shot.line || !shot.line.text?.trim()) continue;
    const words = lineWords(shot.line, ep.censorWord ?? DEFAULT_CENSOR_WORD);
    if (!words.length) continue;
    const audioDur = typeof shot.audioDur === 'number' && shot.audioDur > 0 ? shot.audioDur : null;
    const audioEnd = audioDur !== null ? r.start + Math.max(audioDur, AUDIO_LEAD + 0.05 * words.length) : 0;
    const need = requiredSeconds(words);
    // extend over following shots without a line while the line does not fit
    let k = i;
    const fits = (end: number) => (audioDur !== null ? end >= audioEnd : (end - r.start) * SPEECH_SPAN >= need);
    while (!fits(ranges[k].end) && k + 1 < ranges.length) {
      const nx = ranges[k + 1].shot;
      if (nx.kind !== 'shot' || (nx.line && nx.line.text?.trim())) break;
      k++;
    }
    const rangeEnd = ranges[k].end;
    // never run into a card that follows the range (flashes are fine: captions sit over everything)
    let hardEnd = total;
    for (let j = k + 1; j < ranges.length; j++) {
      if (ranges[j].shot.kind === 'card') { hardEnd = ranges[j].start; break; }
      if (ranges[j].shot.kind === 'shot') break;
    }
    let start: number, end: number, hold: number;
    if (audioDur !== null) {
      // the audio starts with the shot, so the captions do too (an earlier line that ran long is cut back below)
      start = r.start + AUDIO_LEAD;
      // squeeze rather than run under the next line (its audio cuts this one off there too)
      let nextLine = total;
      for (let j = i + 1; j < ranges.length; j++) {
        const sj = ranges[j].shot;
        if (sj.kind === 'shot' && sj.line && sj.line.text?.trim()) { nextLine = ranges[j].start + AUDIO_LEAD; break; }
      }
      end = Math.min(audioEnd, hardEnd, nextLine);
      hold = Math.min(Math.max(end, r.end), hardEnd);
    } else {
      start = Math.max(r.start + SPEECH_LEAD, carry);
      const span = (rangeEnd - r.start) * SPEECH_SPAN;
      end = Math.min(start + span, rangeEnd + SPEECH_LEAD, hardEnd);
      hold = end;
    }
    if (end <= start) continue;
    const totalW = words.reduce((s, w) => s + w.weight, 0);
    let acc = 0;
    const starts = words.map(w => { const t = start + ((end - start) * acc) / totalW; acc += w.weight; return t; });
    words.forEach((w, wi) => {
      const ws = starts[wi];
      const we = wi + 1 < words.length ? starts[wi + 1] : hold;
      out.push({ text: w.text, start: ws, end: we, from: Math.round(ws * fps), to: Math.round(we * fps), shot: shot.n, speaker: shot.line!.speaker });
    });
    carry = hold;
    i = Math.max(i, k); // shots covered by the carry have no line anyway
  }
  // frame-level: no overlaps, no zero-length words (drop words that round to nothing)
  const clean: CaptionWord[] = [];
  for (const w of out) {
    const prev = clean[clean.length - 1];
    if (prev && prev.to > w.from) prev.to = w.from;
    if (prev && prev.to <= prev.from) clean.pop();
    clean.push({ ...w });
  }
  return clean.filter(w => w.to > w.from);
}

/** The caption word visible at a frame, or null. */
export function captionAt(words: CaptionWord[], frame: number): CaptionWord | null {
  let lo = 0, hi = words.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const w = words[mid];
    if (frame < w.from) hi = mid - 1;
    else if (frame >= w.to) lo = mid + 1;
    else return w;
  }
  return null;
}

/** Approximate advance widths (em) of Montserrat Black uppercase glyphs — fallback when no DOM measurer is given. */
const BLACK_EM: Record<string, number> = {
  A: 0.80, B: 0.77, C: 0.74, D: 0.82, E: 0.68, F: 0.66, G: 0.79, H: 0.84, I: 0.35, J: 0.58, K: 0.79, L: 0.62, M: 0.97,
  N: 0.84, O: 0.86, P: 0.75, Q: 0.86, R: 0.76, S: 0.67, T: 0.66, U: 0.81, V: 0.79, W: 1.15, X: 0.77, Y: 0.74, Z: 0.70,
  "'": 0.28, '.': 0.30, '!': 0.33, '?': 0.62, '-': 0.45, ' ': 0.27,
};
export function approxTextWidth(text: string, fontSize: number, letterSpacingEm = 0): number {
  let em = 0;
  for (const ch of text) em += (BLACK_EM[ch.toUpperCase()] ?? 0.72) + letterSpacingEm;
  return em * fontSize;
}

/** Font size for a caption word: the base size, or smaller so the word fits within maxWidth. */
export function fitFontSize(text: string, base: number, maxWidth: number, measure: (t: string, size: number) => number = approxTextWidth): number {
  const w = measure(text, base);
  if (w <= maxWidth || w <= 0) return base;
  return Math.floor(base * (maxWidth / w) * 100) / 100;
}

export function dbToGain(db: number): number {
  return Math.pow(10, db / 20);
}

export interface ShotAudio {
  /** Shot number. */
  n: number;
  src: string;
  /** First frame (the shot's start). */
  from: number;
  /** How long the audio may play, in frames: its length (`audioDur`) or, if unknown, until the next audio line / the end. */
  frames: number;
  /** Frames during which someone is audibly speaking (for music ducking). */
  speaking: number;
}

/**
 * Dialogue audio per shot. Each plays from its shot's start (it may run past the shot, over following shots), but is
 * cut where the next shot with audio starts so two lines never overlap.
 */
export function shotAudio(shots: Shot[], fps: number): ShotAudio[] {
  const ranges = shotRanges(shots, fps);
  const total = ranges.length ? ranges[ranges.length - 1].from + ranges[ranges.length - 1].frames : 0;
  const withAudio = ranges.filter(r => r.shot.kind === 'shot' && r.shot.audio);
  return withAudio.map((r, i) => {
    const shot = r.shot as Extract<Shot, { kind: 'shot' }>;
    const limit = (i + 1 < withAudio.length ? withAudio[i + 1].from : total) - r.from;
    const known = typeof shot.audioDur === 'number' && shot.audioDur > 0 ? Math.ceil(shot.audioDur * fps) : null;
    const frames = Math.max(1, Math.min(limit, known ?? limit));
    const speaking = Math.max(1, Math.min(frames, known ?? r.frames));
    return { n: shot.n, src: shot.audio!, from: r.from, frames, speaking };
  });
}
