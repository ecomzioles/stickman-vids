// src/writer/passes.ts -- structured outputs of the five story passes (HUSHFLOOR V2 §2), validated with zod.
import { z } from 'zod';

const str = (max = 600) => z.string().trim().min(1).max(max);
export const HOOK_PATTERNS = ['constraint', 'wrongDetail', 'ruleFirst', 'countdown', 'inversion'] as const;
export const BEATS = ['coldOpen', 'context', 'rule1', 'escalation', 'complication', 'reveal', 'dilemma', 'poll'] as const;

/** Pass 1 — the series bible (created once per story arc, amended every night). */
export const BibleSchema = z.object({
  tag: str(28), unit: str(16), premise: str(300),
  world: z.object({ place: str(200), time: str(120), possible: str(400), others: str(300) }).strict(),
  entity: z.object({ what: str(200), wants: str(200), can: z.array(str(160)).min(1).max(8), cannot: z.array(str(160)).min(1).max(8) }).strict(),
  ruleSystem: z.array(z.object({ n: z.number().int().min(1).max(9), rule: str(60), author: str(160), trueReason: str(300), ifBroken: str(200) }).strict()).min(3).max(9),
  protagonist: z.object({ role: str(120), want: str(200), flaw: str(160), fear: str(160) }).strict(),
  canon: z.array(z.object({ fact: str(240), episode: z.number().int().min(0) }).strict()).max(80),
  openThreads: z.array(z.object({ thread: str(200), openedIn: z.number().int().min(0), plannedPayoffNight: z.number().int().min(1) }).strict()).max(20),
}).strict();
export type Bible = z.infer<typeof BibleSchema>;

/** Pass 2 — the cause-and-effect outline. Every beat names its cause and its consequence. */
export const OutlineSchema = z.object({
  night: z.number().int().min(1), part: z.number().int().min(1).max(4), arc: z.enum(['complete', 'continues']),
  beats: z.array(z.object({
    id: z.string().regex(/^b\d{1,2}$/), beat: z.enum(BEATS), summary: str(300),
    protagonistKnows: str(300), audienceKnows: str(300),
    cause: str(200), consequence: str(200), targetSec: z.number().min(0).max(200),
  }).strict()).min(8).max(30),
  rules: z.array(z.object({ n: z.number().int().min(1).max(5), text: str(28), payoffBeat: z.string().regex(/^b\d{1,2}$/), how: z.enum(['obeyed', 'broken', 'turned']) }).strict()).min(3).max(5),
  knocks: z.array(z.object({ beat: z.string().regex(/^b\d{1,2}$/), cause: str(160), side: z.enum(['behind', 'close']) }).strict()).min(2).max(4),
  clockPlan: z.array(z.object({ beat: z.string().regex(/^b\d{1,2}$/), clock: z.string().regex(/^\d{1,2}:\d{2}$/), reason: str(160) }).strict()).min(5),
  hookCandidates: z.array(z.object({ text: str(80), pattern: z.enum(HOOK_PATTERNS) }).strict()).length(5),
  dilemma: z.object({ question: str(28), a: str(14), b: str(14), costA: str(160), costB: str(160) }).strict(),
  teaserPromise: str(160),
  canonAdded: z.array(str(240)).max(12),
  openThreadsAfter: z.array(z.object({ thread: str(200), plannedPayoffNight: z.number().int().min(1) }).strict()).max(10),
}).strict();
export type Outline = z.infer<typeof OutlineSchema>;

/** Pass 3 — the draft: a full episode JSON (validated separately by the episode schema + V2 rules). */
export const DraftSchema = z.object({
  episode: z.record(z.string(), z.unknown()),
  title: str(70), shortSynopsis: str(280), hookLine: str(80),
  hookAlternatives: z.array(z.object({ text: str(80), pattern: z.enum(HOOK_PATTERNS) }).strict()).length(4),
  commentSeeds: z.array(str(220)).min(3).max(6),
  canonUsed: z.array(str(240)).max(20), canonAdded: z.array(str(240)).max(12),
}).strict();
export type Draft = z.infer<typeof DraftSchema>;

/** Pass 4 — the adversarial logic critic. */
export const CriticSchema = z.object({
  plotHoles: z.array(z.object({ scene: z.string(), problem: str(300) }).strict()),
  unpaidSetups: z.array(str(300)), unmotivatedActions: z.array(str(300)), canonConflicts: z.array(str(300)),
  fillerLines: z.array(str(300)).default([]),
  hookScore: z.number().min(0).max(10), clarityScore: z.number().min(0).max(10), payoffScore: z.number().min(0).max(10), pacingScore: z.number().min(0).max(10),
  hookScores: z.array(z.object({ text: str(80), clarity: z.number().min(0).max(10), curiosity: z.number().min(0).max(10), stakes: z.number().min(0).max(10), needsContext: z.boolean() }).strict()).length(5),
  oneSentenceSummary: str(300),
}).strict();
export type Critic = z.infer<typeof CriticSchema>;

/** Pass 5 — the reader test: answers from the narration text alone. */
export const ReaderSchema = z.object({
  whatHappened: str(500), rules: z.array(str(200)).max(8), choice: str(300),
  confusing: z.array(str(300)).max(10),
}).strict();
export type Reader = z.infer<typeof ReaderSchema>;

export const PASS_SCHEMAS = { bible: BibleSchema, outline: OutlineSchema, draft: DraftSchema, critic: CriticSchema, reader: ReaderSchema } as const;
export type PassName = keyof typeof PASS_SCHEMAS;
export const PASS_NO: Record<PassName, string> = { bible: '01', outline: '02', draft: '03', critic: '04', reader: '05' };

/** Gate on the critic (§2 pass 4). Returns the reasons the episode fails, empty when it passes. */
export function criticGate(c: Critic): string[] {
  const out: string[] = [];
  for (const k of ['hookScore', 'clarityScore', 'payoffScore', 'pacingScore'] as const) if (c[k] < 7) out.push(`${k} is ${c[k]} (needs 7)`);
  for (const p of c.plotHoles) out.push(`plot hole in ${p.scene}: ${p.problem}`);
  for (const u of c.unpaidSetups) out.push(`unpaid setup: ${u}`);
  for (const u of c.canonConflicts) out.push(`canon conflict: ${u}`);
  for (const u of c.unmotivatedActions) out.push(`unmotivated action: ${u}`);
  for (const u of c.fillerLines) out.push(`filler line: ${u}`);
  if (vagueSummary(c.oneSentenceSummary)) out.push(`the one-sentence summary is vague ("${c.oneSentenceSummary}"); the story must be summarisable in a concrete sentence`);
  return out;
}

/** A summary a stranger could not repeat: too short, or made of generic horror words with no specifics. */
export function vagueSummary(s: string): boolean {
  const w = s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  if (w.length < 10) return true;
  const generic = new Set(['scary', 'night', 'happens', 'something', 'strange', 'creepy', 'things', 'weird', 'spooky', 'bad', 'terrifying', 'horror', 'story', 'mysterious']);
  const content = w.filter(x => x.length > 3 && !generic.has(x) && !['that', 'with', 'from', 'they', 'their', 'when', 'into', 'this', 'there', 'have', 'been', 'will', 'must', 'your', 'about'].includes(x));
  return content.length < 5;
}
