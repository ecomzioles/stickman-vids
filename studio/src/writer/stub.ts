// src/writer/stub.ts -- a deterministic offline "model" for the story engine. It answers every pass from seeded
// banks so tests and `npm run story:dry` prove the plumbing (passes, gates, revision loop, ledger, kit) with no
// network. Real episodes are written by Claude (agent or API mode); the stub's stories are simple by design.
import type { StoryModel, PassCall } from './model.ts';
import type { Bible, Outline, Draft, Critic, Reader } from './passes.ts';
import { HOOK_PATTERNS } from './passes.ts';
import { rng } from '../design/kit.ts';
import { parseVo } from '../text/spoken.ts';
import { firstSentence } from '../schema/v2rules.ts';
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

type R = () => number;
const pick = <T,>(r: R, xs: readonly T[]) => xs[Math.floor(r() * xs.length)];
const NUM = ['zero', 'one', 'two', 'three', 'four', 'five'];
const TIME_WORDS = (c: string) => { const [h, m] = c.split(':').map(Number); const H = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six'][h % 12] ?? 'three'; const tens = ['oh', 'ten', 'twenty', 'thirty', 'forty', 'fifty']; const ones = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']; const teen: Record<number, string> = { 10: 'ten', 11: 'eleven', 12: 'twelve', 13: 'thirteen', 14: 'fourteen', 15: 'fifteen', 16: 'sixteen', 17: 'seventeen', 18: 'eighteen', 19: 'nineteen' }; const mm = m === 0 ? "o'clock" : m < 10 ? `oh ${ones[m]}` : teen[m] ?? `${tens[Math.floor(m / 10)]}${m % 10 ? ' ' + ones[m % 10] : ''}`; return `${H} ${mm}`; };

