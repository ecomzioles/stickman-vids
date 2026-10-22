import { fail } from '../../core/errors.ts';
import { withRetry } from '../../core/run.ts';
import { charsToWords } from '../measure.ts';
import type { Provider } from '../types.ts';

/** Direct ElevenLabs HTTP provider (needs ELEVENLABS_API_KEY and network access to api.elevenlabs.io). */
export const elevenlabs: Provider = {
  name: 'elevenlabs',
  async synth(text, lock) {
    const key = process.env.ELEVENLABS_API_KEY;
    if (!key) fail('E_VOICE_KEY', 'voice', 'ELEVENLABS_API_KEY is not set', 'Put ELEVENLABS_API_KEY=... in .env, or set voice.lock.json "mode" to "composio" (default) or "recorded"');
    if (text.length > 4500) fail('E_NARRATION_TOO_LONG', 'voice', `Narration is ${text.length} characters (max 4500)`, 'Shorten the script (about 170 spoken words is the target)');
    const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(lock.voiceId)}/with-timestamps?output_format=mp3_44100_128`;
    const body = JSON.stringify({ text, model_id: lock.modelId, voice_settings: lock.settings, seed: lock.seed });
    const json: any = await withRetry(async () => {
      const r = await fetch(url, { method: 'POST', headers: { 'xi-api-key': key!, 'content-type': 'application/json' }, body, signal: AbortSignal.timeout(120_000) });
      if (!r.ok) { const e: any = new Error(`ElevenLabs HTTP ${r.status}: ${(await r.text().catch(() => '')).slice(0, 400)}`); e.status = r.status; throw e; }
      return r.json();
    }, { label: 'elevenlabs', retryable: (e: any) => [408, 429, 500, 502, 503, 504].includes(e?.status) || e?.name === 'TimeoutError' || e?.code === 'ECONNRESET' })
      .catch((e: any) => {
        if (e?.status === 401) fail('E_VOICE_KEY', 'voice', 'ElevenLabs rejected the API key', 'Check ELEVENLABS_API_KEY in .env', e);
        if (e?.status === 402 || /quota|credit/i.test(e?.message ?? '')) fail('E_VOICE_QUOTA', 'voice', 'ElevenLabs credits exhausted; nothing was changed', 'Add credits or switch to mode "composio" / "recorded"', e);
        if (e?.status === 404) fail('E_VOICE_NOT_FOUND', 'voice', `Voice ${lock.voiceId} not found on this account`, 'Run `npm run voice:pick` and choose a voice in your library', e);
        if (e?.status === 422) fail('E_VOICE_PROVIDER', 'voice', `ElevenLabs rejected the request: ${e.message}`, 'Check voice.lock.json settings ranges (0-1, speed 0.7-1.2)', e);
        fail('E_VOICE_UNAVAILABLE', 'voice', `ElevenLabs request failed after retries: ${e?.message}`, 'Check your internet connection and ElevenLabs status, then re-run', e);
      });
    const a = json.alignment ?? json.normalized_alignment;
    const words = a ? charsToWords(a.characters, a.character_start_times_seconds, a.character_end_times_seconds) : undefined;
    return { audio: Uint8Array.from(Buffer.from(json.audio_base64, 'base64')), ext: 'mp3', words, source: words ? 'provider' : 'none', requests: 1 };
  },
};
