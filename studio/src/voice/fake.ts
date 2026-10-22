// src/voice/fake.ts  (dependency-free; tested)  TEST / DRY-RUN ONLY. Never a production voice.
import type { TimedWord } from '../timing/align.ts';

export interface FakeSynth { wav: Uint8Array; words: TimedWord[]; durationSec: number; sampleRate: number }

/** Deterministic "speech-like" tone bursts, one per word, with exact timings. Mono 16-bit PCM WAV. */
export function fakeSynth(ttsText: string, sampleRate = 48000): FakeSynth {
  const parts = ttsText.split(/(<break time="[\d.]+s" \/>)/g);
  const words: TimedWord[] = []; const segs: { s: number; e: number }[] = [];
  let t = 0.1;
  for (const part of parts) {
    const br = /^<break time="([\d.]+)s" \/>$/.exec(part);
    if (br) { t += parseFloat(br[1]); continue; }
    for (const raw of part.split(/\s+/).filter(Boolean)) {
      const w = raw.replace(/[^A-Za-z0-9'…?!.,;:]/g, '');
      const clean = w.replace(/[.,;:!?…]+$/g, '');
      if (!clean) continue;
      const d = 0.07 * clean.length + 0.05;
      words.push({ w: clean, start: t, end: t + d }); segs.push({ s: t, e: t + d });
      t += d + 0.08 + (/[.?!…]$/.test(w) ? 0.3 : /[,;:]$/.test(w) ? 0.12 : 0);
    }
  }
  const total = Math.ceil((t + 0.3) * sampleRate);
  const pcm = new Int16Array(total);
  for (const { s, e } of segs) {
    const a = Math.floor(s * sampleRate), b = Math.floor(e * sampleRate), n = b - a;
    for (let i = 0; i < n; i++) {
      const env = Math.min(1, i / (0.01 * sampleRate), (n - i) / (0.01 * sampleRate));
      const ph = (2 * Math.PI * 110 * i) / sampleRate;
      const v = (Math.sin(ph) + 0.5 * Math.sin(2 * ph) + 0.25 * Math.sin(3 * ph)) * 0.25 * env;
      pcm[a + i] = Math.max(-1, Math.min(1, v)) * 32767;
    }
  }
  const header = new ArrayBuffer(44); const dv = new DataView(header);
  const wr = (o: number, str: string) => [...str].forEach((c, i) => dv.setUint8(o + i, c.charCodeAt(0)));
  wr(0, 'RIFF'); dv.setUint32(4, 36 + pcm.byteLength, true); wr(8, 'WAVE'); wr(12, 'fmt ');
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, sampleRate, true);
  dv.setUint32(28, sampleRate * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); wr(36, 'data'); dv.setUint32(40, pcm.byteLength, true);
  const wav = new Uint8Array(44 + pcm.byteLength); wav.set(new Uint8Array(header), 0); wav.set(new Uint8Array(pcm.buffer), 44);
  return { wav, words, durationSec: total / sampleRate, sampleRate };
}
