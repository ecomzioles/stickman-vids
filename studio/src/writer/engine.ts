// src/writer/engine.ts -- the V2 five-pass story engine:
//   1 bible -> 2 outline -> 3 draft -> 4 adversarial critic -> 5 reader test, with a revision loop
//   (max 4 revision rounds, then E_STORY_GATE / exit 3). Every pass is saved to out/<ep>/story/passNN[-rK].json.
// Deterministic gates run before any model gate: schema, V2 envelope/payoff/hook rules, banned terms, originality.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { BibleSchema, OutlineSchema, DraftSchema, CriticSchema, ReaderSchema, criticGate, HOOK_PATTERNS, type Bible, type Outline, type Draft, type Critic, type Reader } from './passes.ts';
import type { StoryModel, PassCall } from './model.ts';
import { loadLedger, saveLedger, addToLedger, similarity, SIMILARITY_THRESHOLD, type Ledger } from './originality.ts';
import { pickKit, LOCATION_SCENES, type StyleKit } from '../design/kit.ts';
import { LOOKS } from '../design/looks.ts';
import { SCENE_KINDS, SCENE_DESCRIPTIONS, SCENE_PARAMS } from '../schema/catalog.ts';
import { validateEpisodeObject } from '../schema/semantic.ts';
import { firstSentence, norm } from '../schema/v2rules.ts';
import { StudioError } from '../core/errors.ts';
import { ROOT, loadConfig } from '../core/config.ts';
import type { Episode } from '../schema/episode.ts';

const PROMPTS = path.join(ROOT, 'src', 'writer', 'prompts');
const prompt = (name: string) => readFileSync(path.join(PROMPTS, `${name}.md`), 'utf8');
const STOP = new Set(['the', 'and', 'you', 'your', 'not', 'never', 'any', 'only', 'with', 'that', 'this', 'from', 'into', 'what', 'when', 'have', 'will', 'must', 'they', 'them', 'their', 'there', 'about', 'rule']);
const contentWords = (t: string) => norm(t).split(' ').filter(w => w.length > 3 && !STOP.has(w));

export interface StoryOpts {
  name: string; seed: number; model: StoryModel;
  mode: 'new' | 'continue';
  winner?: string | null; preferGrade?: string | null; direction?: string | null; ideas?: string[];
  nextTime?: string; maxRevisions?: number;
  /** where series/bible.json and series/originality.json live (default studio/series) */
  seriesDir?: string; outRoot?: string; episodesDir?: string;
}

export interface StoryReport {
  name: string; ok: boolean; rounds: number; model: string; kit: StyleKit;
  critic: Critic | null; reader: Reader | null; readerGrade: string[]; gateLog: { round: number; problems: string[] }[];
  hook: { used: string; pattern: string; alternatives: { text: string; pattern: string; score?: number }[]; swapped: boolean };
  similarity: { max: number; against?: string; field?: string; method: string };
  words: number; storySec: number; title: string; synopsis: string; commentSeeds: string[];
}

/** The scene catalogue as the writer sees it (kinds registered right now, with their params). */
export function catalogText(kit?: StyleKit): string {
  const lines = SCENE_KINDS.map(k => {
    const shape = Object.keys(((SCENE_PARAMS as any)[k]?.shape) ?? {});
    return `- ${k}: ${(SCENE_DESCRIPTIONS as any)[k]}${shape.length ? ` (params: ${shape.join(', ')})` : ''}`;
  });
  const loc = kit ? LOCATION_SCENES[kit.locationSet].filter(k => (SCENE_KINDS as readonly string[]).includes(k)) : [];
  return `## Scene catalogue\n${lines.join('\n')}${kit ? `\n\nThis story's location set is "${kit.locationSet}": build most scenes from ${loc.join(', ')} (phone.*, face, hand, split and black are always allowed).` : ''}`;
}

export function narrationOf(ep: Episode): string {
  return [...ep.scenes.map(s => s.vo), ep.poll.vo, ep.teaser.vo ?? ''].join(' ').replace(/\s+/g, ' ').trim();
}

