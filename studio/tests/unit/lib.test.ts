import { test, expect } from 'vitest';
import { numberToWords, timeToWords, parseVo } from '../../src/text/spoken.ts';
import { alignWords, rescaleToAudio, validateTimings, type TimedWord } from '../../src/timing/align.ts';
import { buildChunks, activeToken, DEFAULT_CHUNK_OPTS, type TokTiming } from '../../src/timing/captions.ts';
import { compileTimeline, DEFAULT_CFG, narrationBlocks, type EpisodeInput } from '../../src/timing/timeline.ts';
import { mulberry32, fakeTiming } from '../helpers.ts';

test('numberToWords / timeToWords', () => {
  expect(numberToWords(13)).toEqual(['thirteen']);
  expect(numberToWords(33)).toEqual(['thirty', 'three']);
  expect(numberToWords(305)).toEqual(['three', 'hundred', 'five']);
  expect(timeToWords(3, 7)).toEqual(['three', 'oh', 'seven']);
  expect(timeToWords(3, 33)).toEqual(['three', 'thirty', 'three']);
  expect(timeToWords(12, 0)).toEqual(['twelve', "o'clock"]);
});

test('parseVo: times, numbers, punctuation, overrides, pauses', () => {
  const p = parseVo('At 3:07 AM, your phone lights up. One new message... from the building.');
  expect(p.tokens.map(t => t.display).slice(0, 4)).toEqual(['At', '3:07', 'AM', 'your']);
  expect(p.tokens[2].clauseEnd).toBe(true);
  expect(p.spoken.join(' ').startsWith('at three oh seven am your phone')).toBe(true);
  expect(p.tokens.find(t => t.display.endsWith('…'))).toBeTruthy();
  const q = parseVo('Never press {13|thirteen}.', { pauseSec: 0.8 });
  expect(q.spoken).toEqual(['never', 'press', 'thirteen']);
  expect(q.ttsText).toMatch(/<break time="0\.8s" \/>$/);
  const r = parseVo('Rule 3. Take the stairs at 2:40.');
  expect(r.spoken.slice(0, 3)).toEqual(['rule', 'three', 'take']);
  expect(r.spoken.join(' ').endsWith('at two forty')).toBe(true);
  expect(parseVo('   ').tokens.length).toBe(0);
  const s = parseVo('It’s late — too late.');
  expect(s.spoken).toEqual(["it's", 'late', 'too', 'late']);
});

test('align: exact, dropped, extra, digits, split numerals', () => {
  const script = parseVo('At 3:07 AM your phone lights up. One new message. Do not press 13.').spoken;
  const exact = fakeTiming(script);
  let r = alignWords(script, exact);
  expect(r.matchRate).toBe(1); expect(validateTimings(r.words, 20)).toEqual([]);
  const hyp = exact.filter((_, i) => ![3, 9, 14].includes(i));
  hyp.splice(5, 0, { w: 'break', start: hyp[4].end, end: hyp[4].end + 0.01 }, { w: 'time', start: hyp[4].end + 0.01, end: hyp[4].end + 0.02 });
  r = alignWords(script, hyp);
  expect(r.matchRate > 0.8 && r.interpolated === 3).toBe(true);
  expect(validateTimings(r.words, 20)).toEqual([]);
  expect(r.words.length).toBe(script.length);
  const asr: TimedWord[] = [
    { w: 'At', start: 0.2, end: 0.4 }, { w: '3:07', start: 0.4, end: 1.2 }, { w: 'AM', start: 1.2, end: 1.5 },
    { w: 'your', start: 1.6, end: 1.8 }, { w: 'phone', start: 1.8, end: 2.2 }, { w: 'lights', start: 2.2, end: 2.6 }, { w: 'up', start: 2.6, end: 2.8 },
    { w: 'One', start: 3.2, end: 3.4 }, { w: 'new', start: 3.4, end: 3.6 }, { w: 'message', start: 3.6, end: 4.1 },
    { w: 'Do', start: 4.5, end: 4.6 }, { w: 'not', start: 4.6, end: 4.8 }, { w: 'press', start: 4.8, end: 5.1 }, { w: '13', start: 5.1, end: 5.6 },
  ];
  r = alignWords(script, asr);
  expect(r.matchRate).toBe(1);
  expect(Math.abs(r.words[1].start - 0.4) < 1e-9 && r.words[3].end <= 1.2 + 1e-9).toBe(true);
});

