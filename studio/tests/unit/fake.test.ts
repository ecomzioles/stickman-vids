import { test, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fakeSynth } from '../../src/voice/fake.ts';
import { parseVo } from '../../src/text/spoken.ts';
import { alignWords } from '../../src/timing/align.ts';

test('fakeSynth: word count equals script spoken words, valid wav, exact durations', () => {
  const p = parseVo('At 3:07 AM, your phone lights up. Never press 13... Nothing.', { pauseSec: 0.8 });
  const f = fakeSynth(p.ttsText);
  expect(f.words.length).toBe(p.spoken.length);
  const r = alignWords(p.spoken, f.words); expect(r.matchRate).toBe(1);
  const dir = mkdtempSync(join(tmpdir(), 'fk-')); const file = join(dir, 'a.wav'); writeFileSync(file, f.wav);
  const dur = parseFloat(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString());
  expect(Math.abs(dur - f.durationSec)).toBeLessThan(0.01);
  expect(f.words[f.words.length - 1].end).toBeGreaterThan(3);
});
