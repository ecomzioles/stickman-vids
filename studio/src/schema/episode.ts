import { z } from 'zod';
import { LOOK_NAMES } from '../design/looks.ts';
import { KIT_POOLS } from '../design/kit.ts';
import { SCENE_KINDS, POSES, POSE_ALIASES, FACES, ICONS, FX_NAMES, SFX_CUE_NAMES, CAM_NAMES } from './catalog.ts';

const anchor = z.string().regex(/^(start|end|w\d{1,3}|t\d{1,2}(\.\d{1,3})?)$/, 'anchor must be start, end, w<k> or t<seconds>');
const clock = z.string().regex(/^\d{1,2}:\d{2}$/, 'clock must look like 2:14');
const txt = (max: number) => z.string().trim().min(1).max(max);

const PoseEnum = z.enum([...POSES, ...Object.keys(POSE_ALIASES)] as [string, ...string[]]);

export const CharSchema = z.object({
  id: z.string().min(1).max(20),
  pose: PoseEnum,
  poseTo: PoseEnum.optional(),
  poseAt: anchor.optional(),
  face: z.enum(FACES).optional(),
  x: z.number().min(-0.2).max(1.2).optional(),
  y: z.number().min(0).max(1.2).optional(),
  scale: z.number().min(0.2).max(3).optional(),
  facing: z.enum(['left', 'right']).optional(),
  tint: z.enum(['grey', 'red']).optional(),
  prop: z.enum(['phone', 'bandage', 'none']).optional(),
  anim: z.enum(['walk', 'run', 'none']).optional(),
  /** how this character looks (the protagonist defaults to the style kit's look) */
  look: z.enum(['hoodie', 'hair', 'tall', 'child', 'elder', 'coat', 'dress', 'pale', 'zombie', 'alien', 'police']).optional(),
  /** the character is not there until this anchor (flickers in), or leaves at vanishAt */
  appearAt: anchor.optional(),
  vanishAt: anchor.optional(),
}).strict();

export const BubbleSchema = z.object({
  dir: z.enum(['in', 'out']),
  text: txt(90).optional(),
  photo: z.string().max(40).optional(),
  typing: z.boolean().optional(),
  time: z.string().max(24).optional(),
  at: anchor.optional(),
}).strict();

