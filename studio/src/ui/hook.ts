// src/ui/hook.ts -- timing of the frame-0 hook card, accent ownership and re-hook beats (pure; tested).
// Shared by the renderer and the QA probes so both agree on when captions are hidden.
import type { Timeline } from '../timing/timeline.ts';

export const HOOK_EXIT_FRAMES = 9;
const SENTENCE_END = /[.!?…]["'’”)]*$/;

/** Frames [0, hold) show the hook card fully; [hold, hold + HOOK_EXIT_FRAMES) animate it away.
 *  hold = the end of the first spoken sentence (clamped to 1.5-4.5 s). Null when the episode has no hook. */
export function hookWindow(tl: Pick<Timeline, 'hook' | 'chunks' | 'scenes' | 'fps'>): { hold: number; end: number } | null {
  if (!tl.hook?.screen?.trim()) return null;
  const first = tl.scenes[0]?.id;
  const chunks = tl.chunks.filter(c => c.sceneId === first);
  const endChunk = chunks.find(c => SENTENCE_END.test(c.tokens[c.tokens.length - 1]?.text ?? '')) ?? chunks[chunks.length - 1];
  const raw = endChunk ? endChunk.toFrame : Math.round(3 * tl.fps);
  const hold = Math.max(Math.round(1.5 * tl.fps), Math.min(Math.round(4.5 * tl.fps), raw));
  return { hold, end: hold + HOOK_EXIT_FRAMES };
}

/** Caption chunks whose middle falls inside the hook card are not drawn (the card carries the line). */
export function captionHiddenByHook(tl: Pick<Timeline, 'hook' | 'chunks' | 'scenes' | 'fps'>, frame: number): boolean {
  // V3: the hook card shows the title only, so narration captions always play
  void tl; void frame;
  return false;
}

export type AccentOwner = 'hook' | 'rule' | 'caption';
/** Exactly one element carries the kit accent at any frame: the hook card, then a centred rule card, then the caption. */
export function accentOwner(tl: Pick<Timeline, 'hook' | 'chunks' | 'scenes' | 'fps' | 'cues'>, frame: number): AccentOwner {
  const w = hookWindow(tl);
  if (w && frame < w.end) return 'hook';
  for (const c of tl.cues) {
    if (c.kind !== 'ruleChip' || frame < c.frame) continue;
    const dock = Number(c.args.dockAfterFrames ?? 48);
    const sc = tl.scenes.find(s => s.id === c.sceneId);
    if (sc && frame < sc.from + sc.dur && frame - c.frame < dock + 12) return 'rule';
  }
  return 'caption';
}

export const REHOOK_FRAMES = 14;
/** Local frame inside the re-hook beat of a scene marked rehook:true (null outside the beat). */
export function rehookAt(tl: Pick<Timeline, 'scenes'>, frame: number): { sceneId: string; d: number; hasRule: boolean } | null {
  for (const s of tl.scenes) {
    if (!(s.spec as { rehook?: boolean }).rehook) continue;
    const d = frame - s.from;
    if (d >= 0 && d < REHOOK_FRAMES && d < s.dur) return { sceneId: s.id, d, hasRule: !!s.spec.ruleChip };
  }
  return null;
}
