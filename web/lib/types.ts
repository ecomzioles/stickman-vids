// Shapes of the documents the studio run writes. Every field is optional on purpose:
// the run evolves, and the dashboard must never crash on a missing key.

export type Platform = 'instagram' | 'youtube' | 'tiktok';
export const PLATFORMS: Platform[] = ['instagram', 'youtube', 'tiktok'];

export type StyleId = 'midnight' | 'crimson' | 'sodium' | 'ice' | 'toxic' | 'vhs' | 'noir';

export interface Doc<T> {
  id: string;
  data: T;
  version?: number;
  updatedAt?: string;
}

export interface Settings {
  paused?: boolean;
  platforms?: Partial<Record<Platform, boolean>>;
  slotsLocal?: string[];
  timezone?: string;
  runningSince?: number | null;
  lastRunAt?: number | null;
  direction?: string;
  nextStyle?: 'auto' | StyleId;
  accounts?: Partial<Record<Platform, AccountInfo>>;
  aheadDays?: number;
  threadWarnAfter?: number;
  autoReplies?: Partial<Record<Platform, { on?: boolean; labels?: Record<string, boolean> }>>;
  replyLimits?: { perHour?: number; perDay?: number };
  soundChoices?: Record<string, string>;
}

export interface AccountInfo {
  handle?: string;
  channelId?: string;
  verified?: boolean;
  connectedAs?: string;
}

export interface Poll {
  question?: string;
  a?: string;
  b?: string;
}

export interface SeriesHistoryItem {
  at?: number;
  episodeId?: string;
  night?: number;
  part?: number;
  title?: string;
}

export interface Series {
  tag?: string;
  premise?: string;
  unit?: string;
  night?: number;
  part?: number;
  arc?: 'continues' | 'complete';
  style?: StyleId | string;
  facts?: string[];
  openThreads?: string[];
  lastPoll?: Poll | null;
  winner?: string | null;
  nextTime?: string;
  history?: SeriesHistoryItem[];
}

export interface Arc {
  tag?: string;
  premise?: string;
  style?: StyleId | string;
  unit?: string;
  status?: 'continues' | 'complete';
  parts?: { part?: number; episodeId?: string; night?: number; at?: number }[];
  startedAt?: number;
  lastPoll?: Poll | null;
  winner?: string | null;
}

export type PlatformStatus = 'published' | 'scheduled' | 'queued' | 'failed' | 'skipped';
export type PostStatus = 'published' | 'partial' | 'queued' | 'failed';

export interface PlatformPost {
  status?: PlatformStatus;
  url?: string | null;
  id?: string | null;
  views?: number | null;
  likes?: number | null;
  comments?: number | null;
  publishAt?: number | null;
  error?: string | null;
  updatedAt?: number | string | null;
}

export interface Post {
  episodeId?: string;
  /** 720p preview hosted in Supabase storage (the dashboard player) */
  videoUrl?: string | null;
  posterUrl?: string | null;
  title?: string;
  hook?: string;
  seriesTag?: string;
  night?: number;
  part?: number;
  arc?: string;
  style?: StyleId | string;
  durationSec?: number;
  publishedAt?: number | null;
  createdAt?: number;
  status?: PostStatus;
  thumb?: string | null;
  rules?: string[];
  poll?: string;
  pollOptions?: { a?: string; b?: string };
  qa?: { errors?: number | string[]; warnings?: number | string[] };
  loudness?: number | { lufs?: number; truePeak?: number } | null;
  voice?: { f0?: number; provider?: string };
  platforms?: Partial<Record<Platform, PlatformPost>>;
}

export interface PlatformMetric {
  views?: number | null;
  likes?: number | null;
  comments?: number | null;
  followers?: number | null;
}

export interface MetricsSnapshot {
  ts?: number;
  totals?: { views?: number | null; likes?: number | null; comments?: number | null };
  perPlatform?: Partial<Record<Platform, PlatformMetric>>;
  perPost?: Record<string, Partial<Record<Platform, number | null>>>;
}

export interface LogEntry {
  level?: 'info' | 'warn' | 'error';
  msg?: string;
  ts?: number;
}

export interface YtQueueItem {
  episodeId?: string;
  title?: string;
  status?: 'queued' | 'uploading';
  queuedAt?: number;
  sizeBytes?: number;
}

export interface Idea {
  text?: string;
  createdAt?: number;
  status?: 'new' | 'used';
  usedBy?: string;
}

export interface RequestDoc {
  type?: 'post_now' | 'sync_metrics';
  createdAt?: number;
  status?: 'pending' | 'running' | 'done' | 'failed';
  note?: string;
  doneAt?: number;
  result?: string;
}

/* ------------------------------------------------------------------ V2 collections */

export type VaultStatus = 'draft' | 'ready' | 'scheduled' | 'held' | 'publishing' | 'published' | 'failed' | 'reserve';

export interface HookAlt {
  text?: string;
  pattern?: string;
  scores?: { clarity?: number; curiosity?: number; stakes?: number };
}