interface Place { tag: string; unit: string; place: string; where: string; why: string; author: string; kinds: string[] }
const PLACES: Record<string, Place[]> = {
  apartment: [
    { tag: 'THE QUIET LEASE', unit: 'FLAT 6C', place: 'a sublet flat on the sixth floor', where: 'the sixth floor', why: 'the lease says you forfeit everything if you leave before dawn', author: 'the previous tenant', kinds: ['hallway', 'door', 'elevator', 'stairwell', 'bedroom', 'closet', 'mirror', 'bathroom'] },
    { tag: 'NIGHT PORTER', unit: 'ROOM 409', place: 'a tower block where you cover the night porter shift', where: 'the fourth floor', why: 'the shift only pays if you stay until six', author: 'the porter who quit', kinds: ['hallway', 'elevator', 'door', 'stairwell', 'window', 'closet'] },
    { tag: 'THE EMPTY FLOOR', unit: 'FLAT 11A', place: 'a block where floor eleven was sealed years ago', where: 'floor eleven', why: 'your keys stop working once the doors lock at one', author: 'the building manager', kinds: ['elevator', 'hallway', 'door', 'stairwell', 'bedroom', 'mirror'] },
  ],
  service: [
    { tag: 'LAUNDRY HOURS', unit: 'BASEMENT', place: 'the basement laundry of an old block', where: 'the basement', why: 'the only stairs up are behind a door that locks itself', author: 'the caretaker', kinds: ['stairwell', 'hallway', 'switch', 'door', 'elevator', 'closet'] },
    { tag: 'LEVEL MINUS TWO', unit: 'BAY 22', place: 'an underground car park after closing', where: 'level minus two', why: 'the barrier will not lift until the timer runs out', author: 'the night attendant', kinds: ['stairwell', 'hallway', 'switch', 'elevator', 'door'] },
    { tag: 'THE BOILER LOG', unit: 'PLANT ROOM', place: 'the plant room of a hospital annex', where: 'the plant room', why: 'the boiler must be checked every hour or the wards go cold', author: 'the engineer before you', kinds: ['hallway', 'switch', 'stairwell', 'door', 'closet'] },
  ],
  nightshift: [
    { tag: 'FRONT DESK', unit: 'LOBBY', place: 'the front desk of an empty office tower', where: 'the lobby', why: 'the agency fines you if you leave the desk unattended', author: 'the guard on the day shift', kinds: ['hallway', 'elevator', 'door', 'switch', 'window'] },
    { tag: 'THE INTERCOM', unit: 'GATEHOUSE', place: 'the gatehouse of a gated estate', where: 'the gatehouse', why: 'the gate locks you in until the morning crew arrives', author: 'the estate committee', kinds: ['door', 'window', 'hallway', 'switch', 'building'] },
    { tag: 'CAMERA NINE', unit: 'CONTROL', place: 'a security control room watching twelve screens', where: 'the control room', why: 'if you walk out, the contract calls it abandonment', author: 'the operator you replaced', kinds: ['hallway', 'door', 'switch', 'elevator', 'window'] },
  ],
  home: [
    { tag: 'THE ATTIC LIST', unit: 'NO. 14', place: 'your grandmother’s house on its last night before the sale', where: 'the landing', why: 'the buyers arrive at seven and the keys are inside the attic', author: 'your grandmother', kinds: ['bedroom', 'bathroom', 'closet', 'mirror', 'window', 'door', 'switch'] },
    { tag: 'HOUSE SITTER', unit: 'NO. 3', place: 'a house you are minding for strangers', where: 'the kitchen', why: 'the owners lock the gate and take the only key', author: 'the owners', kinds: ['bedroom', 'closet', 'mirror', 'window', 'door', 'bathroom'] },
    { tag: 'THE FRIDGE NOTE', unit: 'NO. 27', place: 'your new rented cottage at the end of a lane', where: 'the hallway', why: 'the taxi left and the lane floods after midnight', author: 'the landlord', kinds: ['bedroom', 'bathroom', 'window', 'door', 'closet', 'switch'] },
  ],
  outside: [
    { tag: 'ROUTE ZERO', unit: 'SEAT 14', place: 'the last night bus on a route that is not on the map', where: 'the top deck', why: 'the doors only open at stops that do not exist', author: 'the driver', kinds: ['street', 'building', 'window', 'door', 'stairwell'] },
    { tag: 'ROOFTOP WATCH', unit: 'ROOF', place: 'the roof of a block where you watch for a lost drone', where: 'the roof', why: 'the stair door locks behind you at midnight', author: 'the roof warden', kinds: ['building', 'street', 'stairwell', 'window', 'door'] },
    { tag: 'THE LAST STOP', unit: 'SHELTER', place: 'a bus shelter on an empty ring road', where: 'the shelter', why: 'the next bus is your only way home', author: 'a timetable taped inside', kinds: ['street', 'building', 'window', 'stairwell'] },
  ],
};
const ENTITIES = [
  { what: 'something that copies whoever it hears last', wants: 'to be let in by name', can: ['copy voices', 'knock'], cannot: ['open a locked door', 'cross running water'] },
  { what: 'a visitor that only moves while the lights are off', wants: 'to reach you before dawn', can: ['move in the dark', 'switch lights off'], cannot: ['move while it is watched in light'] },
  { what: 'a second you that arrives one minute early', wants: 'to take your place', can: ['wear your face', 'send texts from your number'], cannot: ['enter a room you are already in'] },
  { what: 'a tenant who never left', wants: 'company after midnight', can: ['knock', 'call the lift'], cannot: ['speak first', 'climb stairs'] },
  { what: 'a voice in the intercom', wants: 'to be answered', can: ['imitate people you trust'], cannot: ['enter unless invited aloud'] },
  { what: 'a guest that keeps its own time', wants: 'you to lose count', can: ['steal minutes', 'stop clocks'], cannot: ['stop a clock you are holding'] },
];
const RULE_POOL = ['NEVER ANSWER BY NAME', 'KEEP ONE LIGHT ON', 'DO NOT TAKE THE LIFT', 'COUNT THE KNOCKS', 'NEVER OPEN TO A FRIEND',
  'STAY IN THE LIGHT', 'NO REPLIES AFTER TWO', 'LOCK EVERY DOOR TWICE', 'IGNORE THE SECOND CALL', 'TRUST THE CLOCK ON PAPER',
  'SIT FACING THE DOOR', 'DO NOT LOOK DOWN', 'WAIT FOR THREE KNOCKS', 'NEVER SAY YES', 'KEEP YOUR PHONE FACE UP',
  'NEVER LEAVE BEFORE SIX', 'DO NOT READ THE NOTE', 'TAKE THE STAIRS ONLY', 'ANSWER WITH A QUESTION', 'COVER THE MIRROR',
  'DO NOT HUM ALONG', 'LEAVE THE TAP RUNNING', 'NEVER CHECK THE PEEPHOLE', 'SPEAK ONLY IN WHISPERS', 'KEEP THE RADIO ON',
  'DO NOT COUNT ALOUD', 'NEVER TOUCH THE RAIL', 'KEEP THE CURTAINS SHUT', 'STAND STILL WHEN IT SINGS', 'NEVER FINISH A SENTENCE'];
