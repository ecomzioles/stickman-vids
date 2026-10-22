import type { TimedWord } from '../timing/align.ts';
import type { VoiceLock } from '../schema/voiceLock.ts';
export interface SynthResult { audio: Uint8Array; ext: 'mp3' | 'wav'; words?: TimedWord[]; source: 'provider' | 'none'; requests: number }
export interface Provider { name: string; synth(ttsText: string, lock: VoiceLock, ctx: { outDir: string; hash: string }): Promise<SynthResult> }
