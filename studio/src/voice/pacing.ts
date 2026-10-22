// src/voice/pacing.ts  (no external deps; tested)
// Breath / pacing pass (brief §4.6). Measures the real pause after every word from the audio itself
// (low-energy run between two aligned words), then flags:
//   - a sentence end followed by a pause shorter than 120 ms (rushed: no breath between sentences)
//   - any pause longer than 1.4 s (dead air)
// When flagged, adjustBreaks() rewrites the TTS text once: a short <break> after rushed sentence ends, and
// shorter/removed breaks where the pause ran long. The take is never time-stretched to fix pacing.
import type { TimedWord } from '../timing/align.ts';

export const PACING = { minSentencePauseSec: 0.12, maxPauseSec: 1.4, addBreakSec: 0.35 };

export interface PauseInfo { i: number; word: string; sentenceEnd: boolean; pauseSec: number }
export interface PacingReport {
  pauses: { sentenceEnds: number; medianSentencePauseSec: number; minSentencePauseSec: number; maxPauseSec: number };
  rushed: PauseInfo[]; long: PauseInfo[]; pass: boolean;
}

/** 10 ms frame levels in dBFS */
export function frameDb(x: Float32Array, sr: number): Float32Array {
  const hop = Math.round(0.01 * sr), n = Math.floor(x.length / hop), o = new Float32Array(n);
  for (let k = 0; k < n; k++) { let e = 0; for (let i = k * hop; i < (k + 1) * hop; i++) e += x[i] * x[i]; o[k] = 10 * Math.log10(e / hop + 1e-12); }
  return o;
}

/** Pause after each word: the longest run of quiet frames (below speech level - 30 dB, or below -50 dBFS)
 *  inside [end_i - 0.08, start_{i+1} + 0.08]. */
export function measurePauses(words: TimedWord[], x: Float32Array, sr: number, sentenceEnd: boolean[]): PauseInfo[] {
  const db = frameDb(x, sr);
  const sorted = Array.from(db).filter(v => v > -70).sort((a, b) => a - b);
  const ref = sorted.length ? sorted[Math.floor(sorted.length * 0.9)] : -20;
  const quiet = (k: number) => db[k] < Math.max(ref - 30, -50) || db[k] < -50;
  const out: PauseInfo[] = [];
  for (let i = 0; i + 1 < words.length; i++) {
    const a = Math.max(0, Math.floor((words[i].end - 0.08) * 100)), b = Math.min(db.length - 1, Math.ceil((words[i + 1].start + 0.08) * 100));
    let best = 0, run = 0;
    for (let k = a; k <= b; k++) { run = quiet(k) ? run + 1 : 0; best = Math.max(best, run); }
    out.push({ i, word: words[i].w, sentenceEnd: !!sentenceEnd[i], pauseSec: +(best * 0.01).toFixed(2) });
  }
  return out;
}

export function pacingReport(p: PauseInfo[]): PacingReport {
  const se = p.filter(x => x.sentenceEnd).map(x => x.pauseSec).sort((a, b) => a - b);
  const rushed = p.filter(x => x.sentenceEnd && x.pauseSec < PACING.minSentencePauseSec);
  const long = p.filter(x => x.pauseSec > PACING.maxPauseSec);
  return {
    pauses: { sentenceEnds: se.length, medianSentencePauseSec: se.length ? se[Math.floor(se.length / 2)] : 0, minSentencePauseSec: se[0] ?? 0, maxPauseSec: Math.max(0, ...p.map(x => x.pauseSec)) },
    rushed, long, pass: rushed.length === 0 && long.length === 0,
  };
}

/** Which spoken-word indices end a sentence, given each block's tokens (last spoken word of a sentence-final token). */
export function sentenceEnds(blocks: { tokens: { spoken: string[]; sentenceEnd: boolean }[] }[]): boolean[] {
  const out: boolean[] = [];
  for (const b of blocks) for (const t of b.tokens) t.spoken.forEach((_, k) => out.push(t.sentenceEnd && k === t.spoken.length - 1));
  return out;
}

/**
 * Rewrite the TTS text for one regeneration: after the k-th sentence end that was rushed insert a break,
 * and shorten an explicit break that sits where a pause ran long (or drop it when it is short already).
 * Sentence ends are counted on . ? ! … in the TTS text, which is how parseVo writes them.
 */
export function adjustBreaks(ttsText: string, report: PacingReport, allEnds: boolean[]): { text: string; changes: string[] } {
  const changes: string[] = [];
  const rushedOrd = new Set<number>(), longOrd = new Set<number>();
  let ord = -1; const ordOf = new Map<number, number>();
  allEnds.forEach((e, i) => { if (e) ordOf.set(i, ++ord); });
  for (const r of report.rushed) { const o = ordOf.get(r.i); if (o !== undefined) rushedOrd.add(o); }
  for (const l of report.long) { const o = ordOf.get(l.i); if (o !== undefined) longOrd.add(o); }
  let k = -1;
  // split into words keeping break tags as single tokens
  const parts = ttsText.match(/<break time="[\d.]+s" \/>|\S+/g) ?? [];
  const out: string[] = [];
  for (let j = 0; j < parts.length; j++) {
    const w = parts[j];
    if (w.startsWith('<break')) {
      const sec = parseFloat(/"([\d.]+)s"/.exec(w)![1]);
      if (longOrd.has(k)) {
        const nsec = Math.max(0, +(sec - 0.6).toFixed(1));
        changes.push(`sentence ${k + 1}: break ${sec}s -> ${nsec ? nsec + 's' : 'removed'} (pause ran long)`);
        if (nsec > 0) out.push(`<break time="${nsec.toFixed(1)}s" />`);
        longOrd.delete(k);
      } else out.push(w);
      continue;
    }
    out.push(w);
    if (/[.?!…]$/.test(w)) {
      k++;
      const nextIsBreak = parts[j + 1]?.startsWith('<break');
      if (rushedOrd.has(k) && !nextIsBreak) { out.push(`<break time="${PACING.addBreakSec.toFixed(2)}s" />`); changes.push(`sentence ${k + 1} ("${w}"): added a ${PACING.addBreakSec}s break (pause was rushed)`); }
      if (longOrd.has(k) && !nextIsBreak && /…$/.test(w)) { out[out.length - 1] = w.replace(/…$/, '.'); changes.push(`sentence ${k + 1}: ellipsis -> full stop (pause ran long)`); longOrd.delete(k); }
    }
  }
  return { text: out.join(' '), changes };
}