function rulesFor(r: () => number): string[] { const pool = [...RULE_POOL]; const out: string[] = []; while (out.length < 3) out.push(pool.splice(Math.floor(r() * pool.length), 1)[0]); return out; }
const ROLES = [['a night student', 'enough money for rent', 'you never say no', 'being trapped'], ['a temp on a cover shift', 'a permanent contract', 'you trust too fast', 'the dark'], ['a new tenant', 'a fresh start', 'you are curious', 'being alone'], ['a carer on a late call', 'to finish and go home', 'you keep promises', 'losing time']];
const HOOKS: Record<string, ((p: Place) => string)[]> = {
  constraint: [(p) => `You have one hour to leave ${p.where}.`, (p) => `You must keep ${p.where} lit until dawn.`],
  wrongDetail: [() => `The lift has a button with your name.`, () => `Your landlord texted you, a day after his funeral.`],
  ruleFirst: [() => `Rule one: never answer when it says your name.`, () => `Rule one: keep one light on, whatever happens.`],
  countdown: [(p) => `In ninety seconds, ${p.where} goes completely dark.`, () => `The door unlocks itself in two minutes.`],
  inversion: [() => `The building has one rule, and it broke it.`, () => `Your rules changed tonight, and nobody told you.`],
};

/** Words of a sentence as the validator counts them. */
const wc = (t: string) => parseVo(t).spoken.length;

function storyPlan(seed: number, kitLoc: string, tag?: string, usedTags: string[] = []) {
  const r = rng(seed * 7919 + 13);
  const all = Object.values(PLACES).flat();
  const local = (PLACES[kitLoc] ?? PLACES.apartment).filter(p => !usedTags.includes(p.tag));
  const fresh = all.filter(p => !usedTags.includes(p.tag));
  const chosen = pick(r, local.length ? local : fresh.length ? fresh : all);
  const place = (tag && all.find(p => p.tag === tag)) || chosen;
  const ent = pick(r, ENTITIES);
  const rules = rulesFor(r);
  const role = pick(r, ROLES);
  const startH = 1 + Math.floor(r() * 2), startM = 5 + Math.floor(r() * 20);
  const clocks = [0, 2, 9, 14, 22, 31, 38].map(d => { const t = startH * 60 + startM + d; return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; });
  const opt = pick(r, [['STAIRS', 'LIFT', 'stairs', 'elevator'], ['OPEN IT', 'HIDE', 'door', 'hide'], ['ANSWER', 'STAY SILENT', 'phone', 'hide'], ['RUN', 'WAIT', 'run', 'hide']] as const);
  return { r, place, ent, rules, role, clocks, opt };
}

export function stubBible(seed: number, kitLoc: string, night: number, usedTags: string[] = []): Bible {
  const { place, ent, rules, role } = storyPlan(seed, kitLoc, undefined, usedTags);
  return {
    tag: place.tag, unit: place.unit, premise: `${role[0][0].toUpperCase() + role[0].slice(1)} spends a night in ${place.place}, where ${place.author} left rules about ${ent.what}.`,
    world: { place: place.place, time: 'one night, after midnight', possible: `ordinary physics; ${ent.what} follows its limits exactly`, others: `${place.author}, who wrote the rules and is gone` },
    entity: { what: ent.what, wants: ent.wants, can: ent.can, cannot: ent.cannot },
    ruleSystem: rules.map((rule, i) => ({ n: i + 1, rule, author: place.author, trueReason: `rule ${i + 1} exists because ${ent.what} ${i === 0 ? 'wants ' + ent.wants : 'cannot ' + ent.cannot[0]}`, ifBroken: 'it gets one step closer' })),
    protagonist: { role: role[0], want: role[1], flaw: role[2], fear: role[3] },
    canon: [{ fact: `the rules were written by ${place.author}`, episode: night }],
    openThreads: [{ thread: `why ${place.author} left`, openedIn: night, plannedPayoffNight: night + 1 }],
  };
}