/** Deterministic grading of the reader test against the episode and the critic's summary. */
export function gradeReader(r: Reader, ep: Episode, summary: string): string[] {
  const out: string[] = [];
  if (r.confusing.length) out.push(...r.confusing.map(c => `the reader was confused: ${c}`));
  const rules = ep.scenes.filter(s => s.ruleChip).map(s => s.ruleChip!.text);
  for (const rule of rules) {
    let keys = contentWords(rule);
    if (!keys.length) keys = norm(rule).split(' ').filter(w => w.length >= 3 && !['the', 'and', 'you', 'not', 'any'].includes(w));
    if (!r.rules.some(rr => { const w = new Set(norm(rr).split(' ')); const hit = keys.filter(k => w.has(k) || [...w].some(x => x.length > 3 && x.startsWith(k.slice(0, 5)))); return hit.length >= Math.ceil(keys.length / 2); })) out.push(`the reader did not catch the rule "${rule}"`);
  }
  const ch = norm(r.choice);
  for (const o of [ep.poll.a.label, ep.poll.b.label]) if (!contentWords(o).concat(norm(o)).some(k => ch.includes(k))) out.push(`the reader did not understand the choice (missing "${o}")`);
  const sumW = new Set(contentWords(summary));
  const shared = contentWords(r.whatHappened).filter(w => sumW.has(w));
  if (new Set(shared).size < 2) out.push(`the reader's retelling ("${r.whatHappened.slice(0, 120)}") does not match the story ("${summary.slice(0, 120)}")`);
  return out;
}

/** Outline checks the schema cannot express: causes reference earlier beats, payoff beats come later. */
export function outlineProblems(o: Outline, bannedPatterns: string[]): string[] {
  const out: string[] = [];
  const ids = o.beats.map(b => b.id);
  o.beats.forEach((b, i) => {
    if (i === 0) return;
    const refs = (b.cause.match(/\bb\d{1,2}\b/g) ?? []);
    const ok = refs.some(r => ids.indexOf(r) >= 0 && ids.indexOf(r) < i) || /\b(rule|bible|canon|premise|winner|poll)\b/i.test(b.cause);
    if (!ok) out.push(`beat ${b.id}: its cause must reference an earlier beat id (b1..b${i}) or a bible rule/canon fact`);
    if (b.consequence.trim().length < 8) out.push(`beat ${b.id}: needs a real consequence`);
  });
  for (const r of o.rules) {
    const intro = o.beats.findIndex(b => b.beat === 'rule1' || b.summary.toLowerCase().includes(`rule ${r.n}`));
    const pay = ids.indexOf(r.payoffBeat);
    if (pay < 0) out.push(`rule ${r.n}: payoffBeat ${r.payoffBeat} does not exist`);
    else if (intro >= 0 && pay <= intro && r.n === 1) out.push(`rule ${r.n}: its payoff beat must come after it is introduced`);
  }
  for (const k of o.knocks) if (!ids.includes(k.beat)) out.push(`knock in ${k.beat}: no such beat`);
  const allowed = HOOK_PATTERNS.filter(p => !bannedPatterns.includes(p));
  if (!o.hookCandidates.some(h => allowed.includes(h.pattern))) out.push(`hook candidates use only banned patterns (${bannedPatterns.join(', ')}); use ${allowed.join(', ')}`);
  return out;
}

function swapHook(ep: Episode, text: string, pattern: string): Episode {
  const e = JSON.parse(JSON.stringify(ep)) as Episode;
  const vo = e.scenes[0].vo, s1 = firstSentence(vo);
  e.scenes[0].vo = (text.trim().replace(/[.?!…]?$/, '.') + vo.slice(s1.length)).replace(/\s+/g, ' ');
  e.hook = { screen: text.trim().replace(/[.?!…]?$/, '.'), pattern: pattern as any };
  return e;
}

