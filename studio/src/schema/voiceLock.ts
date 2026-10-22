import { z } from 'zod';

export const VoiceLockSchema = z.object({
  version: z.literal(1),
  mode: z.enum(['composio', 'elevenlabs', 'openai', 'recorded']),
  voiceId: z.string().min(1),
  voiceName: z.string().optional(),
  modelId: z.string().min(1),
  settings: z.object({
    stability: z.number().min(0).max(1), similarity_boost: z.number().min(0).max(1),
    style: z.number().min(0).max(1), use_speaker_boost: z.boolean(), speed: z.number().min(0.7).max(1.2),
  }).strict(),
  seed: z.number().int().min(0),
  instructions: z.string().optional(),
  file: z.string().optional(),
  alignment: z.enum(['provider', 'forced', 'asr', 'auto']).default('auto'),
  asr: z.string().default('auto'),
  master: z.object({ preRollSec: z.number().min(0).max(2), denoise: z.boolean(), tempo: z.number().min(0.7).max(1.2).default(1) }).strict(),
  targets: z.object({ f0MedianHz: z.tuple([z.number(), z.number()]), wpm: z.tuple([z.number(), z.number()]) }).strict(),
  fingerprint: z.object({ f0Median: z.number(), f0P10: z.number(), f0P90: z.number(), wpm: z.number(), episode: z.string().optional() }).strict().nullable(),
  createdAt: z.string(),
}).strict();
export type VoiceLock = z.infer<typeof VoiceLockSchema>;