export function stubOutline(seed: number, kitLoc: string, night: number, part: number, banned: string[], tag?: string): Outline {
  const { place, rules, clocks, opt } = storyPlan(seed, kitLoc, tag);
  const beats: Outline['beats'] = [
    ['coldOpen', 'the impossible fact', 'premise'], ['context', 'who you are and why you cannot leave', 'b1'],
    ['rule1', `rule one arrives: ${rules[0]}`, 'b2'], ['rule1', 'proof that rule one is real', 'b3'],
    ['escalation', `rule two: ${rules[1]}`, 'b4'], ['escalation', 'the first knocks', 'b5'],
    ['complication', 'rule one is tested', 'b6'], ['complication', `rule three: ${rules[2]}`, 'b7'],
    ['reveal', 'who really wrote the rules', 'b8'], ['dilemma', 'two ways out, both costly', 'b9'], ['poll', 'the question', 'b10'],
  ].map(([beat, summary, cause], i) => ({ id: `b${i + 1}`, beat: beat as any, summary, protagonistKnows: `what ${place.author} wrote so far`, audienceKnows: 'the same, plus the clock', cause: cause === 'premise' ? 'premise' : `follows from ${cause}`, consequence: i < 10 ? `leads to b${i + 2}` : 'the audience chooses', targetSec: [0, 4, 14, 22, 30, 42, 52, 64, 76, 96, 112][i] }));
  const allowed = HOOK_PATTERNS.filter(p => !banned.includes(p));
  const ordered = [...allowed, ...HOOK_PATTERNS.filter(p => banned.includes(p))];
  return {
    night, part, arc: part >= 2 ? 'complete' : 'continues', beats,
    rules: rules.map((t, i) => ({ n: i + 1, text: t, payoffBeat: ['b7', 'b9', 'b10'][i], how: (['broken', 'turned', 'obeyed'] as const)[i] })),
    knocks: [{ beat: 'b6', cause: 'it is testing whether you will answer by name', side: 'behind' }, { beat: 'b9', cause: `it knocks in the rhythm ${place.author} used`, side: 'close' }],
    clockPlan: ['b1', 'b3', 'b5', 'b7', 'b9', 'b10'].map((b, i) => ({ beat: b, clock: clocks[i], reason: i ? 'time passes while you wait out the rule' : 'start of the night' })),
    hookCandidates: ordered.map(p => ({ text: HOOKS[p][seed % HOOKS[p].length](place), pattern: p })),
    dilemma: { question: `${opt[0]} OR ${opt[1]}?`.slice(0, 28), a: opt[0], b: opt[1], costA: 'you break the last rule', costB: 'you lose the time you have left' },
    teaserPromise: `tomorrow at ${clocks[6]} you find out who wrote rule three`,
    canonAdded: [`${place.author} wrote the rules`], openThreadsAfter: [{ thread: `why ${place.author} left`, plannedPayoffNight: night + 1 }],
  };
}

const knockObjs = (vo: string, cause: string, side: 'behind' | 'close') => {
  const toks = parseVo(vo).spoken.map(t => t.toLowerCase());
  return toks.map((t, i) => (t.startsWith('knock') ? { text: 'KNOCK.', at: `w${i}`, cause, side } : null)).filter(Boolean) as { text: string; at: string; cause: string; side: 'behind' | 'close' }[];
};

