import { readFileSync } from 'node:fs';
import path from 'node:path';
import { LOOK_NAMES } from '../design/looks.ts';
import { EpisodeSchema, SceneSchema, CharSchema, type Episode } from './episode.ts';
import { SCENE_PARAMS, POSE_ALIASES, type SceneKind } from './catalog.ts';
import { friendlyZodError } from './friendly.ts';
import { parseVo } from '../text/spoken.ts';
import { fail } from '../core/errors.ts';

export interface ValidationResult { errors: string[]; warnings: string[]; episode?: Episode; spokenWords: number; estSec: number }
export interface ValidateOpts { bannedTerms?: string[]; writerMode?: boolean }

const clockMin = (c: string) => { const [h, m] = c.split(':').map(Number); return h * 60 + m; };
const timeMin = (t: string) => { const m = /^(\d{1,2}):(\d{2})/.exec(t); return m ? +m[1] * 60 + +m[2] : NaN; };

function knownKeysFor(p: (string | number)[]): readonly string[] {
  const shape = (s: any) => Object.keys(s.shape ?? {});
  if (p.length === 0) return shape(EpisodeSchema);
  if (p[0] === 'scenes' && p.length === 2) return shape(SceneSchema);
  if (p[0] === 'scenes' && p[2] === 'chars') return shape(CharSchema);
  if (p[0] === 'series') return ['tag', 'night', 'unit', 'nextTime'];
  if (p[0] === 'poll' && p.length === 1) return ['question', 'vo', 'a', 'b'];
  if (p[0] === 'poll') return ['label', 'icon', 'color'];
  if (p[2] === 'phone') return ['notification', 'contact', 'thread', 'typing', 'lockDate'];
  return [];
}

