// src/schema/v2rules.ts -- the V2 episode envelope and story-logic rules (HUSHFLOOR V2 §1-§3).
// Pure functions over a parsed Episode; used by semantic validation in writer mode and by the story engine.
import type { Episode } from './episode.ts';
import { parseVo } from '../text/spoken.ts';

export const ENVELOPE = {
  words: { target: [250, 380], hard: [200, 420] },
  storySec: { target: [100, 150], hard: [75, 180] },
  scenes: [14, 26],
  minClockValues: 5,
  rules: [3, 5],
  knockBeats: [2, 4],
  hookMaxWords: 9,
  maxStillSec: 9,
  wordsPerSec: 2.75,
} as const;

export const BANNED_OPENERS = /^(imagine|hey|hi|hello|welcome|you wake up|you woke up|let me|this is a story|today|have you ever|so,? |okay|picture this|once upon)/i;

/** generic lines that add no information or tension (critic flags them too) */
export const FILLER_PATTERNS: RegExp[] = [
  /\bsomething (is|feels|was) (wrong|off)\b/i, /\byou feel a chill\b/i, /\ba chill (runs|ran) down\b/i, /\byou have a bad feeling\b/i,
  /\bout of nowhere\b/i, /\bit was (so|very) scary\b/i, /\byou are (so )?scared\b/i, /\beverything (changes|changed)\b/i,
  /\bnothing will ever be the same\b/i, /\bthe air (feels|felt|grows|grew) (cold|heavy)\b/i, /\bthe silence is deafening\b/i,
  /\bblood runs cold\b/i, /\byour heart (pounds|races|is racing)\b/i,
];