export function stubDraft(seed: number, kitLoc: string, outline: Outline, bible: Bible, series: Record<string, unknown>, round = 0): Draft {
  const { place, rules, clocks, opt, role } = storyPlan(seed, kitLoc, bible.tag);
  const rv = rng(seed * 131 + round * 7777 + 5);
  const hook = outline.hookCandidates[0];
  const s1 = hook.text;
    const kinds = place.kinds;
  const k = (i: number) => kinds[i % kinds.length];
  const you = (pose: string, poseTo?: string, face = 'worried') => [{ id: 'you', pose, ...(poseTo ? { poseTo, poseAt: 'w4' } : {}), face }];
  const author = place.author;
  const sc: any[] = [];
  const add = (scene: string, vo: string, clock: string, extra: Record<string, unknown> = {}) => sc.push({ id: `s${sc.length + 1}`, scene, vo, clock, ...extra });
  const V = <T,>(...xs: T[]) => xs[Math.floor(rv() * xs.length)];
  const cap = (t: string) => t.toLowerCase().replace(/^./, c => c.toUpperCase());
  const A = author[0].toUpperCase() + author.slice(1);
  const reveal = V(
    ['Then you notice the signature at the bottom of the list. It is yours.', 'You wrote these rules. You just do not remember writing them.'],
    [`Then you see the date on the list. It was written next week.`, `${A} wrote these rules for tonight, before tonight happened.`],
    [`Then you realise the knocking started before you arrived.`, `${A} never left. The rules were written to keep ${author} out.`],
    [`Then you find the second page of the list, in your handwriting.`, `Every rule ${author} wrote was copied from your own notes.`],
  );
  add('phone.lock', `${s1} ${V(`The message on your screen came from ${author}.`, `Your phone lights up with a message from ${author}.`, `A message arrives, signed by ${author}.`)}`, clocks[0], { phone: { notification: { from: author.toUpperCase().slice(0, 28), text: V('Read the rules before two.', 'Rules attached. Read them now.', 'You will need these tonight.') } } });
  add(k(0), V(`You are ${role[0]}, alone in ${place.place}.`, `Tonight you are ${role[0]}, the only one left in ${place.place}.`, `You took the job as ${role[0]}. Now you are alone in ${place.place}.`), clocks[0], { chars: you('stand', 'hunch') });
  add('face', V(`You cannot leave, because ${place.why}.`, `Leaving is not an option: ${place.why}.`, `You stay, because ${place.why}.`), clocks[0], { chars: [{ id: 'you', pose: 'stand', face: 'worried' }] });
  add('phone.thread', V(`${A} left you a list. Three rules. Each one starts with a number.`, `The list from ${author} is short. Three rules, numbered.`, `${A} sends the rules one at a time.`), clocks[1], { phone: { contact: { name: author.slice(0, 24) }, thread: [{ dir: 'in', text: `Rule 1: ${rules[0].toLowerCase()}.`, at: 'w1' }] } });
  add(k(1), `Rule one. ${cap(rules[0])}. ${V('You read it twice and put the phone down.', 'It sounds like a joke, until you check the time.', 'You almost laugh. Almost.')}`, clocks[1], { ruleChip: { n: 1, text: rules[0] }, chars: you('standHoldPhone', 'stand') });
  add(k(2), V('Then the hallway light dims, exactly as the list said it would.', 'Right on cue, the light above you dims and buzzes.', 'The lights drop to half, the way the list warned.'), clocks[1], { fx: [{ name: 'lightFlicker', at: 'w3' }], chars: you('stand', 'lookUp', 'shock') });
  add('face', V(`So the rules are real. And ${author} knew something about tonight.`, `The rules are not a prank. ${A} expected this.`, `Whatever ${author} saw, it is happening again.`), clocks[1], { chars: [{ id: 'you', pose: 'stand', face: 'shock' }] });
  add(k(3), `Rule two arrives at ${clocks[2]}. ${cap(rules[1])}. ${V('It goes against everything you want to do.', 'Every part of you wants to do the opposite.', 'It is the one rule you cannot imagine keeping.')}`, clocks[2], { clockReason: 'you spent seven minutes searching the rooms for another way out', ruleChip: { n: 2, text: rules[1] }, chars: you('stand', 'coverMouth') });
  add(k(4), V('You lost seven minutes checking every room. There is no other way out.', 'Seven minutes of searching, and every exit is sealed.', 'You check every door for seven minutes. None of them opens.'), clocks[2], { chars: you('walk') });
  add('door', `${V('Then it starts.', 'And then.', 'Then you hear it.')} Knock. Knock. ${V('Something waits behind the front door.', 'Two slow knocks on the front door.', 'Someone is standing right outside.')}`, clocks[3], { clockReason: 'the minutes slip while you listen at the wall', params: { light: 'slit' }, pauseSec: 0.6 });
  add(k(5), `It is ${clocks[3]}. ${V('Whatever is outside has learned your name.', 'You are not the only one awake.', 'The knocking knows which door is yours.')}`, clocks[3], { chars: you('crouchHide', 'stand', 'shock') });
  add('door', `${V('It calls you by name, softly, like a friend.', 'A voice says your name through the door.', 'It speaks your name, the way your mother would.')} Rule one says ${rules[0].toLowerCase()}, so you stay silent.`, clocks[3], { payoff: [1], params: { light: 'cone', shadows: true } });
  add(k(6), `${V('The voice stops.', 'Silence.', 'It goes quiet.')} Rule one held. ${V('But now the light above you starts to fail.', 'Then the bulb above you starts to flicker.', 'Then the lights begin to stutter.')}`, clocks[3], { chars: you('stand', 'lookUp'), fx: [{ name: 'lightFlicker', at: 'w5' }] });
  add('phone.thread', `At ${clocks[4]} the last rule arrives. Rule three. ${cap(rules[2])}.`, clocks[4], { clockReason: 'nine minutes pass in the dark before your phone lights up', ruleChip: { n: 3, text: rules[2] }, phone: { thread: [{ dir: 'in', text: `Rule 3: ${rules[2].toLowerCase()}.`, at: 'w4' }] } });
  add(k(7), V('You follow rule two, even though every instinct says to run.', 'You keep rule two, though it costs you every nerve.', 'Rule two holds you in place, against every instinct.'), clocks[4], { payoff: [2], chars: you('hunch', 'stand') });
  add('black', reveal[0], clocks[4], { pauseSec: 0.8 });
  add('face', reveal[1], clocks[5], { clockReason: 'you sit frozen for seven minutes with the list in your hands', chars: [{ id: 'you', pose: 'stand', face: 'shock' }] });
  add('door', `Knock. Knock. ${V('Closer now, right against the wood, in your own rhythm.', 'Louder now, the rhythm you tap when you are nervous.', 'Right against the door, slower each time.')}`, clocks[5], { params: { light: 'cone' } });
  add(k(8), `Rule three still holds, so you ${V('obey it and keep still', 'keep it, and wait', 'follow it to the letter')}. ${V('Two ways out remain. Both cost something.', 'There are two ways out, and both have a price.', 'You can choose one way out. Each one breaks something.')}`, clocks[6], { clockReason: 'the knocking keeps you pinned in place for seven minutes', payoff: [3], chars: you('stand', 'reachForward') });
  // knock objects with causes
  for (const s of sc) if (s.scene === 'door' && /knock\./i.test(s.vo)) s.knock = knockObjs(s.vo, outline.knocks[sc.filter(x => x.knock?.length).length > 0 ? 1 : 0].cause, sc.filter(x => x.knock?.length).length > 0 ? 'close' : 'behind');
  for (const s of sc) { if (!s.knock?.length) delete s.knock; if (s.rehook === false) delete s.rehook; if (s.clockReason === undefined) delete s.clockReason; }
  // re-hooks at ~40 % and ~70 %: move the flags to the scenes whose start time is closest
  const starts: number[] = []; let t = 0; for (const s of sc) { starts.push(t); t += wc(s.vo) / 2.75 + (s.pauseSec ?? 0); }
  for (const s of sc) delete s.rehook;
  for (const f of [0.4, 0.7]) { let best = 1, bd = 9; starts.forEach((st, i) => { const d = Math.abs(st / t - f); if (i > 0 && d < bd) { bd = d; best = i; } }); sc[best].rehook = true; }
  const teaserT = TIME_WORDS(clocks[6]);
  const episode = {
    series, hook: { screen: s1, pattern: hook.pattern }, scenes: sc,
    poll: { question: outline.dilemma.question, vo: `So, which way out do you choose? ${opt[0].toLowerCase()}, or ${opt[1].toLowerCase()}?`, a: { label: opt[0], icon: opt[2], color: 'blue' }, b: { label: opt[1], icon: opt[3], color: 'orange' } },
    teaser: { vo: `Tomorrow at ${teaserT}, you find out who you were before tonight.` },
  };
  return {
    episode, title: `${place.tag[0] + place.tag.slice(1).toLowerCase()}: ${V('three rules and a knock', 'the list that knew your name', 'one night, three rules', 'do not answer the door', 'the rules were already waiting')}, night ${(series as any).night}`.slice(0, 70),
    shortSynopsis: `Alone in ${place.place}, you get three rules from ${author} and a visitor that knows your name.`.slice(0, 280), hookLine: s1,
    hookAlternatives: outline.hookCandidates.slice(1).map(h => ({ text: h.text, pattern: h.pattern })),
    commentSeeds: [`${opt[0]} or ${opt[1]}? Pick one. Night ${Number((series as any).night) + 1} shows what happens.`, `Which rule would you have broken first?`, `Next night drops tomorrow. Say ${opt[0].toLowerCase()} or ${opt[1].toLowerCase()} below.`],
    canonUsed: [`the rules were written by ${author}`], canonAdded: outline.canonAdded,
  };
}

