// src/timing/timeline.ts  (dependency-free; tested)
// The single source of truth for A/V sync. Everything visual AND every sound effect is scheduled from here.
import { narrationHits } from './narrationSync.ts';
import { parseVo, type DisplayTok } from '../text/spoken.ts';
import { applyPronunciations } from '../voice/pronounce.ts';
import { buildChunks, DEFAULT_CHUNK_OPTS, type CaptionChunk, type TokTiming } from './captions.ts';
import type { TimedWord } from './align.ts';

const LAMP_SCENES = new Set(['lighthouse', 'lamproom', 'gallery', 'spiral', 'logbook', 'radio']);
const GLASS_SCENES = new Set(['lamproom', 'gallery']);
/** When the writer gives no camera move, pick one that suits the shot so no two neighbouring scenes move alike:
 *  close-ups push in, phones stay steady, places pan, creep or pull out in turn. */
const PLACE_CAMS = ['panRight', 'creep', 'pullOut', 'panLeft', 'slowPush', 'creep'] as const;
function autoCam(s: { scene: string; rehook?: boolean }, i: number): string {
  if (s.scene === 'black') return 'static';
  if (s.scene.startsWith('phone.') || s.scene === 'split') return 'slowPush';
  if (s.scene === 'face' || s.scene === 'hand' || s.rehook) return 'pushIn';
  if (i === 0) return 'creep';
  return PLACE_CAMS[i % PLACE_CAMS.length];
}
/** Time jumps dip to black, re-hooks whip; everything else cuts. */
function autoTransition(s: { clockReason?: string; rehook?: boolean; scene: string }): 'cut' | 'fade' | 'dip' | 'whip' {
  if (s.clockReason) return 'dip';
  if (s.rehook) return 'whip';
  return 'cut';
}

export interface Bubble { dir: 'in' | 'out'; text?: string; photo?: string; typing?: boolean; time?: string; at?: string }
export interface KnockHit { text: string; at?: string }
export interface SfxSpec { cue: string; at?: string; gainDb?: number ; duckBefore?: number }
export interface FxSpec { name: string; at?: string; args?: Record<string, unknown> }
export interface CharSpec { id: string; pose: string; face?: string; x?: number; y?: number; scale?: number; facing?: 'left' | 'right'; tint?: 'grey' | 'red'; prop?: 'phone' | 'bandage' | 'none'; anim?: 'walk' | 'run' | 'none'; poseTo?: string; poseAt?: string }

export interface SceneInput {
  id: string; scene: string; vo: string; clock: string;
  accent?: 'lime' | 'blue' | 'orange'; hud?: boolean; clockFlash?: boolean; pauseSec?: number; cam?: string;
  transition?: 'cut' | 'fade' | 'dip' | 'whip';
  ruleChip?: { n: number; text: string; at?: string };
  knock?: (string | KnockHit)[];
  lowerThird?: string; lowerThirdTone?: 'blue' | 'orange' | 'white'; lowerThirdPos?: 'left' | 'center'; lowerThirdStyle?: 'line' | 'box';
  fx?: FxSpec[];
  sfx?: SfxSpec[];
  phone?: { notification?: { from: string; text: string }; contact?: { name: string; sub?: string }; thread?: Bubble[]; typing?: { text: string; at?: string }; lockDate?: string };
  chars?: CharSpec[];
  params?: Record<string, unknown>;
}
export interface EpisodeInput {
  series: { tag: string; night: number; unit: string; nextTime: string; part?: number; arc?: 'complete' | 'continues'; title?: string; style?: string; kit?: import('../design/kit.ts').StyleKit };
  scenes: SceneInput[];
  poll: { question: string; vo: string; a: { label: string; icon: string; color: string }; b: { label: string; icon: string; color: string } };
  teaser: { vo?: string };
  hook?: { screen: string; pattern?: string };
}
export interface TimelineCfg {
  fps: number; sceneLeadSec: number; minSceneFrames: number; endHoldSec: number; tailFrames: number;
  chunk: typeof DEFAULT_CHUNK_OPTS;
}
export const DEFAULT_CFG: TimelineCfg = { fps: 30, sceneLeadSec: 0.12, minSceneFrames: 18, endHoldSec: 2.0, tailFrames: 6, chunk: DEFAULT_CHUNK_OPTS };

