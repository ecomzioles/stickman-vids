export type Stage =
  | 'doctor' | 'validate' | 'write' | 'script' | 'voice' | 'align' | 'timeline'
  | 'sfx' | 'audio' | 'render' | 'mix' | 'mux' | 'qa' | 'publish' | 'series';

export class StudioError extends Error {
  constructor(
    public code: string,
    public stage: Stage,
    message: string,
    public remedy: string,
    public cause?: unknown,
    public details?: unknown,
  ) {
    super(message);
    this.name = 'StudioError';
  }
  toJSON() {
    return {
      code: this.code, stage: this.stage, message: this.message, remedy: this.remedy, details: this.details,
      cause: this.cause instanceof Error ? { message: this.cause.message, stack: this.cause.stack } : this.cause,
    };
  }
}

export function fail(code: string, stage: Stage, message: string, remedy: string, cause?: unknown, details?: unknown): never {
  throw new StudioError(code, stage, message, remedy, cause, details);
}

export const EXIT: Record<Stage, number> = {
  doctor: 3, validate: 2, write: 4, script: 2, voice: 4, align: 4, timeline: 2,
  sfx: 5, audio: 5, render: 5, mix: 5, mux: 5, qa: 6, publish: 4, series: 2,
};

/** Exit code for an error: StudioError -> by stage (some codes override), anything else -> 1. */
export function exitCodeFor(e: unknown): number {
  if (!(e instanceof StudioError)) return 1;
  if (e.code === 'E_INTERRUPTED') return 130;
  if (e.code === 'E_VOICE_PENDING') return 10;
  if (e.code === 'E_STORY_PENDING') return 11;
  if (e.code === 'E_STORY_GATE') return 3;
  if (e.code.startsWith('E_EPISODE') || e.code === 'E_BANNED_TERM' || e.code === 'E_SCENE_UNKNOWN' || e.code === 'E_TIMELINE_ANCHOR') return 2;
  if (e.code === 'E_FFMPEG_MISSING' || e.code === 'E_NODE_VERSION' || e.code === 'E_FONT_MISSING' || e.code === 'E_BROWSER' || e.code === 'E_DISK') return 3;
  return EXIT[e.stage] ?? 1;
}