export function stubCritic(input: any): Critic {
  const cands: string[] = input.hookCandidates;
  return {
    plotHoles: [], unpaidSetups: [], unmotivatedActions: [], canonConflicts: [], fillerLines: [],
    hookScore: 8, clarityScore: 8, payoffScore: 8, pacingScore: 7,
    hookScores: cands.map((text, i) => ({ text, clarity: 8 - (i ? 1 : 0), curiosity: 8 - (i ? 1 : 0), stakes: 7, needsContext: false })),
    oneSentenceSummary: `Alone in ${input.bible.world.place}, you follow rules left by ${input.bible.world.others.split(',')[0]} while something knocks, until you learn the rules carry your own signature.`,
  };
}

export function stubReader(input: { narration: string }): Reader {
  const sents = input.narration.split(/(?<=[.?!])\s+/);
  const rules = sents.filter(s => /^rule (one|two|three|four|five)\b/i.test(s)).map((s, i) => `${s} ${sents[sents.indexOf(s) + 1] ?? ''}`.trim());
  const choice = sents.filter(s => s.includes('?')).slice(-1)[0] ?? '';
  return { whatHappened: sents.slice(0, 4).join(' ') + ' ' + sents.filter(s => /^then you (notice|see|realise|find)/i.test(s)).join(' '), rules, choice, confusing: [] };
}

/** The stub as a StoryModel. It also writes each answer to disk, like the other models, so runs are inspectable. */
export class StubModel implements StoryModel {
  name = 'stub';
  constructor(private seed: number) {}
  async answer(call: PassCall, dir: string): Promise<unknown> {
    const inp = call.input as any;
    const loc = inp.kit?.locationSet ?? 'apartment';
    let out: unknown;
    if (call.pass === 'bible') out = inp.previousBible ? { ...inp.previousBible } : stubBible(this.seed, loc, inp.night, (inp.ledger ?? []).map((e: any) => e.tag));
    else if (call.pass === 'outline') out = stubOutline(this.seed, loc, inp.night, inp.part, inp.bannedHookPatterns ?? [], inp.bible?.tag);
    else if (call.pass === 'draft') out = stubDraft(this.seed, loc, inp.outline, inp.bible, inp.series, inp.revisionBrief ? Number(/-r(\d+)$/.exec(call.stem)?.[1] ?? 1) : 0);
    else if (call.pass === 'critic') out = stubCritic(inp);
    else out = stubReader(inp);
    const parsed = call.schema.parse(out);
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, `${call.stem}.json`), JSON.stringify(parsed, null, 2));
    return parsed;
  }
}
export { firstSentence };
