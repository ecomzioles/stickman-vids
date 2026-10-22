import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { StudioError } from '../../core/errors.ts';
import { writeAtomic } from '../../core/run.ts';
import type { Provider } from '../types.ts';

/**
 * Composio handoff provider. The node pipeline cannot reach Composio itself, so it writes the exact
 * ElevenLabs request to voice/tts-request.json and stops with E_VOICE_PENDING (exit 10). The automation
 * agent runs ELEVENLABS_TEXT_TO_SPEECH via Composio with those arguments, then
 * `npm run voice:import -- <episode> <s3url>` stores voice/raw.mp3 + raw.hash, and the build resumes.
 * The hash ties the imported take to this exact text + voice lock, so a stale take is never reused.
 */
export const composio: Provider = {
  name: 'composio',
  async synth(text, lock, ctx) {
    const dir = path.join(ctx.outDir, 'voice');
    const raw = path.join(dir, 'raw.mp3'), stamp = path.join(dir, 'raw.hash');
    if (existsSync(raw) && existsSync(stamp) && readFileSync(stamp, 'utf8').trim() === ctx.hash) {
      return { audio: new Uint8Array(readFileSync(raw)), ext: 'mp3', source: 'none', requests: 1 };
    }
    if (text.length > 4500) throw new StudioError('E_NARRATION_TOO_LONG', 'voice', `Narration is ${text.length} characters (max 4500)`, 'Shorten the script');
    const request = {
      tool: 'ELEVENLABS_TEXT_TO_SPEECH',
      // the managed Composio account rejects/ignores `speed`; pacing comes from breaths in the text instead
      arguments: { voice_id: lock.voiceId, text, model_id: lock.modelId, seed: lock.seed, voice_settings: { stability: lock.settings.stability, similarity_boost: lock.settings.similarity_boost, style: lock.settings.style, use_speaker_boost: lock.settings.use_speaker_boost }, output_format: 'mp3_44100_128' },
      hash: ctx.hash,
      characters: text.length,
      estimatedCostUsd: Math.round((text.length / 1000) * 0.1 * 1000) / 1000,
      then: `npm run voice:import -- ${path.basename(ctx.outDir)} "<data.file.s3url>"`,
    };
    await writeAtomic(path.join(dir, 'tts-request.json'), JSON.stringify(request, null, 2));
    throw new StudioError('E_VOICE_PENDING', 'voice',
      `The narration needs one ElevenLabs take via Composio (${text.length} characters, about $${request.estimatedCostUsd.toFixed(2)}). Request written to ${path.relative(process.cwd(), path.join(dir, 'tts-request.json'))}`,
      `Run the Composio tool ELEVENLABS_TEXT_TO_SPEECH with "arguments" from tts-request.json, then: ${request.then}`);
  },
};