export const SceneSchema = z.object({
  id: z.string().regex(/^[a-z][a-z0-9_-]{1,31}$/, 'id must be lowercase letters/digits/-/_ (2-32 chars) starting with a letter'),
  scene: z.enum(SCENE_KINDS),
  vo: z.string().trim().min(1).max(400),
  clock,
  clockFlash: z.boolean().optional(),
  hud: z.boolean().optional(),
  accent: z.enum(['lime', 'blue', 'orange']).optional(),
  cam: z.enum(CAM_NAMES).optional(),
  transition: z.enum(['cut', 'fade', 'dip', 'whip']).optional(),
  pauseSec: z.number().min(0.2).max(3.0).optional(),
  chars: z.array(CharSchema).max(4).optional(),
  params: z.record(z.string(), z.unknown()).optional(),
  ruleChip: z.object({ n: z.number().int().min(1).max(20), text: txt(40), at: anchor.optional() }).strict().optional(),
  knock: z.array(z.union([txt(12), z.object({ text: txt(12), at: anchor.optional(), side: z.enum(['behind', 'close']).optional(), cause: z.string().max(140).optional() }).strict()])).min(1).max(4).optional(),
  /** mid-roll re-hook: this scene restarts attention (new rule, sound cut, clock jump line) */
  rehook: z.boolean().optional(),
  /** who speaks this scene's vo: the narrator (default) or a character voice; character lines get orange captions */
  voice: z.enum(['narrator', 'girl', 'woman', 'man', 'oldman', 'oldwoman', 'child', 'monster']).optional(),
  /** extra life in a wide shot: a crowd, vehicles, animals, a coloured light wash */
  crowd: z.object({ kind: z.enum(['zombies', 'people', 'shadows', 'police']), count: z.number().int().min(3).max(14).optional(), moving: z.enum(['toward', 'across', 'still']).optional(), at: anchor.optional() }).strict().optional(),
  extras: z.array(z.enum(['policeCar', 'ambulance', 'fireTruck', 'car', 'dog', 'cat', 'crows'])).max(3).optional(),
  lights: z.enum(['police', 'fire', 'alarm', 'neon']).optional(),
  /** rule numbers this scene pays off (obeyed, broken, or turned against the protagonist) */
  payoff: z.array(z.number().int().min(1).max(5)).max(5).optional(),
  /** acoustic space for SFX placement; defaults by scene kind */
  room: z.enum(['small', 'hallway', 'stairwell', 'outdoors']).optional(),
  /** why the clock jumped to this value (required by the writer when the clock moves more than 2 minutes) */
  clockReason: z.string().max(140).optional(),
  lowerThird: txt(40).optional(),
  lowerThirdTone: z.enum(['blue', 'orange', 'white']).optional(),
  lowerThirdPos: z.enum(['left', 'center']).optional(),
  lowerThirdStyle: z.enum(['line', 'box']).optional(),
  fx: z.array(z.object({ name: z.enum(FX_NAMES), at: anchor.optional(), args: z.record(z.string(), z.unknown()).optional() }).strict()).max(6).optional(),
  sfx: z.array(z.object({ cue: z.enum(SFX_CUE_NAMES), at: anchor.optional(), gainDb: z.number().min(-40).max(0).optional(), duckBefore: z.number().int().min(0).max(600).optional() }).strict()).max(8).optional(),
  phone: z.object({
    notification: z.object({ from: txt(28), text: txt(90) }).strict().optional(),
    contact: z.object({ name: txt(24), sub: z.string().max(24).optional() }).strict().optional(),
    thread: z.array(BubbleSchema).min(1).max(8).optional(),
    typing: z.object({ text: txt(60), at: anchor.optional() }).strict().optional(),
    lockDate: z.string().max(32).optional(),
  }).strict().optional(),
}).strict();

const PollOpt = z.object({ label: z.string().trim().min(1).max(14), icon: z.enum(ICONS), color: z.enum(['blue', 'orange']) }).strict();

export const EpisodeSchema = z.object({
  series: z.object({
    tag: txt(28),
    night: z.number().int().min(1).max(999),
    unit: txt(16),
    nextTime: z.string().regex(/^\d{1,2}:\d{2}( ?[AP]M)?$/, 'nextTime must look like 2:41 AM'),
    part: z.number().int().min(1).max(4).optional(),
    arc: z.enum(['complete', 'continues']).optional(),
    title: z.string().trim().max(60).optional(),
    /** rules (default): a rules story with rule cards; horror: a straight scary story with no rules */
    format: z.enum(['rules', 'horror']).optional(),
    style: z.enum(LOOK_NAMES).optional(),
    kit: z.object({
      grade: z.enum(LOOK_NAMES), captionAccent: z.enum(KIT_POOLS.captionAccent), captionEntrance: z.enum(KIT_POOLS.captionEntrance),
      ruleCard: z.enum(KIT_POOLS.ruleCard), locationSet: z.enum(KIT_POOLS.locationSet), transitionPack: z.enum(KIT_POOLS.transitionPack),
      character: z.enum(KIT_POOLS.character), bed: z.enum(KIT_POOLS.bed), sting: z.enum(KIT_POOLS.sting),
    }).strict().optional(),
  }).strict(),
  scenes: z.array(SceneSchema).min(1).max(24),
  /** on-screen hook line readable at frame 0 (same words as the first sentence, max 2 lines) */
  hook: z.object({ screen: txt(60), pattern: z.enum(['constraint', 'wrongDetail', 'ruleFirst', 'countdown', 'inversion']).optional() }).strict().optional(),
  poll: z.object({ question: txt(28), vo: z.string().trim().min(1).max(200), a: PollOpt, b: PollOpt }).strict(),
  teaser: z.object({ vo: z.string().trim().max(120).optional() }).strict(),
}).strict();

export type Episode = z.infer<typeof EpisodeSchema>;
export type SceneDef = z.infer<typeof SceneSchema>;