test('align: fuzz 300 runs keeps invariants', () => {
  const rnd = mulberry32(42);
  const base = parseVo("Imagine your elevator has a button that wasn't there yesterday. At two fourteen your phone lights up. Do not press thirteen.").spoken;
  for (let run = 0; run < 300; run++) {
    let hyp = fakeTiming(base);
    hyp = hyp.filter(() => rnd() > 0.12);
    hyp = hyp.flatMap(w => rnd() < 0.05 ? [w, { ...w, w: 'uh' }] : [w]);
    hyp = hyp.map(w => rnd() < 0.05 ? { ...w, w: w.w + 's' } : w);
    if (!hyp.length) continue;
    const r = alignWords(base, hyp);
    expect(r.words.length).toBe(base.length);
    expect(validateTimings(r.words, 40)).toEqual([]);
  }
});

test('rescaleToAudio fixes global drift', () => {
  const w = fakeTiming(['a', 'bb', 'ccc']);
  const scaled = rescaleToAudio(w, w[2].end * 1.5 + 0.15);
  expect(Math.abs(scaled[2].end - w[2].end * 1.5) < 1e-6).toBe(true);
});

test('captions: balanced chunks, karaoke, no orphans, scene-bounded', () => {
  const sp = parseVo('Imagine your elevator has a button that was not there yesterday. At 2:14 your phone lights up.');
  const t = fakeTiming(sp.spoken);
  let k = 0; const toks: TokTiming[] = [];
  for (const d of sp.tokens) { toks.push({ display: d.display, startSec: t[k].start, endSec: t[k + d.spoken.length - 1].end, sentenceEnd: d.sentenceEnd, clauseEnd: d.clauseEnd, keyword: d.keyword, sceneId: 'a' }); k += d.spoken.length; }
  const chunks = buildChunks(toks, DEFAULT_CHUNK_OPTS, { a: 400 });
  for (const c of chunks) {
    expect(c.tokens.length >= 1 && c.tokens.length <= 3).toBe(true);
    expect(c.tokens.map(x => x.text).join(' ').length <= 18 || c.tokens.length === 1).toBe(true);
    expect(c.toFrame - c.fromFrame >= DEFAULT_CHUNK_OPTS.minFrames).toBe(true);
  }
  for (let i = 1; i < chunks.length; i++) expect(chunks[i].fromFrame >= chunks[i - 1].fromFrame && chunks[i - 1].toFrame <= chunks[i].fromFrame + 1).toBe(true);
  const orphans = chunks.filter(c => c.tokens.length === 1 && !/\d/.test(c.tokens[0].text));
  expect(orphans.length).toBeLessThanOrEqual(1);
  const c0 = chunks[0];
  expect(activeToken(c0, c0.fromFrame - 1)).toBe(-1);
  expect(activeToken(c0, c0.tokens[c0.tokens.length - 1].startFrame)).toBe(c0.tokens.length - 1);
});