export interface TimelineScene {
  id: string; scene: string; from: number; dur: number; clock: string; clockChanged: boolean; clockFlash: boolean;
  hud: boolean; accent: 'lime' | 'blue' | 'orange'; cam: string; transition: 'cut' | 'fade' | 'dip' | 'whip';
  /** absolute frame of each spoken word of this scene (word anchors) */
  wordFrames: number[];
  spec: SceneInput;
}
export interface Cue { kind: string; sceneId: string; frame: number; args: Record<string, unknown> }
export interface SfxEvent { cue: string; frame: number; gainDb: number; sceneId: string; side?: 'behind' | 'close'; room?: string; sceneKind?: string; duckBefore?: number; cueRef?: string }
export interface Timeline {
  fps: number; width: number; height: number; totalFrames: number;
  scenes: TimelineScene[]; chunks: CaptionChunk[]; cues: Cue[]; sfx: SfxEvent[];
  poll: { from: number; dur: number; headlineFrame: number; pillAFrame: number; pillBFrame: number; spec: EpisodeInput['poll'] };
  teaser: { from: number; dur: number; nextNight: number; nextTime: string; tag: string; complete: boolean };
  series: EpisodeInput['series'];
  /** on-screen hook card shown from frame 0 */
  hook: { screen: string; pattern?: string } | null;
  warnings: string[];
}

const ACCENT_DEFAULT = 'lime' as const;
/** No break tag between shots by default: many SSML breaks make the TTS voice wobble. Sentence ends give natural breaths. */
export const SHOT_BREATH_SEC = 0;

export function defaultHud(scene: string): boolean {
  if (scene === 'phone.photo') return true;
  return !scene.startsWith('phone.');
}

/** Ordered narration blocks exactly as sent to the voice engine. */
export function narrationBlocks(ep: EpisodeInput) {
  return [
    // natural 1x read; an explicit pauseSec adds a deliberate dramatic beat
    // pronunciations.json is applied first (voice + aligner get the respelling, captions keep the written word)
    ...ep.scenes.map(s => ({ id: s.id, parsed: parseVo(applyPronunciations(s.vo), { pauseSec: s.pauseSec ?? SHOT_BREATH_SEC }) })),
    { id: '__poll', parsed: parseVo(applyPronunciations(ep.poll.vo)) },
    { id: '__teaser', parsed: parseVo(applyPronunciations(ep.teaser.vo ?? '')) },
  ];
}

