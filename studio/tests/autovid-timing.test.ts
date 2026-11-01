import { describe, expect, it } from 'vitest';
import {
  approxTextWidth, captionAt, censorSubstitute, displayWord, fitFontSize, lineWords, shotRanges, totalFrames, wordTimings, SPEECH_LEAD, SPEECH_SPAN,
} from '../src/autovid/timing.ts';
import type { Shot } from '../src/autovid/types.ts';

const film = (n: number, dur: number, text?: string, speaker = 'hero', censor: string[] = []): Shot =>
  ({ n, kind: 'shot', dur, line: text ? { speaker, text, censor } : null });

describe('shotRanges', () => {
  it('lays shots back to back on the frame grid without drift', () => {
    const shots: Shot[] = [film(1, 0.7), film(2, 0.27), { n: 3, kind: 'card', dur: 0.6, text: 'x' }, { n: 4, kind: 'flash', dur: 0.15 }, film(5, 1.33)];
    const r = shotRanges(shots, 30);
    expect(r.map(x => x.from)).toEqual([0, 21, 29, 47, 52]);
    expect(r.map(x => x.frames)).toEqual([21, 8, 18, 5, 40]);
    expect(totalFrames(shots, 30)).toBe(Math.round((0.7 + 0.27 + 0.6 + 0.15 + 1.33) * 30));
    for (let i = 1; i < r.length; i++) expect(r[i].from).toBe(r[i - 1].from + r[i - 1].frames);
  });
  it('gives every shot at least one frame', () => {
    const r = shotRanges([film(1, 0.01), film(2, 0.01)], 30);
    expect(r.every(x => x.frames >= 1)).toBe(true);
  });
});

describe('censor + display words', () => {
  it('substitutes censored words (case/punctuation insensitive)', () => {
    expect(censorSubstitute('Idiot!', ['idiot'])).toBe('PLACEHOLDER');
    expect(censorSubstitute('idiot', [{ word: 'Idiot', as: 'clown' }])).toBe('CLOWN');
    expect(censorSubstitute('broke', ['idiot'])).toBeNull();
    expect(censorSubstitute('idiot', ['idiot'], 'BEEP')).toBe('BEEP');
  });
  it('uppercases and drops punctuation but keeps apostrophes', () => {
    expect(displayWord("We've")).toBe("WE'VE");
    expect(displayWord('home,')).toBe('HOME');
    expect(displayWord('can...')).toBe('CAN');
    expect(displayWord('"Kai!"')).toBe('KAI');
  });
  it('splits a line and applies the substitute', () => {
    const w = lineWords({ speaker: 'x', text: 'Walk home, you broke idiot', censor: ['idiot'] });
    expect(w.map(x => x.text)).toEqual(['WALK', 'HOME', 'YOU', 'BROKE', 'PLACEHOLDER']);
    expect(w[4].weight).toBe(5 + 2); // weighted by the spoken word
  });
});

describe('wordTimings', () => {
  it('starts 0.12 s into the shot and spreads words over dur × 0.92 by character weight', () => {
    const words = wordTimings({ fps: 30, shots: [film(1, 3, 'I love you')] });
    expect(words.map(w => w.text)).toEqual(['I', 'LOVE', 'YOU']);
    expect(words[0].start).toBeCloseTo(SPEECH_LEAD, 6);
    const end = SPEECH_LEAD + 3 * SPEECH_SPAN;
    expect(words[2].end).toBeCloseTo(end, 6);
    // weights 3, 6, 5 of 14
    expect(words[1].start).toBeCloseTo(SPEECH_LEAD + (3 * SPEECH_SPAN * 3) / 14, 6);
    expect(words[2].start).toBeCloseTo(SPEECH_LEAD + (3 * SPEECH_SPAN * 9) / 14, 6);
  });
  it('has no gaps inside a line and no overlaps anywhere', () => {
    const words = wordTimings({ fps: 30, shots: [film(1, 1.2, 'Hands off the paint'), film(2, 0.8, 'No way'), film(3, 2, 'You know him?')] });
    for (let i = 1; i < words.length; i++) {
      expect(words[i].from).toBeGreaterThanOrEqual(words[i - 1].to);
      if (words[i].shot === words[i - 1].shot) expect(words[i].from).toBe(words[i - 1].to);
    }
    expect(words.every(w => w.to > w.from)).toBe(true);
  });
  it('carries a long line into the following shot(s) without a line', () => {
    const shots: Shot[] = [film(1, 0.5, 'I love you but you were my placeholder'), film(2, 0.6), film(3, 2.0), film(4, 1, 'Next')];
    const words = wordTimings({ fps: 30, shots });
    const line1 = words.filter(w => w.shot === 1);
    expect(line1).toHaveLength(8);
    // ran past the end of shot 1 into shot 2/3
    expect(line1[line1.length - 1].start).toBeGreaterThan(0.5);
    const next = words.find(w => w.shot === 4)!;
    expect(next.start).toBeGreaterThanOrEqual(line1[line1.length - 1].end - 1e-9);
  });
  it('does not carry into a shot that has its own line', () => {
    const words = wordTimings({ fps: 30, shots: [film(1, 0.5, 'I love you but you were my placeholder'), film(2, 1, 'Next one')] });
    const line1 = words.filter(w => w.shot === 1);
    expect(line1[line1.length - 1].end).toBeLessThanOrEqual(0.5 + SPEECH_LEAD + 1e-9);
    expect(words.find(w => w.shot === 2)!.start).toBeCloseTo(0.5 + SPEECH_LEAD, 6);
  });
  it('never runs into a card', () => {
    const words = wordTimings({ fps: 30, shots: [film(1, 1, 'Walk home, you broke idiot', 'x', ['idiot']), { n: 2, kind: 'card', dur: 0.6, text: '4 YEARS LATER...' }] });
    expect(words[words.length - 1].text).toBe('PLACEHOLDER');
    expect(words[words.length - 1].to).toBeLessThanOrEqual(30);
  });
  it('uses the episode censor word', () => {
    const words = wordTimings({ fps: 30, censorWord: 'clown', shots: [film(1, 2, 'you idiot', 'x', ['idiot'])] });
    expect(words.map(w => w.text)).toEqual(['YOU', 'CLOWN']);
  });
});

describe('captionAt', () => {
  it('returns the word whose [from, to) holds the frame', () => {
    const words = wordTimings({ fps: 30, shots: [film(1, 2, 'Marry me')] });
    expect(captionAt(words, 0)).toBeNull();
    expect(captionAt(words, words[0].from)!.text).toBe('MARRY');
    expect(captionAt(words, words[1].from)!.text).toBe('ME');
    expect(captionAt(words, words[1].to)).toBeNull();
  });
});

describe('fitFontSize', () => {
  it('keeps the base size for normal words and shrinks long ones to 86% width', () => {
    const max = 1080 * 0.86;
    expect(fitFontSize('HEY', 64, max)).toBe(64);
    const long = 'SUPERCALIFRAGILISTICEXPIALIDOCIOUS';
    const size = fitFontSize(long, 64, max);
    expect(size).toBeLessThan(64);
    expect(approxTextWidth(long, size)).toBeLessThanOrEqual(max + 0.5);
  });
  it('uses a custom measurer when given', () => {
    expect(fitFontSize('ABCD', 100, 200, (t, s) => t.length * s)).toBe(50);
  });
});