export function makeEpisode(rnd: () => number, nScenes: number): EpisodeInput {
  const phrases = ['Imagine the lights go out.', 'Your phone buzzes twice.', 'Rule one. Never open the door.', 'At 2:40 the hallway goes quiet.', 'Something knocks. Once. Twice.', 'You do not breathe.', 'Then the screen shows a photo of you.'];
  const kinds = ['bedroom', 'door', 'phone.thread', 'hallway', 'building', 'bathroom'];
  const scenes = Array.from({ length: nScenes }, (_, i) => ({
    id: `s${i}`, scene: kinds[Math.floor(rnd() * kinds.length)], vo: phrases[Math.floor(rnd() * phrases.length)] + ' ' + phrases[Math.floor(rnd() * phrases.length)],
    clock: i < nScenes / 2 ? '2:14' : '2:40', clockFlash: rnd() < 0.3, pauseSec: rnd() < 0.2 ? 0.6 : undefined,
    ...(rnd() < 0.4 ? { ruleChip: { n: i + 1, text: 'NEVER OPEN THE DOOR' } } : {}),
    ...(rnd() < 0.3 ? { knock: ['KNOCK.', 'KNOCK.', 'KNOCK.'] } : {}),
    ...(rnd() < 0.3 ? { phone: { thread: [{ dir: 'in' as const, text: 'Hi' }, { dir: 'in' as const, typing: true }, { dir: 'in' as const, text: 'Listen.' }] } } : {}),
  }));
  return { series: { tag: 'THE BUILDING', night: 1, unit: 'APT 12B', nextTime: '2:41 AM' }, scenes,
    poll: { question: 'STAIRS OR ELEVATOR?', vo: 'So where do you go? The stairs... or the elevator?', a: { label: 'STAIRS', icon: 'stairs', color: 'blue' }, b: { label: 'ELEVATOR', icon: 'elevator', color: 'orange' } },
    teaser: { vo: 'Follow for night two.' } };
}
export function wordsFor(ep: EpisodeInput) {
  const blocks = narrationBlocks(ep).map(b => b.parsed);
  const spoken = blocks.flatMap(b => b.spoken);
  const breaks: Record<number, number> = {}; let off = 0;
  ep.scenes.forEach((s, i) => { off += blocks[i].spoken.length; if (s.pauseSec) breaks[off - 1] = s.pauseSec; });
  return fakeTiming(spoken, breaks);
}

test('timeline: invariants on 300 random episodes', () => {
  const rnd = mulberry32(7);
  for (let run = 0; run < 300; run++) {
    const ep = makeEpisode(rnd, 4 + Math.floor(rnd() * 9));
    const tl = compileTimeline(ep, wordsFor(ep));
    expect(tl.scenes[0].from).toBe(0);
    for (let i = 0; i < tl.scenes.length; i++) {
      const s = tl.scenes[i]; expect(s.dur).toBeGreaterThanOrEqual(DEFAULT_CFG.minSceneFrames);
      const nextFrom = i + 1 < tl.scenes.length ? tl.scenes[i + 1].from : tl.poll.from;
      expect(s.from + s.dur).toBe(nextFrom);
    }
    expect(tl.poll.from < tl.teaser.from && tl.teaser.from < tl.totalFrames).toBe(true);
    for (const c of tl.cues) { const s = tl.scenes.find(x => x.id === c.sceneId)!; expect(c.frame >= s.from && c.frame < s.from + s.dur).toBe(true); }
    for (const e of tl.sfx) expect(e.frame >= 0 && e.frame < tl.totalFrames).toBe(true);
    for (const ch of tl.chunks) expect(ch.fromFrame >= 0 && ch.toFrame > ch.fromFrame && ch.toFrame <= tl.totalFrames).toBe(true);
    for (let i = 1; i < tl.chunks.length; i++) expect(tl.chunks[i - 1].toFrame).toBeLessThanOrEqual(tl.chunks[i].fromFrame);
    expect(tl.sfx.map(e => e.frame)).toEqual([...tl.sfx.map(e => e.frame)].sort((a, b) => a - b));
  }
});

test('timeline: wrong word count and bad anchors fail loudly', () => {
  const ep = makeEpisode(mulberry32(1), 4);
  expect(() => compileTimeline(ep, wordsFor(ep).slice(1))).toThrow(/expected \d+ timed words/);
  ep.scenes[0].ruleChip = { n: 1, text: 'X', at: 'banana' };
  expect(() => compileTimeline(ep, wordsFor(ep))).toThrow(/bad anchor/);
});

test('timeline: knock hits land on the spoken word "knock"', () => {
  const ep = makeEpisode(mulberry32(3), 4);
  ep.scenes[1] = { id: 'k', scene: 'door', vo: 'Then it happens. Knock. Knock. Knock.', clock: '2:40', knock: ['KNOCK.', 'KNOCK.', 'KNOCK.'] };
  const words = wordsFor(ep);
  const tl = compileTimeline(ep, words);
  const sc = tl.scenes[1];
  const knocks = tl.cues.filter(c => c.kind === 'knock' && c.sceneId === 'k');
  expect(knocks.length).toBe(3);
  expect(knocks[0].frame).toBe(sc.wordFrames[3]);
  expect(knocks[2].frame).toBe(sc.wordFrames[5]);
});