export const NUM_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const STOP = new Set(['the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'on', 'at', 'is', 'it', 'you', 'your', 'not', 'never', 'do', 'dont', "don't", 'if', 'for', 'be', 'no', 'any', 'only', 'with', 'one', 'that', 'this']);

export const words = (t: string) => parseVo(t).spoken.length;
export const norm = (t: string) => t.toLowerCase().replace(/\{[^}]*\}/g, ' ').replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
export const firstSentence = (vo: string) => (vo.split(/(?<=[.?!…])\s/)[0] ?? '').trim();
const clockMin = (c: string) => { const [h, m] = c.split(':').map(Number); return h * 60 + m; };

export interface V2Result { errors: string[]; warnings: string[]; facts: { words: number; storySec: number; clockValues: number; rules: number; knockBeats: number; rehooks: number[] } }

/** Seconds at which each scene starts, by the 2.75 words/s estimate (the voice sets the real timing). */
export function sceneStarts(ep: Episode): { start: number[]; dur: number[]; storySec: number } {
  const start: number[] = [], dur: number[] = [];
  let t = 0;
  for (const s of ep.scenes) { start.push(t); const d = words(s.vo) / ENVELOPE.wordsPerSec + (s.pauseSec ?? 0); dur.push(d); t += d; }
  return { start, dur, storySec: t };
}

function ruleMentioned(vo: string, n: number, ruleText: string): boolean {
  const v = norm(vo);
  if (new RegExp(`\\brule (${n}|${NUM_WORDS[n]})\\b`).test(v)) return true;
  const keys = norm(ruleText).split(' ').filter(w => w.length > 3 && !STOP.has(w));
  return keys.some(k => new RegExp(`\\b${k.replace(/s$/, '')}`).test(v));
}

export function v2Checks(ep: Episode, file = 'episode.json'): V2Result {
  const errors: string[] = [], warnings: string[] = [];
  const at = (i: number, k = '') => `${file} › scenes[${i}]${k ? ' › ' + k : ''}`;
  const { start, dur, storySec } = sceneStarts(ep);
  const storyWords = ep.scenes.reduce((a, s) => a + words(s.vo), 0);
  const total = storyWords + words(ep.poll.vo) + words(ep.teaser.vo ?? '');

  // §1 envelope
  const [wl, wh] = ENVELOPE.words.hard, [tl, th] = ENVELOPE.words.target;
  if (total < wl || total > wh) errors.push(`${file}: ${total} spoken words; V2 episodes need ${tl}-${th} (hard limits ${wl}-${wh})`);
  else if (total < tl || total > th) warnings.push(`${file}: ${total} spoken words; target ${tl}-${th}`);
  const [sl, sh] = ENVELOPE.storySec.hard, [st, stt] = ENVELOPE.storySec.target;
  if (storySec < sl || storySec > sh) errors.push(`${file}: story runtime about ${storySec.toFixed(0)} s; must be ${sl}-${sh} s (target ${st}-${stt})`);
  else if (storySec < st || storySec > stt) warnings.push(`${file}: story runtime about ${storySec.toFixed(0)} s; target ${st}-${stt} s`);
  const [nl, nh] = ENVELOPE.scenes;
  if (ep.scenes.length < nl || ep.scenes.length > nh) errors.push(`${file} › scenes: V2 episodes use ${nl}-${nh} scenes (has ${ep.scenes.length})`);

  // clocks: at least 5 values, each jump explained
  const clocks = new Set(ep.scenes.map(s => s.clock));
  if (clocks.size < ENVELOPE.minClockValues) errors.push(`${file} › scenes: needs at least ${ENVELOPE.minClockValues} distinct clock values (has ${clocks.size})`);
  ep.scenes.forEach((s, i) => {
    if (i === 0) return;
    const jump = clockMin(s.clock) - clockMin(ep.scenes[i - 1].clock);
    if (jump > 2 && !s.clockReason) errors.push(`${at(i, 'clockReason')}: the clock jumps ${jump} minutes (${ep.scenes[i - 1].clock} → ${s.clock}); say why in clockReason and in the narration`);
  });

  // rules 3-5 + payoff
  const rules = ep.scenes.flatMap((s, i) => (s.ruleChip ? [{ n: s.ruleChip.n, text: s.ruleChip.text, i }] : []));
  // a "horror" episode is a straight scary story: no rule cards at all, and knocks are optional
  const horror = (ep.series as { format?: string }).format === 'horror';
  const [rl, rh] = horror ? [0, 0] : ENVELOPE.rules;
  if (rules.length < rl || rules.length > rh) errors.push(horror ? `${file}: horror episodes have no rule cards (has ${rules.length})` : `${file}: V2 episodes have ${rl}-${rh} rule chips (has ${rules.length})`);
  for (const r of rules) {
    const later = ep.scenes.map((s, i) => ({ s, i })).filter(x => x.i > r.i && (x.s.payoff ?? []).includes(r.n));
    if (!later.length) errors.push(`${at(r.i, 'ruleChip')}: rule ${r.n} ("${r.text}") is never paid off; mark the later scene that obeys, breaks or turns it with "payoff": [${r.n}]`);
    else if (!later.some(x => ruleMentioned(x.s.vo, r.n, r.text))) errors.push(`${at(later[0].i, 'vo')}: this scene pays off rule ${r.n} but the narration never refers to it ("rule ${NUM_WORDS[r.n]}" or its words)`);
  }
  ep.scenes.forEach((s, i) => { for (const n of s.payoff ?? []) if (!rules.some(r => r.n === n && r.i < i)) errors.push(`${at(i, 'payoff')}: pays off rule ${n}, which is not introduced before this scene`); });

  // knocks 2-4 beats, each with a cause
  const knockBeats = ep.scenes.map((s, i) => ({ s, i })).filter(x => x.s.knock?.length);
  const [kl, kh] = horror ? [0, ENVELOPE.knockBeats[1]] : ENVELOPE.knockBeats;
  if (knockBeats.length < kl || knockBeats.length > kh) errors.push(`${file}: V2 episodes have ${kl}-${kh} knock beats (has ${knockBeats.length})`);
  for (const k of knockBeats) if (!k.s.knock!.some(x => typeof x !== 'string' && x.cause)) errors.push(`${at(k.i, 'knock')}: every knock needs a story cause ("cause": who or what knocks and why; the audience learns it by the end or through a named open thread)`);

  // §3 hook
  const s1 = firstSentence(ep.scenes[0]?.vo ?? '');
  const hw = words(s1);
  if (hw > ENVELOPE.hookMaxWords) errors.push(`${at(0, 'vo')}: the hook sentence has ${hw} spoken words; max ${ENVELOPE.hookMaxWords}`);
  if (BANNED_OPENERS.test(s1)) errors.push(`${at(0, 'vo')}: the hook starts with a banned opener ("${s1.split(' ').slice(0, 3).join(' ')}…"); start mid-situation with the impossible fact`);
  if (!ep.hook?.screen) errors.push(`${file} › hook › screen: the on-screen hook line is required (the same words as the first sentence)`);
  else if (norm(ep.hook.screen) !== norm(s1)) errors.push(`${file} › hook › screen: must match the first spoken sentence ("${s1}")`);
  const sentences0 = (ep.scenes[0]?.vo ?? '').split(/(?<=[.?!…])\s/).filter(Boolean).length + (ep.scenes[1] ? 1 : 0);
  if (sentences0 < 2) errors.push(`${at(0, 'vo')}: the hook needs a second sentence that deepens the question`);

  // re-hooks near 40 % and 70 %
  const rehooks = ep.scenes.map((s, i) => ({ s, i })).filter(x => x.s.rehook).map(x => start[x.i] / Math.max(1, storySec));
  const near = (c: number) => rehooks.some(f => Math.abs(f - c) <= 0.12);
  if (!near(0.4) || !near(0.7)) errors.push(`${file}: needs mid-roll re-hooks ("rehook": true) near 40 % and 70 % of the runtime (found at ${rehooks.map(f => Math.round(f * 100) + '%').join(', ') || 'none'})`);

  // teaser must promise something specific
  const tz = norm(ep.teaser.vo ?? '');
  const generic = /^(follow( me)? for (more|part (two|2)|night \w+|the next one)|see you tomorrow|stay tuned)$/;
  const raw = (ep.teaser.vo ?? '').toLowerCase();
  const specific = /(\b\d{1,2}:\d{2}\b|\btomorrow\b|\btonight\b|\bat (one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b)/.test(raw) && /\b(who|what|why|where|which|how|find out|learn|see)\b/.test(tz);
  if (!tz || generic.test(tz) || words(ep.teaser.vo ?? '') < 7 || !specific) errors.push(`${file} › teaser › vo: promise a specific payoff and when ("Tomorrow at three oh seven you find out who wrote rule three"), never a generic "follow for more"`);

  // filler and shot-length
  ep.scenes.forEach((s, i) => {
    for (const re of FILLER_PATTERNS) { const m = re.exec(s.vo); if (m) errors.push(`${at(i, 'vo')}: filler line "${m[0]}" adds no information; replace it with a concrete detail`); }
    if (dur[i] > ENVELOPE.maxStillSec) {
      const changes = (s.chars ?? []).filter(c => c.poseTo).length + (s.fx ?? []).filter(f => f.at && f.at !== 'start').length
        + (s.phone?.thread ?? []).filter(b => b.at && b.at !== 'start').length + (s.ruleChip?.at ? 1 : 0) + (s.knock?.length ? 1 : 0) + (s.phone?.typing ? 1 : 0);
      if (!changes) errors.push(`${at(i, '')}: about ${dur[i].toFixed(0)} s with no visual change; add a pose change, an fx, a bubble or split the scene (max ${ENVELOPE.maxStillSec} s still)`);
    }
  });
  if (!ep.series.kit) errors.push(`${file} › series › kit: the style kit is missing (picked by the story engine)`);
  return { errors, warnings, facts: { words: total, storySec, clockValues: clocks.size, rules: rules.length, knockBeats: knockBeats.length, rehooks } };
}
