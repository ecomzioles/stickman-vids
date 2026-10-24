// src/timing/captions.ts  (dependency-free; tested)
// Groups word-timed display tokens into 2-3 word caption chunks using a small dynamic program,
// so chunks are balanced (target ~2.3 words, like the reference), break at clauses/pauses,
// and never end on a dangling function word when avoidable.

export interface TokTiming {
  display: string; startSec: number; endSec: number;
  sentenceEnd: boolean; clauseEnd: boolean; keyword: boolean; sceneId: string;
}
export interface CaptionToken { text: string; startFrame: number; endFrame: number }
export interface CaptionChunk { sceneId: string; fromFrame: number; toFrame: number; tokens: CaptionToken[] }
export interface ChunkOpts { fps: number; maxWords: number; maxChars: number; breakGapSec: number; minFrames: number; tailSec: number; targetWords: number }

export const DEFAULT_CHUNK_OPTS: ChunkOpts = { fps: 30, maxWords: 3, maxChars: 18, breakGapSec: 0.35, minFrames: 8, tailSec: 0.25, targetWords: 2.3 };

const FUNCTION_WORDS = new Set(['a','an','the','of','to','in','on','at','is','and','or','but','your','my','you','it','its','for','with','from','if','that','this','as','by','be','are','was','into']);

const len = (t: TokTiming[]) => t.reduce((a, x) => a + x.display.length, 0) + Math.max(0, t.length - 1);

function splitSentence(tok: TokTiming[], o: ChunkOpts): TokTiming[][] {
  const n = tok.length;
  const best: number[] = new Array(n + 1).fill(Infinity);
  const from: number[] = new Array(n + 1).fill(-1);
  best[0] = 0;
  for (let j = 1; j <= n; j++) {
    for (let i = Math.max(0, j - o.maxWords); i < j; i++) {
      const seg = tok.slice(i, j);
      if (len(seg) > o.maxChars && seg.length > 1) continue;
      const w = seg.length;
      let cost = 0.5 + 0.35 * (w - o.targetWords) ** 2;
      const last = seg[w - 1];
      const isEnd = j === n;
      if (!isEnd && FUNCTION_WORDS.has(last.display.toLowerCase().replace(/[^a-z']/g, ''))) cost += 0.8;
      if (!isEnd && last.clauseEnd) cost -= 0.6;
      if (!isEnd && tok[j].startSec - last.endSec > o.breakGapSec) cost -= 0.8;
      // a clause break INSIDE a chunk reads badly
      for (let q = 0; q < w - 1; q++) if (seg[q].clauseEnd) cost += 0.9;
      if (w === 1 && !(seg[0].keyword || n === 1)) cost += 0.9;
      if (best[i] + cost < best[j]) { best[j] = best[i] + cost; from[j] = i; }
    }
    if (!Number.isFinite(best[j])) { best[j] = best[j - 1] + 5; from[j] = j - 1; }
  }
  const out: TokTiming[][] = [];
  for (let j = n; j > 0; j = from[j]) out.unshift(tok.slice(from[j], j));
  return out;
}

export function buildChunks(all: TokTiming[], o: ChunkOpts, sceneEndFrame: Record<string, number>): CaptionChunk[] {
  const chunks: CaptionChunk[] = [];
  let idx = 0;
  while (idx < all.length) {
    const sceneId = all[idx].sceneId;
    const sceneToks: TokTiming[] = [];
    while (idx < all.length && all[idx].sceneId === sceneId) sceneToks.push(all[idx++]);
    let sent: TokTiming[] = [];
    const flush = () => {
      if (!sent.length) return;
      for (const seg of splitSentence(sent, o)) {
        chunks.push({
          sceneId, fromFrame: Math.round(seg[0].startSec * o.fps), toFrame: 0,
          tokens: seg.map(t => ({ text: t.display, startFrame: Math.round(t.startSec * o.fps), endFrame: Math.round(t.endSec * o.fps) })),
        });
      }
      sent = [];
    };
    for (const t of sceneToks) { sent.push(t); if (t.sentenceEnd) flush(); }
    flush();
  }
  for (let c = 0; c < chunks.length; c++) {
    const cur = chunks[c];
    const lastTok = cur.tokens[cur.tokens.length - 1];
    const next = chunks[c + 1];
    const tailFrames = Math.round(o.tailSec * o.fps);
    let to = lastTok.endFrame + tailFrames;
    if (next && next.sceneId === cur.sceneId && next.fromFrame - lastTok.endFrame <= Math.round(o.breakGapSec * o.fps)) to = next.fromFrame;
    else if (next && next.sceneId === cur.sceneId) to = Math.min(to, next.fromFrame);
    to = Math.min(to, sceneEndFrame[cur.sceneId] ?? to);
    cur.toFrame = Math.max(to, cur.fromFrame + o.minFrames);
    // two chunks aligned to the same frame: give this one a frame and start the next one after it (QA C6)
    if (next && next.fromFrame <= cur.fromFrame) next.fromFrame = cur.fromFrame + 1;
    if (next && cur.toFrame > next.fromFrame) cur.toFrame = Math.max(next.fromFrame, cur.fromFrame + 1);
    // the minimum display time must never carry a caption past its own scene (QA C5)
    const end = sceneEndFrame[cur.sceneId];
    if (end !== undefined && cur.toFrame > end) cur.toFrame = Math.max(cur.fromFrame + 1, end);
  }
  return chunks;
}

/** Index of the token that should be highlighted at `frame` (karaoke): the latest token that has started. */
export function activeToken(chunk: CaptionChunk, frame: number): number {
  let a = -1;
  for (let i = 0; i < chunk.tokens.length; i++) if (frame >= chunk.tokens[i].startFrame) a = i;
  return a;
}