export function compileTimeline(ep: EpisodeInput, words: TimedWord[], cfg: TimelineCfg = DEFAULT_CFG, size = { width: 1080, height: 1920 }): Timeline {
  const warnings: string[] = [];
  const fps = cfg.fps;
  const blocks = narrationBlocks(ep);
  const total = blocks.reduce((a, b) => a + b.parsed.spoken.length, 0);
  if (words.length !== total) throw new Error(`timeline: expected ${total} timed words, got ${words.length}`);

  const offsets: number[] = []; let acc = 0;
  for (const b of blocks) { offsets.push(acc); acc += b.parsed.spoken.length; }
  const blockWords = (bi: number) => words.slice(offsets[bi], offsets[bi] + blocks[bi].parsed.spoken.length);
  const firstStart = (bi: number) => blockWords(bi)[0]?.start;

  const nS = ep.scenes.length;
  const pollIdx = nS, teaserIdx = nS + 1;
  const lead = cfg.sceneLeadSec;

  const froms: number[] = [];
  ep.scenes.forEach((s, i) => {
    const fs = firstStart(i);
    if (fs === undefined) throw new Error(`scene ${s.id} has no spoken words`);
    let f = i === 0 ? 0 : Math.round((fs - lead) * fps);
    if (i > 0 && f < froms[i - 1] + cfg.minSceneFrames) {
      warnings.push(`scene ${s.id}: narration is faster than min scene length, extended previous scene`);
      f = froms[i - 1] + cfg.minSceneFrames;
    }
    froms.push(f);
  });
  const pollFirst = firstStart(pollIdx);
  const pollFrom = Math.max(Math.round(((pollFirst ?? 0) - lead) * fps), froms[nS - 1] + cfg.minSceneFrames);
  const pollWords = blockWords(pollIdx);
  const teaserWords = blockWords(teaserIdx);
  const lastPollEnd = pollWords.length ? pollWords[pollWords.length - 1].end : pollFrom / fps;
  const teaserFrom = teaserWords.length
    ? Math.max(Math.round((teaserWords[0].start - lead) * fps), pollFrom + 45)
    : pollFrom + Math.max(75, Math.round((lastPollEnd + 0.9) * fps) - pollFrom);
  const lastWordEnd = words.length ? words[words.length - 1].end : 0;
  const totalFrames = Math.max(Math.ceil((lastWordEnd + cfg.endHoldSec) * fps), teaserFrom + 75);

  const scenes: TimelineScene[] = ep.scenes.map((s, i) => {
    const from = froms[i];
    const to = i + 1 < nS ? froms[i + 1] : pollFrom;
    const prev = i > 0 ? ep.scenes[i - 1].clock : s.clock;
    return {
      id: s.id, scene: s.scene, from, dur: to - from, clock: s.clock,
      clockChanged: i > 0 && s.clock !== prev, clockFlash: !!s.clockFlash,
      hud: s.hud ?? defaultHud(s.scene), accent: s.accent ?? ACCENT_DEFAULT, cam: s.cam ?? autoCam(s, i),
      transition: i === 0 ? 'cut' : (s.transition ?? autoTransition(s)),
      wordFrames: blockWords(i).map(w => Math.max(from, Math.min(to - 1, Math.round(w.start * fps)))),
      spec: s,
    };
  });
  const sceneById = new Map(scenes.map((s, i) => [s.id, { s, i }]));

  const toks: TokTiming[] = [];
  const addToks = (bi: number, sceneId: string) => {
    const bw = blockWords(bi);
    let k = 0;
    for (const t of blocks[bi].parsed.tokens as DisplayTok[]) {
      const a = bw[k], b = bw[k + t.spoken.length - 1];
      toks.push({ display: t.display, startSec: a.start, endSec: b.end, sentenceEnd: t.sentenceEnd, clauseEnd: t.clauseEnd, keyword: t.keyword, sceneId });
      k += t.spoken.length;
    }
  };
  ep.scenes.forEach((s, i) => addToks(i, s.id));
  addToks(pollIdx, '__poll');
  addToks(teaserIdx, '__teaser');
  const sceneEnd: Record<string, number> = {};
  scenes.forEach(s => { sceneEnd[s.id] = s.from + s.dur; });
  sceneEnd['__poll'] = teaserFrom; sceneEnd['__teaser'] = totalFrames;
  const chunks = buildChunks(toks, cfg.chunk, sceneEnd);
  // every caption stays inside its own shot and never shows long before its first word
  for (const c of chunks) {
    const end = sceneEnd[c.sceneId];
    if (end !== undefined && c.toFrame > end) c.toFrame = Math.max(c.fromFrame + 1, end);
    const first = c.tokens[0]?.startFrame;
    if (first !== undefined && c.fromFrame < first - 2) c.fromFrame = first - 2;
  }

  const resolve = (sceneId: string, at: string | undefined): number => {
    const { s } = sceneById.get(sceneId)!;
    if (!at || at === 'start') return s.from;
    if (at === 'end') return s.from + s.dur - 1;
    const w = /^w(\d+)$/.exec(at);
    if (w) { const k = Math.min(+w[1], s.wordFrames.length - 1); return s.wordFrames[k]; }
    const t = /^t(\d+(?:\.\d+)?)$/.exec(at);
    if (t) return Math.min(s.from + s.dur - 1, s.from + Math.round(+t[1] * fps));
    throw new Error(`scene ${sceneId}: bad anchor "${at}" (use start, end, w<k>, or t<seconds>)`);
  };

  const cues: Cue[] = []; const sfx: SfxEvent[] = [];
  const sceneOf = (id: string) => scenes.find(x => x.id === id);
  const addSfx = (sceneId: string, cue: string, frame: number, gainDb: number, extra: Partial<SfxEvent> = {}) => {
    const sc0 = sceneOf(sceneId);
    sfx.push({ cue, frame: Math.max(0, frame - 1), gainDb, sceneId, sceneKind: sc0?.scene, room: (sc0?.spec as { room?: string } | undefined)?.room, ...extra });
  };

  for (const sc of scenes) {
    const s = sc.spec; const nW = sc.wordFrames.length;
    const last = sc.from + sc.dur - 1;
    if (sc.clockChanged) {
      cues.push({ kind: 'clockPunch', sceneId: sc.id, frame: sc.from, args: { flash: sc.clockFlash } });
      if (sc.clockFlash) addSfx(sc.id, 'thump', sc.from, -14);
    }
    if (sc.transition === 'whip') addSfx(sc.id, 'whoosh', sc.from, -10);
    if (s.ruleChip) {
      const f = resolve(sc.id, s.ruleChip.at ?? 'w0');
      cues.push({ kind: 'ruleChip', sceneId: sc.id, frame: f, args: { n: s.ruleChip.n, text: s.ruleChip.text, dockAfterFrames: 48 } });
      addSfx(sc.id, 'thump', f, -8);
    }
    if (s.knock?.length) {
      let prevFrame = -1;
      // default: land each KNOCK on the spoken word "knock" when the narration says it
      const spokenList = blocks[sceneById.get(sc.id)!.i].parsed.spoken;
      // land the knocks on the spoken sound words: prefer a run of standalone "knock knock" / "tap tap" (the beat the
      // narrator leaves for the sound), then any exact sound word, then anything starting with knock
      const SOUND = /^(knock|tap|bang|thud)$/;
      const runs: number[][] = [];
      spokenList.forEach((w, i) => { if (SOUND.test(w)) { const r = runs[runs.length - 1]; if (r && r[r.length - 1] === i - 1) r.push(i); else runs.push([i]); } });
      const bestRun = runs.filter(r => r.length >= 2).pop();
      const knockIdx = bestRun ?? (runs.length ? runs.flat() : spokenList.map((w, i) => (/^knock/.test(w) ? i : -1)).filter(i => i >= 0));
      const spokenBeat = !!bestRun;
      // desired frames first, then a real knock rhythm: at least 0.45 s apart, and the whole group slides earlier
      // rather than bunching up against the end of the scene
      const gap = Math.round(0.45 * fps);
      const want = s.knock.map((k, hi) => {
        const hit = typeof k === 'string' ? { text: k, at: undefined } : k;
        // a spoken "Knock. Knock." beat wins over a hand-set anchor: the sound must sit exactly on those words
        if (spokenBeat && knockIdx[hi] !== undefined) return sc.wordFrames[knockIdx[hi]];
        if (hit.at) return resolve(sc.id, hit.at);
        if (knockIdx[hi] !== undefined) return sc.wordFrames[knockIdx[hi]];
        return -1;
      });
      for (let hi = 0; hi < want.length; hi++) {
        if (want[hi] < 0) want[hi] = hi === 0 ? resolve(sc.id, 'w0') : want[hi - 1] + Math.round(0.62 * fps);
        if (hi > 0) want[hi] = Math.max(want[hi], want[hi - 1] + gap);
      }
      const over = want.length ? want[want.length - 1] - (last - 1) : 0;
      if (over > 0) for (let hi = 0; hi < want.length; hi++) want[hi] = Math.max(sc.from, want[hi] - over);
      s.knock.forEach((k, hi) => {
        const hit = typeof k === 'string' ? { text: k, at: undefined } : k;
        let f = want[hi];
        f = Math.min(Math.max(f, prevFrame + 4), last - 1);
        prevFrame = f;
        cues.push({ kind: 'knock', sceneId: sc.id, frame: f, args: { text: hit.text, index: hi } });
        const side = (typeof k === 'string' ? undefined : (k as { side?: 'behind' | 'close' }).side) ?? (sc.scene === 'door' || sc.scene === 'doorSide' ? 'behind' : undefined);
        addSfx(sc.id, GLASS_SCENES.has(sc.scene) ? 'glassTap' : sc.scene === 'spiral' ? 'ironStep' : 'knock', f, GLASS_SCENES.has(sc.scene) ? -2 : -3, { side, cueRef: `knock:${sc.id}:${hi}` });
      });
    }
    if (s.lowerThird) cues.push({ kind: 'lowerThird', sceneId: sc.id, frame: Math.min(last, sc.from + 6), args: { text: s.lowerThird, tone: s.lowerThirdTone ?? 'white', pos: s.lowerThirdPos ?? 'left', style: s.lowerThirdStyle ?? 'line' } });
    for (const fx of s.fx ?? []) {
      const ff = resolve(sc.id, fx.at);
      cues.push({ kind: 'fx', sceneId: sc.id, frame: ff, args: { name: fx.name, ...(fx.args ?? {}) } });
      // automatic Foley bound to the visual cue
      if (fx.name === 'lightFlicker') addSfx(sc.id, 'buzz', ff, -14, { cueRef: `fx:${sc.id}:${fx.name}` });
      if (fx.name === 'lightOn' || fx.name === 'lightOff') addSfx(sc.id, 'switch', ff, -10, { cueRef: `fx:${sc.id}:${fx.name}` });
      if (fx.name === 'doorOpen') addSfx(sc.id, 'doorOpen', ff, -9, { cueRef: `fx:${sc.id}:${fx.name}` });
      if (fx.name === 'blackout') addSfx(sc.id, 'thump', ff, -10, { cueRef: `fx:${sc.id}:${fx.name}` });
      // thunder rolls in a beat after the flash; the lamp motor winds down / up with the lamp
      if (fx.name === 'lightning') addSfx(sc.id, 'thunder', ff + 9, -5, { cueRef: `fx:${sc.id}:${fx.name}` });
      if ((fx.name === 'lightOff' || fx.name === 'lightOn') && LAMP_SCENES.has(sc.scene)) addSfx(sc.id, 'motor', ff, -8, { cueRef: `fx:${sc.id}:${fx.name}:motor` });
    }
    for (const e of s.sfx ?? []) addSfx(sc.id, e.cue, resolve(sc.id, e.at), e.gainDb ?? -6, { duckBefore: e.duckBefore });
    // extras bring their own sound: sirens, barks, crowd moans, crows, a passing car
    {
      const ex = s as unknown as { crowd?: { kind: string; at?: string }; extras?: string[] };
      for (const k of ex.extras ?? []) {
        if (k === 'policeCar' || k === 'ambulance' || k === 'fireTruck') addSfx(sc.id, 'siren', sc.from + 4, -12, { cueRef: `extra:${sc.id}:${k}` });
        if (k === 'dog') addSfx(sc.id, 'bark', sc.from + Math.round(sc.dur * 0.35), -9, { cueRef: `extra:${sc.id}:dog` });
        if (k === 'crows') addSfx(sc.id, 'caw', sc.from + 8, -12, { cueRef: `extra:${sc.id}:crows` });
        if (k === 'car') addSfx(sc.id, 'carPass', sc.from + 6, -12, { cueRef: `extra:${sc.id}:car` });
      }
      if (ex.crowd?.kind === 'zombies') for (let f2 = sc.from + 6; f2 < sc.from + sc.dur - 20; f2 += Math.round(fps * 2.6)) addSfx(sc.id, 'moan', f2, -13, { cueRef: `extra:${sc.id}:moan:${f2}` });
    }
    // narration sync: sound and impact words get their sound and a visual hit on the exact spoken word
    {
      const spokenNow = blocks[sceneById.get(sc.id)!.i].parsed.spoken;
      const skipSfx = new Set<string>([...(s.sfx ?? []).map(e => e.cue as string), ...(s.knock?.length ? ['knock'] : [])]);
      const skipFx = new Set<string>((s.fx ?? []).map(f => f.name as string));
      for (const h of narrationHits(spokenNow, { skipSfx, skipFx, max: 3 })) {
        const f = sc.wordFrames[Math.min(h.word, nW - 1)];
        if (f === undefined) continue;
        if (h.sfx) for (let k = 0; k < (h.repeat ?? 1); k++) addSfx(sc.id, h.sfx, Math.min(last - 2, f + k * Math.round(0.42 * fps)), h.gainDb ?? -8, { cueRef: `sync:${sc.id}:${h.word}:${k}` });
        if (h.fx) cues.push({ kind: 'fx', sceneId: sc.id, frame: f, args: { name: h.fx, auto: true } });
        if (h.fx === 'lightFlicker') addSfx(sc.id, 'buzz', f, -14, { cueRef: `sync:${sc.id}:${h.word}:buzz` });
        if (h.fx === 'lightning') addSfx(sc.id, 'thunder', f + 9, -5, { cueRef: `sync:${sc.id}:${h.word}:thunder` });
      }
    }
    // footsteps under walking / running characters (surface from the scene kind)
    for (const c of s.chars ?? []) {
      const anim = c.anim ?? (c.pose === 'walk' ? 'walk' : c.pose === 'run' ? 'run' : 'none');
      if (anim === 'none') continue;
      const surf = ['spiral', 'lamproom', 'gallery'].includes(sc.scene) ? 'ironStep' : ['bathroom', 'kitchenNight', 'laundryRoom', 'kitchen', 'ward'].includes(sc.scene) ? 'stepTile' : ['stairwell', 'parkingGarage', 'basementCorridor', 'rooftop', 'street', 'woods', 'looming', 'tracks', 'basement', 'church'].includes(sc.scene) ? 'stepConcrete' : 'stepWood';
      const gap = Math.round(fps * (anim === 'run' ? 0.27 : 0.47));
      for (let f2 = sc.from + 4; f2 < sc.from + sc.dur - 4; f2 += gap) addSfx(sc.id, surf, f2, -16);
    }
    // the sea set breathes on its own: waves on the rock, squelch when the radio opens, a far foghorn
    if (['lighthouse', 'gallery'].includes(sc.scene)) for (let f2 = sc.from + 10; f2 < sc.from + sc.dur - 10; f2 += Math.round(fps * 3.4)) addSfx(sc.id, 'waves', f2, -11);
    // the creature: heavy steps while it is on screen, a growl when its mouth opens, branches snapping in the woods
    {
      const pr = (s.params ?? {}) as Record<string, any>;
      const there = (sc.scene === 'woods' && pr.creature && pr.creature !== 'none' && !pr.eyesOnly) || sc.scene === 'looming' || (sc.scene === 'cabin' && pr.peek === 'legs');
      if (there) {
        const near = sc.scene === 'looming' || pr.creature === 'near' || sc.scene === 'cabin';
        const f0 = pr.creatureAt ? resolve(sc.id, pr.creatureAt) : sc.from + 6;
        for (let f2 = f0; f2 < sc.from + sc.dur - 8; f2 += Math.round(fps * 1.7)) addSfx(sc.id, 'stomp', f2, near ? -6 : -13);
      }
      if (pr.mouthAt) addSfx(sc.id, 'growl', resolve(sc.id, pr.mouthAt), -7, { cueRef: `growl:${sc.id}` });
      else if (sc.scene === 'looming') addSfx(sc.id, 'growl', sc.from + Math.round(sc.dur * 0.45), -9, { cueRef: `growl:${sc.id}` });
      if (sc.scene === 'cabin' && pr.peek === 'face') addSfx(sc.id, 'growl', resolve(sc.id, pr.peekAt ?? 'w2'), -10);
      if (sc.scene === 'woods' && sc.dur > fps * 2.5) addSfx(sc.id, 'branch', sc.from + Math.round(sc.dur * 0.3), -12);
    }
    // sound design pass: every set has its own small life, and tension beats get a body response
    {
      const pr = (s.params ?? {}) as Record<string, any>;
      const span = (every: number, cue: string, db: number, jitter = 0.4, start = 6) => {
        let f2 = sc.from + start, k = 0;
        while (f2 < sc.from + sc.dur - 6) { addSfx(sc.id, cue, f2, db); k++; f2 += Math.round(fps * every * (1 - jitter / 2 + jitter * (((k * 7919 + sc.from) % 100) / 100))); }
      };
      const fireOn = (sc.scene === 'cabin' && pr.fire !== false) || (sc.scene === 'woods' && pr.fire);
      if (fireOn) span(0.45, 'crackle', sc.scene === 'cabin' ? -17 : -20, 0.9, 3);
      if (sc.scene === 'elevator') { addSfx(sc.id, 'cableHum', sc.from + 2, -18); if (pr.open) addSfx(sc.id, 'ding', sc.from + 4, -11); }
      if (sc.scene === 'window' && pr.creature) addSfx(sc.id, pr.shut ? 'fabric' : 'breath', pr.creatureAt ? resolve(sc.id, pr.creatureAt) : sc.from + 8, -13);
      if (sc.scene === 'logbook') addSfx(sc.id, 'pencil', pr.writeAt ? resolve(sc.id, pr.writeAt) : sc.from + 10, -15);
      if (sc.scene === 'tracks') span(0.6, 'snowStep', pr.snow === false ? -19 : -15, 0.2, 8);
      if (sc.scene === 'woods' && sc.dur > fps * 4) addSfx(sc.id, 'wind', sc.from + Math.round(sc.dur * 0.55), -17);
      if (sc.scene === 'looming') addSfx(sc.id, 'riser', Math.max(sc.from - Math.round(fps * 1.2), 0), -11, { cueRef: `riser:${sc.id}` });
      // a heartbeat under close-ups that follow a scare, and under every black beat
      const prev = scenes[scenes.indexOf(sc) - 1]?.spec;
      const tense = sc.scene === 'black' || (sc.scene === 'face' && (!!prev?.knock?.length || !!(s as { payoff?: number[] }).payoff?.length));
      if (tense) span(0.95, 'heartbeat', sc.scene === 'black' ? -12 : -18, 0.05, 2);
    }
    // the horror-film set: each room keeps its own small sounds, and "she" always arrives on a sting
    {
      const pr = (s.params ?? {}) as Record<string, any>;
      const at = (a: string | undefined, d = sc.from + 4) => (a ? resolve(sc.id, a) : d);
      const every = (cue: string, sec: number, db: number, from = sc.from + 6, to = sc.from + sc.dur - 6) => { for (let f2 = from, k = 0; f2 < to; k++, f2 += Math.round(fps * sec * (0.85 + 0.3 * (((k * 7919 + sc.from) % 100) / 100)))) addSfx(sc.id, cue, f2, db); };
      const her = (a: string | undefined, whisper = false) => { const f = at(a); addSfx(sc.id, 'sting', f, -7, { duckBefore: 250, cueRef: `her:${sc.id}` }); if (whisper) addSfx(sc.id, 'whisper', f + Math.round(fps * 0.6), -14); };
      switch (sc.scene) {
        case 'basement':
          every('drip', 2.3, -19, sc.from + 12);
          if (pr.bulbOff) { addSfx(sc.id, 'glassTap', at(pr.bulbOff), -12); addSfx(sc.id, 'thump', at(pr.bulbOff), -14); }
          if (pr.flicker) addSfx(sc.id, 'buzz', sc.from + 8, -16);
          if (pr.her) her(pr.herAt, true);
          break;
        case 'kitchen':
          if (pr.fridgeOpen) { addSfx(sc.id, 'doorOpen', at(pr.fridgeAt), -15); addSfx(sc.id, 'cableHum', at(pr.fridgeAt) + 6, -18); }
          if (pr.outside) { her(pr.outsideAt); addSfx(sc.id, 'glassTap', at(pr.outsideAt) + Math.round(fps * 0.8), -12); }
          break;
        case 'attic':
          if (pr.rocking) every('creak', 1.4, -13, at(pr.rockAt));
          if (pr.her) her(pr.herAt, true);
          break;
        case 'ward': {
          const flatF = pr.flatline ? at(pr.flatline) : sc.from + sc.dur;
          every('beep', 1.0, -17, sc.from + 6, Math.min(flatF, sc.from + sc.dur - 6));
          if (pr.flatline) addSfx(sc.id, 'flatline', flatF, -11, { duckBefore: 200 });
          if (pr.curtain === 'shadow') her(pr.shadowAt);
          break;
        }
        case 'church':
          if (sc.dur > fps * 3) addSfx(sc.id, 'bell', sc.from + 6, -16);
          if (pr.candlesOut) addSfx(sc.id, 'whoosh', at(pr.candlesOut), -13);
          if (pr.her) her(pr.herAt, true);
          break;
        case 'car':
          addSfx(sc.id, 'motor', sc.from + 2, -22);
          if (pr.rain) every('drip', 0.5, -24);
          if (pr.mirror) her(pr.mirrorAt, true);
          if (pr.figureRoad) her(pr.roadAt);
          break;
        case 'nursery':
          if (pr.mobile !== false) addSfx(sc.id, 'musicBox', sc.from + 4, -15);
          if (pr.rocking) every('creak', 1.3, -15, at(pr.rockAt));
          if (pr.her) her(pr.herAt, true);
          break;
        case 'livingroom':
          if ((pr.tv ?? 'static') === 'static') every('static', 1.5, -19, sc.from + 2);
          if (pr.tvHer) her(pr.tvAt);
          break;
      }
      // any character who flickers into the scene arrives on a sting; one who walks in gets a floorboard creak
      for (const c of (s.chars ?? []) as { appearAt?: string; look?: string }[]) if (c.appearAt) {
        if (c.look === 'pale') her(c.appearAt, true); else addSfx(sc.id, 'creak', at(c.appearAt), -14);
      }
    }
    if (sc.scene === 'radio') addSfx(sc.id, 'squelch', sc.from + 2, -9);
    if (sc.scene === 'lighthouse' && sc.dur > fps * 3) addSfx(sc.id, 'foghorn', sc.from + Math.round(sc.dur * 0.5), -12);
    // a re-hook scene opens on a sting after a near-silent beat
    if ((s as { rehook?: boolean }).rehook) addSfx(sc.id, 'sting', sc.from, -8, { duckBefore: 300, cueRef: `rehook:${sc.id}` });
    const thread = s.phone?.thread ?? [];
    thread.forEach((b, bi2) => {
      const wi = Math.floor((bi2 * nW) / Math.max(1, thread.length));
      const f = resolve(sc.id, b.at ?? `w${wi}`);
      cues.push({ kind: 'bubble', sceneId: sc.id, frame: f, args: { ...b, index: bi2 } });
      if (!b.typing) addSfx(sc.id, b.dir === 'in' ? 'notify' : 'sent', f, -10);
    });
    if (s.phone?.typing) {
      const f = resolve(sc.id, s.phone.typing.at ?? 'w0');
      cues.push({ kind: 'typing', sceneId: sc.id, frame: f, args: { text: s.phone.typing.text, perCharFrames: 3 } });
      addSfx(sc.id, 'sent', Math.min(last, f + s.phone.typing.text.length * 3 + 6), -10);
    }
    if (s.phone?.notification) {
      const f = Math.min(last, sc.from + 8);
      cues.push({ kind: 'notification', sceneId: sc.id, frame: f, args: { ...s.phone.notification } });
      addSfx(sc.id, 'vibrate', f, -12);
      addSfx(sc.id, 'notify', f, -8);
    }
  }
  cues.sort((a, b) => a.frame - b.frame);
  sfx.sort((a, b) => a.frame - b.frame);

  return {
    fps, width: size.width, height: size.height, totalFrames, scenes, chunks, cues, sfx,
    poll: { from: pollFrom, dur: teaserFrom - pollFrom, headlineFrame: pollFrom, pillAFrame: pollFrom + 9, pillBFrame: pollFrom + 15, spec: ep.poll },
    teaser: { from: teaserFrom, dur: totalFrames - teaserFrom, nextNight: ep.series.night + 1, nextTime: ep.series.nextTime, tag: ep.series.tag, complete: ep.series.arc === 'complete' },
    series: ep.series,
    hook: ep.hook ?? null,
    warnings,
  };
}