export function validateEpisodeObject(raw: unknown, file = 'episode.json', o: ValidateOpts = {}): ValidationResult {
  const errors: string[] = [], warnings: string[] = [];
  const parsed = EpisodeSchema.safeParse(raw);
  if (!parsed.success) return { errors: friendlyZodError(parsed.error, file, knownKeysFor), warnings, spokenWords: 0, estSec: 0 };
  const ep = parsed.data;
  // normalise pose aliases
  for (const s of ep.scenes) for (const c of s.chars ?? []) {
    if (POSE_ALIASES[c.pose]) c.pose = POSE_ALIASES[c.pose];
    if (c.poseTo && POSE_ALIASES[c.poseTo]) c.poseTo = POSE_ALIASES[c.poseTo];
  }
  const at = (i: number, k: string) => `${file} › scenes[${i}]${k ? ' › ' + k : ''}`;
  const lim = o.writerMode ? { minScenes: 6, maxScenes: 24 } : { minScenes: 6, maxScenes: 24 };
  if (ep.scenes.length < lim.minScenes) errors.push(`${file} › scenes: needs at least ${lim.minScenes} scenes (has ${ep.scenes.length})`);
  const ids = new Set<string>();
  let words = 0, pauses = 0;
  const sceneWords: number[] = [];
  ep.scenes.forEach((s, i) => {
    if (ids.has(s.id)) errors.push(`${at(i, 'id')}: duplicate scene id "${s.id}"`);
    ids.add(s.id);
    // spoken-form safety
    const opens = (s.vo.match(/\{/g) ?? []).length, closes = (s.vo.match(/\}/g) ?? []).length;
    if (opens !== closes) errors.push(`${at(i, 'vo')}: unmatched { } in narration`);
    if (/[^\x20-\x7E -ſ‘’“”–—…]/u.test(s.vo)) errors.push(`${at(i, 'vo')}: contains characters the voice cannot read (emoji or symbols)`);
    const caps = s.vo.replace(/\{[^}]*\}/g, '').match(/\b[A-Z]{4,}\b/g);
    if (caps) warnings.push(`${at(i, 'vo')}: ALL-CAPS word(s) ${caps.join(', ')} may be spelled out by the voice; write them normally`);
    const p = parseVo(s.vo, { pauseSec: s.pauseSec });
    const n = p.spoken.length; sceneWords.push(n);
    words += n; pauses += s.pauseSec ?? 0;
    if (n < 2) errors.push(`${at(i, 'vo')}: needs at least 2 spoken words`);
    if (n > 28) errors.push(`${at(i, 'vo')}: ${n} spoken words is too long for one shot (max 28, about 12 s); split the scene`);
    // per-kind params
    const ps = SCENE_PARAMS[s.scene as SceneKind];
    const pr = ps.safeParse(s.params ?? {});
    if (!pr.success) errors.push(...friendlyZodError(pr.error, `${at(i, 'params')}`).map(l => l.replace(/ › \(root\)/, '')));
    // phone requirements
    if (s.scene === 'phone.lock' && !s.phone?.notification) errors.push(`${at(i, 'phone')}: a phone.lock scene needs phone.notification`);
    if (s.scene === 'phone.thread' && !s.phone?.thread?.length) errors.push(`${at(i, 'phone')}: a phone.thread scene needs at least one phone.thread bubble`);
    if (s.scene === 'phone.photo' && !(s.phone?.thread?.some(b => b.photo) || (s.params as any)?.photo)) errors.push(`${at(i, 'params')}: a phone.photo scene needs params.photo or a photo bubble`);
    const estSceneSec = n / 2.75 + (s.pauseSec ?? 0);
    if (s.knock && estSceneSec < 1.2) errors.push(`${at(i, 'knock')}: scene is too short for knocks (about ${estSceneSec.toFixed(1)} s)`);
    // anchors inside word count
    const anchors: string[] = [];
    if (s.ruleChip?.at) anchors.push(s.ruleChip.at);
    for (const k of s.knock ?? []) if (typeof k !== 'string' && k.at) anchors.push(k.at);
    for (const f of s.fx ?? []) if (f.at) anchors.push(f.at);
    for (const f of s.sfx ?? []) if (f.at) anchors.push(f.at);
    for (const b of s.phone?.thread ?? []) if (b.at) anchors.push(b.at);
    if (s.phone?.typing?.at) anchors.push(s.phone.typing.at);
    for (const c of s.chars ?? []) if (c.poseAt) anchors.push(c.poseAt);
    for (const a of anchors) { const m = /^w(\d+)$/.exec(a); if (m && +m[1] >= n) errors.push(`${at(i, '')}: anchor "${a}" points past the last spoken word (scene has ${n} words, w0..w${n - 1})`); }
    // motion density
    const hasVisual = !!(s.ruleChip || s.knock || s.fx?.length || s.phone || s.chars?.some(c => c.anim && c.anim !== 'none') || s.lowerThird);
    if (estSceneSec > 8 && !hasVisual) warnings.push(`${at(i, '')}: about ${estSceneSec.toFixed(0)} s of narration with no cue, fx, bubble or animation; add motion or a visual change`);
    if (i > 0) {
      const prev = ep.scenes[i - 1];
      if (prev.scene === s.scene && JSON.stringify(prev.params ?? {}) === JSON.stringify(s.params ?? {}) && JSON.stringify(prev.chars ?? []) === JSON.stringify(s.chars ?? [])) warnings.push(`${at(i, '')}: same scene kind and params as the previous scene; vary the shot`);
      if (clockMin(s.clock) < clockMin(prev.clock)) errors.push(`${at(i, 'clock')}: the clock goes backwards (${prev.clock} -> ${s.clock}); it may only move forward`);
    }
    if (o.writerMode && i >= 3 && ep.scenes.slice(i - 3, i + 1).every(x => x.scene === s.scene)) errors.push(`${at(i, '')}: more than 3 consecutive scenes of kind ${s.scene}`);
  });
  if (new Set(ep.scenes.map(s => s.clock)).size < 2) errors.push(`${file} › scenes: the clock needs at least 2 distinct values across the episode`);
  // rule numbering
  const rules = ep.scenes.flatMap((s, i) => (s.ruleChip ? [{ n: s.ruleChip.n, i }] : []));
  rules.forEach((r, k) => { if (r.n !== k + 1) errors.push(`${at(r.i, 'ruleChip › n')}: rule numbers must run 1, 2, 3… in order (found ${r.n}, expected ${k + 1})`); });
  // poll
  if (ep.poll.a.label.toUpperCase() === ep.poll.b.label.toUpperCase()) errors.push(`${file} › poll: the two options must be different`);
  const pollWords = parseVo(ep.poll.vo).spoken.length, teaserWords = parseVo(ep.teaser.vo ?? '').spoken.length;
  if (pollWords < 2) errors.push(`${file} › poll › vo: needs at least 2 spoken words`);
  const total = words + pollWords + teaserWords;
  if (total < 70 || total > 320) errors.push(`${file}: ${total} spoken words in total; must be between 70 and 320`);
  else if (total < 110 || total > 240) warnings.push(`${file}: ${total} spoken words in total; the format works best between 110 and 240`);
  const estSec = total / 2.75 + pauses;
  if (estSec < 25 || estSec > 120) errors.push(`${file}: estimated length ${estSec.toFixed(0)} s is outside 25-120 s`);
  else if (estSec < 40 || estSec > 95) warnings.push(`${file}: estimated length ${estSec.toFixed(0)} s is outside the 40-95 s target`);
  // transitions density
  let lastT = -999, tSec = 0;
  ep.scenes.forEach((s, i) => { if (s.transition && s.transition !== 'cut') { if (tSec - lastT < 10) warnings.push(`${at(i, 'transition')}: more than one non-cut transition within 10 s`); lastT = tSec; } tSec += sceneWords[i] / 2.75 + (s.pauseSec ?? 0); });
  const lastClock = ep.scenes[ep.scenes.length - 1]?.clock;
  if (lastClock && timeMin(ep.series.nextTime) < clockMin(lastClock)) warnings.push(`${file} › series › nextTime: ${ep.series.nextTime} is earlier than the last clock ${lastClock}`);
  if (o.writerMode) {
    const shock = ep.scenes.some(s => s.knock?.length || s.fx?.some(f => ['lightFlicker', 'blackout', 'glitch', 'flashRed', 'zoomPunch', 'shake'].includes(f.name)));
    if (!shock) errors.push(`${file}: the beat sheet needs at least one shock beat (a KNOCK, or a lightFlicker / blackout / glitch / flashRed / zoomPunch / shake fx)`);
    if (rules.length < 2) errors.push(`${file}: the beat sheet needs at least two rule chips`);
    if (new Set(ep.scenes.map(s => s.clock)).size < 3) errors.push(`${file}: the beat sheet needs at least three clock values`);
    if (!/follow/i.test(ep.teaser.vo ?? '')) errors.push(`${file} › teaser › vo: the final line must be a call to follow`);
    const firstSentence = (ep.scenes[0]?.vo ?? '').split(/(?<=[.?!…])\s/)[0] ?? '';
    const fw = parseVo(firstSentence).spoken.length;
    if (fw > 14) errors.push(`${file} › scenes[0] › vo: the hook sentence has ${fw} words; keep it to 12 or fewer so it lands in the first 3 seconds`);
    if (/^(let me|this is a story|today|have you ever heard)/i.test(firstSentence.trim())) errors.push(`${file} › scenes[0] › vo: open with the strange situation itself, not a preamble`);
    if (ep.scenes.length > 14 || ep.scenes.length < 6) errors.push(`${file} › scenes: use 6-14 scenes (has ${ep.scenes.length})`);
    if (total < 90 || total > 175) errors.push(`${file}: ${total} spoken words; the writer target is 90-170`);
    if (!ep.series.arc) errors.push(`${file} › series › arc: set "complete" or "continues"`);
    if (!ep.series.style) errors.push(`${file} › series › style: set the look chosen for this story (${LOOK_NAMES.join(', ')})`);
    if (ep.series.arc === 'complete' && /night (two|three|four|five|six|seven|eight|nine|ten|\d+)/i.test(ep.teaser.vo ?? '')) errors.push(`${file} › teaser › vo: the story is complete, so do not promise another night of it; invite them to follow for the next story`);
  }
  // banned terms anywhere
  const blob = JSON.stringify(ep).toLowerCase();
  for (const t of o.bannedTerms ?? []) {
    const re = new RegExp(`(^|[^a-z])${t.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i');
    if (re.test(blob)) errors.push(`${file}: banned term "${t}" appears in the episode`);
  }
  return { errors, warnings, episode: errors.length ? undefined : ep, spokenWords: total, estSec };
}

/** Read + parse + validate a file; throws StudioError with all problems at once. */
export function loadEpisode(file: string, o: ValidateOpts = {}): { episode: Episode; warnings: string[]; spokenWords: number; estSec: number } {
  const rel = path.relative(process.cwd(), file) || file;
  let text: string;
  try { text = readFileSync(file, 'utf8'); } catch (e) {
    fail('E_EPISODE_JSON', 'validate', `${rel} could not be read`, 'Check the path; episodes live in the episodes/ folder', e);
  }
  let raw: unknown;
  try { raw = JSON.parse(text); } catch (e) {
    const m = /position (\d+)/.exec((e as Error).message);
    let where = '';
    if (m) {
      const pos = +m[1]; const before = text.slice(0, pos); const line = before.split('\n').length; const col = pos - before.lastIndexOf('\n');
      const lines = text.split('\n'); where = `Line ${line}, column ${col}:\n` + lines.slice(Math.max(0, line - 2), line + 1).map((l, k) => `  ${Math.max(1, line - 1) + k}| ${l}`).join('\n');
    }
    fail('E_EPISODE_JSON', 'validate', `${rel} is not valid JSON. ${where || (e as Error).message}`, 'Fix the JSON syntax (missing comma or quote?) and re-run', e);
  }
  const r = validateEpisodeObject(raw, rel, o);
  if (r.errors.length) {
    const schemaLike = r.errors.some(e => /expected|unknown key|is not allowed/.test(e));
    const banned = r.errors.find(e => /banned term/.test(e));
    if (banned) fail('E_BANNED_TERM', 'validate', r.errors.join('\n'), 'Remove the banned term (platform names, brands, gore) from the episode');
    const unknownScene = r.errors.find(e => /› scene: /.test(e));
    if (unknownScene) fail('E_SCENE_UNKNOWN', 'validate', r.errors.join('\n'), 'Use one of the scene kinds listed in README (section "Scene kinds")');
    fail(schemaLike ? 'E_EPISODE_SCHEMA' : 'E_EPISODE_SEMANTIC', 'validate', r.errors.join('\n'), 'Fix every line above, then run `npm run validate -- <file>` again');
  }
  return { episode: r.episode!, warnings: r.warnings, spokenWords: r.spokenWords, estSec: r.estSec };
}
