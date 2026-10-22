// Comment system types + zod schemas (V2 brief §10). Shapes match the dashboard's night.docs collections:
// comments/<platform>_<commentId>, actions/<id>, polls/<episodeId>, settings/main, requests/<id>.
// All timestamps are epoch milliseconds (the same unit posts/<id> uses).
import { z } from 'zod';

export const PLATFORMS = ['youtube', 'instagram', 'tiktok'] as const;
export const Platform = z.enum(PLATFORMS);
export type Platform = z.infer<typeof Platform>;

export const LABELS = ['poll_vote', 'question', 'praise', 'theory', 'criticism', 'spam', 'abuse', 'self_promo', 'other'] as const;
export const Label = z.enum(LABELS);
export type Label = z.infer<typeof Label>;

export const Sentiment = z.enum(['positive', 'neutral', 'negative']);
export type Sentiment = z.infer<typeof Sentiment>;

/** Stop-list categories: never auto-replied, always routed to Needs-me. 'none' = safe. */
export const SAFETY = ['none', 'self_harm', 'minors', 'health', 'legal', 'doxxing', 'hate'] as const;
export const Safety = z.enum(SAFETY);
export type Safety = z.infer<typeof Safety>;

export const STATUSES = ['new', 'queued', 'auto_replied', 'needs_me', 'hidden', 'spam', 'ignored'] as const;
export const CommentStatus = z.enum(STATUSES);
export type CommentStatus = z.infer<typeof CommentStatus>;

export const Vote = z.enum(['a', 'b']).nullable();
export type Vote = z.infer<typeof Vote>;

/** A comment as stored in comments/<platform>_<commentId>. */
export const Comment = z.object({
  platform: Platform,
  commentId: z.string().min(1),
  parentId: z.string().nullable().default(null),
  mediaId: z.string().min(1),
  episodeId: z.string().nullable().default(null),
  author: z.string(),
  authorId: z.string(),
  text: z.string(),
  likes: z.number().int().nonnegative().default(0),
  ts: z.number(),
  own: z.boolean().default(false),
  label: Label.nullable().default(null),
  sentiment: Sentiment.nullable().default(null),
  safety: Safety.nullable().default(null),
  vote: Vote.default(null),
  priority: z.number().int().min(0).max(100).default(0),
  status: CommentStatus.default('new'),
  scheduledAt: z.number().nullable().default(null),
  draft: z.string().nullable().default(null),
  reply: z.object({ text: z.string(), at: z.number(), id: z.string().nullable() }).nullable().default(null),
  suggestions: z.array(z.string()).default([]),
  classifiedBy: z.enum(['heuristic', 'agent', 'merged']).nullable().default(null),
  reasons: z.array(z.string()).default([]),
});
export type Comment = z.infer<typeof Comment>;
export const commentDocId = (c: { platform: Platform; commentId: string }) => `${c.platform}_${c.commentId}`;

export const ActionKind = z.enum(['seed', 'reply', 'hide', 'spam', 'undo']);
export type ActionKind = z.infer<typeof ActionKind>;
/** Audit trail entry, actions/<id>. */
export const Action = z.object({
  id: z.string(),
  ts: z.number(),
  platform: Platform,
  kind: ActionKind,
  commentId: z.string().nullable(),
  targetId: z.string().nullable().default(null), // id of our created comment (seed/reply), for undo
  mediaId: z.string().nullable().default(null),
  episodeId: z.string().nullable(),
  authorId: z.string().nullable().default(null),
  label: Label.nullable(),
  decision: z.string(),
  text: z.string().nullable(),
  result: z.enum(['planned', 'ok', 'failed', 'unavailable', 'undone']),
  error: z.string().nullable().default(null),
  undoable: z.boolean(),
  undoOf: z.string().nullable().default(null),
});
export type Action = z.infer<typeof Action>;

/** polls/<episodeId>. */
export const PollDoc = z.object({
  episodeId: z.string(),
  question: z.string(),
  a: z.string(),
  b: z.string(),
  votes: z.object({ a: z.number().int(), b: z.number().int() }),
  voters: z.number().int(),
  winner: z.enum(['a', 'b', 'tie']).nullable(),
  override: z.enum(['a', 'b']).nullable().default(null),
  updatedAt: z.number(),
});
export type PollDoc = z.infer<typeof PollDoc>;

