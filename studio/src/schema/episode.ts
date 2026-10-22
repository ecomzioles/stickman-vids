import { z } from 'zod';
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
  knock: z.array(z.union([txt(12), z.object({ text: txt(12), at: anchor.optional() }).strict()])).min(1).max(4).optional(),
  lowerThird: txt(40).optional(),
  lowerThirdTone: z.enum(['blue', 'orange', 'white']).optional(),
  lowerThirdPos: z.enum(['left', 'center']).optional(),
  lowerThirdStyle: z.enum(['line', 'box']).optional(),
  fx: z.array(z.object({ name: z.enum(FX_NAMES), at: anchor.optional(), args: z.record(z.string(), z.unknown()).optional() }).strict()).max(6).optional(),
  sfx: z.array(z.object({ cue: z.enum(SFX_CUE_NAMES), at: anchor.optional(), gainDb: z.number().min(-40).max(0).optional() }).strict()).max(8).optional(),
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
  }).strict(),
  scenes: z.array(SceneSchema).min(1).max(24),
  poll: z.object({ question: txt(28), vo: z.string().trim().min(1).max(200), a: PollOpt, b: PollOpt }).strict(),
  teaser: z.object({ vo: z.string().trim().max(120).optional() }).strict(),
}).strict();

export type Episode = z.infer<typeof EpisodeSchema>;
export type SceneDef = z.infer<typeof SceneSchema>;