export interface VaultItem {
  storyId?: string;
  episodeId?: string;
  status?: VaultStatus;
  slotAt?: number | null;
  title?: string;
  hook?: string;
  hookAlternatives?: HookAlt[];
  synopsis?: string;
  runtimeSec?: number;
  words?: number;
  scores?: { hook?: number; clarity?: number; payoff?: number; pacing?: number };
  critic?: {
    plotHoles?: { scene?: string; problem?: string }[];
    unpaidSetups?: string[];
    unmotivatedActions?: string[];
    canonConflicts?: string[];
    oneSentenceSummary?: string;
  };
  readerTest?: { pass?: boolean; qa?: { q?: string; a?: string; expected?: string }[] };
  kit?: Partial<Record<'grade' | 'captionAccent' | 'captionEntrance' | 'ruleCard' | 'locationSet' | 'transitionPack' | 'character' | 'bed' | 'sting', string>>;
  arcTag?: string;
  part?: number;
  style?: string;
  previewUrl?: string | null;
  previewNoCapsUrl?: string | null;
  stills?: { sceneId?: string; url?: string; t?: number }[];
  script?: { sceneId?: string; start?: number; end?: number; text?: string }[];
  rules?: { n?: number; text?: string; payoffScene?: string }[];
  knocks?: { sceneId?: string; t?: number; cause?: string }[];
  canonUsed?: string[];
  canonAdded?: string[];
  createdAt?: number;
  notice?: string;
}

export interface Bible {
  world?: string;
  entity?: { what?: string; wants?: string; can?: string[] | string; cannot?: string[] | string };
  ruleSystem?: { rule?: string; author?: string; trueReason?: string; ifBroken?: string; setupIn?: number; paidOffIn?: number | null }[];
  protagonist?: { role?: string; want?: string; flaw?: string; fear?: string };
  canon?: { fact?: string; episode?: number | string }[];
  openThreads?: { thread?: string; plannedPayoffNight?: number; openedIn?: number; closedIn?: number | null }[];
}

export interface LedgerEntry {
  premise?: string;
  rules?: string[];
  entity?: string;
  locations?: string[];
  title?: string;
  hook?: string;
  kit?: VaultItem['kit'];
  similarity?: { max?: number; against?: string; method?: string };
  at?: number;
}

export interface Guard {
  repetitiveness?: number;
  heatmap?: { ids?: string[]; matrix?: number[][] };
  licenses?: { asset?: string; source?: string; licence?: string; proof?: string | null; ok?: boolean }[];
  voiceLicenceNote?: string;
  claims?: { status?: 'ok' | 'not_available' | string; items?: { platform?: string; kind?: string; detail?: string; at?: number }[] };
}

export type CommentStatus = 'new' | 'queued' | 'auto_replied' | 'needs_me' | 'hidden' | 'spam' | 'ignored';

export interface CommentDoc {
  platform?: Platform;
  mediaId?: string;
  episodeId?: string;
  author?: string;
  authorId?: string;
  text?: string;
  likes?: number;
  ts?: number;
  label?: string;
  sentiment?: string | number;
  safety?: string;
  priority?: number;
  status?: CommentStatus;
  scheduledAt?: number | null;
  reply?: { text?: string; at?: number; id?: string } | null;
  suggestions?: string[];
}

export interface ActionDoc {
  ts?: number;
  platform?: Platform;
  kind?: 'seed' | 'reply' | 'hide' | 'spam' | 'undo';
  commentId?: string;
  episodeId?: string;
  label?: string;
  decision?: string;
  text?: string;
  result?: string;
  undoable?: boolean;
}

export interface PollDoc {
  question?: string;
  a?: string;
  b?: string;
  votes?: { a?: number; b?: number };
  voters?: number;
  winner?: string | null;
  override?: string | null;
}

export interface RetentionDoc {
  platform?: Platform;
  curve?: { x?: number; y?: number }[];
  durationSec?: number;
  hold3s?: number;
  biggestDrop?: { atSec?: number; delta?: number; line?: string };
}

export interface AbTest {
  variants?: { text?: string; platform?: Platform; slotAt?: number; hold3s?: number | null; views24h?: number | null; n?: number | null }[];
  winner?: string | number | null;
  confidence?: number | null;
  minSample?: number;
}

export interface CostDoc {
  voiceChars?: number;
  apiCalls?: number;
  renderMinutes?: number;
  estSpend?: number;
  byEpisode?: Record<string, { voiceChars?: number; renderMinutes?: number; est?: number }>;
  quotas?: Partial<Record<Platform, { used?: number; limit?: number; period?: 'day' | 'month' }>>;
  diskMB?: number;
  diskLimitMB?: number;
}

export interface HealthDoc {
  status?: 'ok' | 'warn' | 'error';
  checks?: { name?: string; ok?: boolean; detail?: string; at?: number }[];
  tokens?: { platform?: Platform | string; expiresAt?: number | null }[];
  failed?: { storyId?: string; stage?: string; error?: string; at?: number }[];
}

export interface SoundCatalog {
  cues?: { cue?: string; label?: string; variants?: { id?: string; kind?: 'file' | 'recipe'; previewUrl?: string | null; licence?: string; note?: string }[]; chosen?: string }[];
}

export interface Collections {
  settings: Doc<Settings>[];
  series: Doc<Series>[];
  arcs: Doc<Arc>[];
  posts: Doc<Post>[];
  metrics: Doc<MetricsSnapshot>[];
  log: Doc<LogEntry>[];
  ytqueue: Doc<YtQueueItem>[];
  ideas: Doc<Idea>[];
  requests: Doc<RequestDoc>[];
  notes: Doc<Record<string, unknown>>[];
  vault: Doc<VaultItem>[];
  bible: Doc<Bible>[];
  ledger: Doc<LedgerEntry>[];
  guard: Doc<Guard>[];
  comments: Doc<CommentDoc>[];
  actions: Doc<ActionDoc>[];
  polls: Doc<PollDoc>[];
  retention: Doc<RetentionDoc>[];
  abtests: Doc<AbTest>[];
  costs: Doc<CostDoc>[];
  health: Doc<HealthDoc>[];
  sounds: Doc<SoundCatalog>[];
}

export type CollectionName = keyof Collections;