const LabelToggles = z.object({
  poll_vote: z.boolean().default(true), question: z.boolean().default(true), praise: z.boolean().default(true),
  theory: z.boolean().default(true), criticism: z.boolean().default(true), other: z.boolean().default(false),
}).default({});
const PlatformAuto = (on: boolean) => z.object({ on: z.boolean().default(on), labels: LabelToggles }).default({});

/** Comment fields of settings/main (other fields of that doc are left alone: parsed with passthrough). */
export const CommentSettings = z.object({
  autoReplies: z.object({ youtube: PlatformAuto(true), instagram: PlatformAuto(true), tiktok: PlatformAuto(false) }).default({}),
  replyLimits: z.object({ perHour: z.number().int().positive().default(20), perDay: z.number().int().positive().default(120) }).default({}),
  criticismMode: z.enum(['reply', 'ignore']).default('reply'),
  pacing: z.object({
    minDelayMin: z.number().default(2), maxDelayMin: z.number().default(25), minSpacingSec: z.number().default(90),
    maxPerUserPerVideo: z.number().int().default(2), maxPerRunPerPlatform: z.number().int().default(6),
  }).default({}),
  similarityThreshold: z.number().min(0).max(1).default(0.6),
  seedComments: z.boolean().default(true),
  slotsLocal: z.array(z.string()).default(['13:15', '21:15']),
  timezone: z.string().default('Europe/London'),
}).passthrough();
export type CommentSettings = z.infer<typeof CommentSettings>;
export const defaultSettings = (): CommentSettings => CommentSettings.parse({});

/** requests/<id> written by the dashboard. */
export const Request = z.discriminatedUnion('type', [
  z.object({ type: z.literal('comment_reply'), commentId: z.string(), platform: Platform, text: z.string().min(1) }).passthrough(),
  z.object({ type: z.literal('undo'), actionId: z.string() }).passthrough(),
  z.object({ type: z.literal('poll_override'), episodeId: z.string(), winner: z.enum(['a', 'b']).nullable() }).passthrough(),
]);
export type Request = z.infer<typeof Request>;

/** The part of posts/<episodeId> this system reads. */
export const PostDoc = z.object({
  episodeId: z.string(),
  title: z.string().default(''),
  seriesTag: z.string().optional(),
  night: z.number().optional(),
  poll: z.string().optional(),
  pollOptions: z.object({ a: z.string(), b: z.string() }).optional(),
  publishedAt: z.number().nullable().optional(),
  nextEpisodeAt: z.number().nullable().optional(),
  canon: z.array(z.string()).optional(),
  secrets: z.array(z.string()).optional(),
  commentSeeds: z.array(z.string()).optional(),
  platforms: z.record(z.object({ id: z.string().nullable().optional(), status: z.string().optional() }).passthrough()).default({}),
}).passthrough();
export type PostDoc = z.infer<typeof PostDoc>;

/** commentstate/main: per-media sync cursors and seed rotation (not shown by the dashboard). */
export const SyncState = z.object({
  cursors: z.record(z.string().nullable()).default({}),
  lastSyncAt: z.record(z.number()).default({}),
  seedTemplate: z.number().int().nullable().default(null),
  seedPlanned: z.record(z.object({ at: z.number(), template: z.number().int(), text: z.string() })).default({}),
}).default({});
export type SyncState = z.infer<typeof SyncState>;

/** One Composio call for the scheduled agent to make. `ref` correlates the result fed back to comments:apply. */
export const ToolCall = z.object({
  ref: z.string(),
  via: z.enum(['composio', 'workbench', 'mock']),
  tool_slug: z.string(),
  arguments: z.record(z.unknown()),
  account: z.string(),
  purpose: z.string(),
  notBefore: z.number().nullable().default(null),
  workbenchCode: z.string().nullable().default(null),
});
export type ToolCall = z.infer<typeof ToolCall>;

export const ManualTask = z.object({ kind: z.literal('pin'), platform: Platform, episodeId: z.string().nullable(), text: z.string(), link: z.string() });
export type ManualTask = z.infer<typeof ManualTask>;
