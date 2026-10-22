import { fail } from '../../core/errors.ts';
import { withRetry } from '../../core/run.ts';
import type { Provider } from '../types.ts';

export const openai: Provider = {
  name: 'openai',
  async synth(text, lock) {
    const key = process.env.OPENAI_API_KEY;
    if (!key) fail('E_VOICE_KEY', 'voice', 'OPENAI_API_KEY is not set', 'Put OPENAI_API_KEY=... in .env or switch voice.lock.json mode');
    const input = text.replace(/<break time="[\d.]+s" \/>/g, '…\n');
    const instructions = lock.instructions ?? 'A calm adult male narrator telling a frightening true story at night, close to the microphone, low and unhurried, restrained, with natural breaths and slight tension. Do not shout. Do not sound like an announcer.';
    const buf = await withRetry(async () => {
      const r = await fetch('https://api.openai.com/v1/audio/speech', { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ model: lock.modelId, voice: lock.voiceId, input, instructions, response_format: 'wav' }), signal: AbortSignal.timeout(120_000) });
      if (!r.ok) { const e: any = new Error(`OpenAI HTTP ${r.status}`); e.status = r.status; throw e; }
      return new Uint8Array(await r.arrayBuffer());
    }, { label: 'openai', retryable: (e: any) => [408, 429, 500, 502, 503, 504].includes(e?.status) || e?.name === 'TimeoutError' })
      .catch((e: any) => fail(e?.status === 401 ? 'E_VOICE_KEY' : 'E_VOICE_PROVIDER', 'voice', `OpenAI speech failed: ${e?.message}`, 'Check OPENAI_API_KEY and network, then re-run', e));
    return { audio: buf, ext: 'wav', source: 'none', requests: 1 };
  },
};
