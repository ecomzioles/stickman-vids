import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { fail } from './errors.ts';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
/** Bump when render/audio code changes in a way that must invalidate caches. */
export const CODE_VERSION = '1.0.0';

const ConfigSchema = z.object({
  fps: z.number().int().min(24).max(60),
  width: z.number().int(), height: z.number().int(),
  preRollSec: z.number().min(0).max(2),
  sceneLeadSec: z.number().min(0).max(1),
  sceneTailFrames: z.number().int().min(0),
  endHoldSec: z.number().min(0).max(5),
  targets: z.object({ lufs: z.number(), truePeakDb: z.number(), lufsTolerance: z.number(), wpmMin: z.number(), wpmMax: z.number() }).strict(),
  limits: z.object({ maxSceneSec: z.number(), minSceneFrames: z.number(), maxCaptionWords: z.number(), minCaptionFrames: z.number(), maxEpisodeSec: z.number(), minEpisodeSec: z.number() }).strict(),
  safeZones: z.object({ top: z.number(), bottom: z.number(), right: z.number(), left: z.number() }).strict(),
  render: z.object({ crf: z.number(), pixelFormat: z.string(), x264Preset: z.string(), concurrency: z.union([z.literal('auto'), z.number().int().min(1)]), scale: z.union([z.literal(1), z.literal(2)]).optional() }).strict(),
  qa: z.object({ freezeSeconds: z.number(), blackSeconds: z.number(), avDurationToleranceMs: z.number() }).strict(),
  audio: z.object({ bedGain: z.number().min(0.2).max(0.8) }).strict(),
  writer: z.object({ model: z.string() }).strict(),
  timeouts: z.object({ renderMs: z.number(), ffmpegMs: z.number(), voiceMs: z.number() }).strict(),
  bannedTerms: z.array(z.string()),
}).strict();
export type StudioConfig = z.infer<typeof ConfigSchema>;

let cached: StudioConfig | null = null;
export function loadConfig(): StudioConfig {
  if (cached) return cached;
  const file = path.join(ROOT, 'studio.config.json');
  let raw: unknown;
  try { raw = JSON.parse(readFileSync(file, 'utf8')); } catch (e) {
    fail('E_CONFIG', 'validate', `studio.config.json could not be read: ${(e as Error).message}`, 'Restore studio.config.json from git', e);
  }
  const r = ConfigSchema.safeParse(raw);
  if (!r.success) {
    const lines = r.error.issues.slice(0, 10).map(i => `studio.config.json › ${i.path.join(' › ')}: ${i.message}`);
    fail('E_CONFIG', 'validate', lines.join('\n'), 'Fix the keys listed above (unknown keys are not allowed)');
  }
  cached = r.data;
  // banned.json (owner-extendable originality / brand-safety list) is merged into bannedTerms
  try {
    const b = JSON.parse(readFileSync(path.join(ROOT, 'banned.json'), 'utf8')) as Record<string, unknown>;
    const extra = Object.entries(b).filter(([k, v]) => !k.startsWith('_') && Array.isArray(v)).flatMap(([, v]) => v as string[]);
    cached.bannedTerms = [...new Set([...cached.bannedTerms, ...extra.map(t => t.toLowerCase())])];
  } catch { /* banned.json is optional */ }
  return cached;
}