export async function runStory(o: StoryOpts): Promise<StoryReport> {
  const seriesDir = o.seriesDir ?? path.join(ROOT, 'series');
  const outDir = path.join(o.outRoot ?? path.join(ROOT, 'out'), o.name, 'story');
  const episodesDir = o.episodesDir ?? path.join(ROOT, 'episodes');
  mkdirSync(outDir, { recursive: true });
  const bibleFile = path.join(seriesDir, 'bible.json'), ledgerFile = path.join(seriesDir, 'originality.json');
  const ledger: Ledger = loadLedger(ledgerFile);
  const prevBible: Bible | null = existsSync(bibleFile) ? BibleSchema.parse(JSON.parse(readFileSync(bibleFile, 'utf8'))) : null;
  const continuing = o.mode === 'continue';
  if (continuing && !prevBible) throw new StudioError('E_STORY_STATE', 'write', 'cannot continue: series/bible.json is missing', 'Start a new story (--new) or restore series/bible.json from the database');
  const arcEntries = continuing ? ledger.entries.filter(e => e.arcTag === prevBible!.tag) : [];
  const lastPart = arcEntries[0]?.part ?? 0;
  if (continuing && lastPart >= 4) throw new StudioError('E_STORY_STATE', 'write', `the story "${prevBible!.tag}" already has 4 parts`, 'Start a new story');
  const night = continuing ? Math.max(...arcEntries.map(e => e.part)) + 1 : 1;
  const part = continuing ? lastPart + 1 : 1;

  // kit: stable across re-runs of the same episode
  const kitFile = path.join(outDir, 'kit.json');
  const kit: StyleKit = existsSync(kitFile) ? JSON.parse(readFileSync(kitFile, 'utf8')) : pickKit({ seed: o.seed, recent: ledger.entries.map(e => e.kit), continueFrom: continuing ? arcEntries[0]?.kit ?? null : null, preferGrade: o.preferGrade });
  writeFileSync(kitFile, JSON.stringify(kit, null, 2));
  const look = LOOKS[kit.grade];
  const bannedPatterns = ledger.entries.slice(0, 4).map(e => e.hookPattern).filter(Boolean);
  const ledgerSummary = ledger.entries.slice(0, 30).map(e => ({ episodeId: e.episodeId, tag: e.arcTag, part: e.part, premise: e.premise, entity: e.entity, title: e.title, hook: e.hook, locations: e.locations }));
  const kitInfo = { ...kit, gradeMood: look.mood, locationScenes: LOCATION_SCENES[kit.locationSet] };
  const ask = <T>(call: Omit<PassCall, 'system'> & { system: string }) => o.model.answer(call as PassCall, outDir) as Promise<T>;

  // ---- pass 1: bible
  const bible = await ask<Bible>({ pass: 'bible', stem: 'pass01', schema: BibleSchema, system: prompt('bible'), input: {
    mode: continuing ? `PART ${part} of "${prevBible!.tag}"` : 'NEW STORY', night, part, previousBible: continuing ? prevBible : null,
    ledger: ledgerSummary, kit: kitInfo, pollWinner: o.winner ?? null, ownerDirection: o.direction ?? null, ownerIdeas: o.ideas ?? [], seed: o.seed,
  } });
  if (continuing && (bible.tag !== prevBible!.tag)) throw new StudioError('E_STORY_SCHEMA', 'write', `a continuation must keep the tag "${prevBible!.tag}" (got "${bible.tag}")`, 'Fix pass01.json');

  // ---- pass 2: outline (with up to 2 outline revisions on structural problems)
  let outline!: Outline; let oProblems: string[] = [];
  for (let r = 0; r <= 2; r++) {
    outline = await ask<Outline>({ pass: 'outline', stem: r ? `pass02-r${r}` : 'pass02', schema: OutlineSchema, system: prompt('outline'), input: {
      bible, kit: kitInfo, mode: continuing ? `PART ${part}` : 'NEW STORY', night, part, pollWinner: o.winner ?? null, bannedHookPatterns: bannedPatterns,
      ownerDirection: o.direction ?? null, previousOutline: r ? outline : null, revisionBrief: r ? oProblems : null,
    } });
    oProblems = outlineProblems(outline, bannedPatterns);
    if (!oProblems.length) break;
  }
  if (oProblems.length) throw new StudioError('E_STORY_GATE', 'write', `the outline still has structural problems: ${oProblems.slice(0, 4).join('; ')}`, `Every pass is in ${path.relative(process.cwd(), outDir)}; start a new seed or fix pass02`);

  const seriesFields = { tag: bible.tag, unit: bible.unit, night, part, arc: outline.arc, nextTime: o.nextTime ?? '3:07 AM', style: kit.grade, kit };
  const format = `${readFileSync(path.join(ROOT, 'src', 'writer', 'system.md'), 'utf8')}\n\n${catalogText(kit)}`;
  const cfg = loadConfig();
  const maxRev = o.maxRevisions ?? 4;
  const gateLog: StoryReport['gateLog'] = [];
  let draft: Draft | null = null, critic: Critic | null = null, reader: Reader | null = null, brief: string[] = [];
  let ep: Episode | null = null, hookInfo: StoryReport['hook'] | null = null, sim = { max: 0 } as ReturnType<typeof similarity>;
  for (let round = 0; round <= maxRev; round++) {
    const sfx = round ? `-r${round}` : '';
    draft = await ask<Draft>({ pass: 'draft', stem: `pass03${sfx}`, schema: DraftSchema, system: `${prompt('draft')}\n\n${format}`, input: {
      bible, outline, kit: kitInfo, series: seriesFields, revisionBrief: round ? brief : null, previousDraft: round ? draft : null,
    } });
    // the engine owns the series block
    const raw = { ...draft.episode, series: { ...(draft.episode as any).series, ...seriesFields } };
    const v = validateEpisodeObject(raw, `pass03${sfx}.episode`, { bannedTerms: cfg.bannedTerms, writerMode: true });
    let problems = [...v.errors];
    if (v.episode) {
      ep = v.episode;
      sim = similarity({ arcTag: bible.tag, narration: narrationOf(ep), rules: ep.scenes.filter(s => s.ruleChip).map(s => s.ruleChip!.text), title: draft.title, hook: firstSentence(ep.scenes[0].vo) }, ledger);
      for (const h of sim.hits) problems.push(`too similar to ${h.against} on ${h.field} (${h.score} ≥ ${SIMILARITY_THRESHOLD}); rewrite it so it shares nothing with that episode`);
      if (bannedPatterns.includes(ep.hook?.pattern ?? '')) problems.push(`hook pattern "${ep.hook?.pattern}" was used in the last 4 episodes; use one of ${HOOK_PATTERNS.filter(p => !bannedPatterns.includes(p)).join(', ')}`);
    }
    if (problems.length || !ep) { gateLog.push({ round, problems }); brief = problems; continue; }

    // ---- pass 4: critic (fresh context)
    const candidates = [{ text: firstSentence(ep.scenes[0].vo), pattern: ep.hook?.pattern ?? 'constraint' }, ...draft.hookAlternatives];
    critic = await ask<Critic>({ pass: 'critic', stem: `pass04${sfx}`, schema: CriticSchema, fresh: true, system: prompt('critic'), input: {
      bible, outline: { beats: outline.beats, rules: outline.rules, knocks: outline.knocks, dilemma: outline.dilemma },
      episode: ep.scenes.map(s => ({ id: s.id, scene: s.scene, clock: s.clock, vo: s.vo, onScreen: { rule: s.ruleChip?.text, knock: s.knock?.length ?? 0, phone: s.phone ? 'yes' : undefined, chars: s.chars?.map(c => `${c.id}:${c.pose}${c.poseTo ? '>' + c.poseTo : ''}`), payoff: s.payoff, clockReason: s.clockReason } })),
      poll: ep.poll, teaser: ep.teaser.vo, hookCandidates: candidates.map(c => c.text),
    } });
    problems = criticGate(critic);
    // hook choice: best total among candidates that stand alone and use an allowed pattern
    const scored = critic.hookScores.map((h, i) => ({ ...candidates[i], total: h.clarity + h.curiosity + h.stakes, needsContext: h.needsContext }));
    const usable = scored.filter(h => !h.needsContext && !bannedPatterns.includes(h.pattern)).sort((a, b) => b.total - a.total);
    let swapped = false;
    if (usable.length && usable[0].text !== candidates[0].text && usable[0].total - scored[0].total >= 2) {
      const sw = swapHook(ep, usable[0].text, usable[0].pattern);
      const sv = validateEpisodeObject(sw, 'swapped', { bannedTerms: cfg.bannedTerms, writerMode: true });
      if (sv.episode) { ep = sv.episode; swapped = true; }
    }
    if (scored[0].needsContext && !swapped) problems.push('the hook needs context to be understood; open with a fact that stands alone');
    const used = firstSentence(ep.scenes[0].vo);
    hookInfo = { used, pattern: ep.hook?.pattern ?? '', swapped, alternatives: scored.filter(s => s.text !== used).map(s => ({ text: s.text, pattern: s.pattern, score: s.total })) };
    if (problems.length) { gateLog.push({ round, problems }); brief = problems; continue; }

    // ---- pass 5: reader test (fresh context, narration only)
    reader = await ask<Reader>({ pass: 'reader', stem: `pass05${sfx}`, schema: ReaderSchema, fresh: true, system: prompt('reader'), input: { narration: narrationOf(ep) } });
    const rg = gradeReader(reader, ep, critic.oneSentenceSummary);
    if (rg.length) { gateLog.push({ round, problems: rg }); brief = rg.map(x => `${x} — make the narration say it plainly`); continue; }

    // ---- passed: write the episode, amend the bible, add to the ledger
    gateLog.push({ round, problems: [] });
    const epFile = path.join(episodesDir, `${o.name}.json`);
    writeFileSync(epFile, JSON.stringify(ep, null, 2) + '\n');
    const amended: Bible = { ...bible,
      canon: [...bible.canon, ...outline.canonAdded.map(f => ({ fact: f, episode: night }))].slice(-80),
      openThreads: outline.openThreadsAfter.map(t => ({ thread: t.thread, openedIn: night, plannedPayoffNight: t.plannedPayoffNight })) };
    mkdirSync(seriesDir, { recursive: true });
    writeFileSync(bibleFile, JSON.stringify(amended, null, 2) + '\n');
    saveLedger(ledgerFile, addToLedger(ledger, {
      episodeId: o.name, arcTag: bible.tag, part, at: Date.now(), premise: bible.premise, entity: bible.entity.what,
      rules: ep.scenes.filter(s => s.ruleChip).map(s => s.ruleChip!.text), locations: [...new Set(ep.scenes.map(s => s.scene))],
      title: draft.title, hook: hookInfo.used, hookPattern: hookInfo.pattern, narration: narrationOf(ep), kit,
    }));
    const v2 = validateEpisodeObject(ep, 'final', { bannedTerms: cfg.bannedTerms, writerMode: true });
    const report: StoryReport = {
      name: o.name, ok: true, rounds: round + 1, model: o.model.name, kit, critic, reader, readerGrade: [], gateLog, hook: hookInfo,
      similarity: { max: sim.max, against: sim.worst?.against, field: sim.worst?.field, method: 'character 5-gram Jaccard' },
      words: v2.spokenWords, storySec: Math.round(v2.estSec), title: draft.title, synopsis: draft.shortSynopsis, commentSeeds: draft.commentSeeds,
    };
    writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
    writeFileSync(path.join(outDir, 'draft.json'), JSON.stringify({ title: draft.title, shortSynopsis: draft.shortSynopsis, hookLine: hookInfo.used, hookAlternatives: hookInfo.alternatives, commentSeeds: draft.commentSeeds, canonUsed: draft.canonUsed, canonAdded: draft.canonAdded }, null, 2));
    return report;
  }
  const report = { name: o.name, ok: false, rounds: maxRev + 1, model: o.model.name, kit, critic, reader, readerGrade: [], gateLog, hook: hookInfo, similarity: { max: sim.max, method: 'character 5-gram Jaccard' } };
  writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
  throw new StudioError('E_STORY_GATE', 'write', `the story failed its gates after ${maxRev} revision rounds: ${gateLog[gateLog.length - 1]?.problems.slice(0, 3).join('; ')}`, `Every pass file is kept in ${path.relative(process.cwd(), outDir)}; try another seed`);
}
