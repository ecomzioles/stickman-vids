// Common adapter contract. Adapters never touch the network: each operation returns a ToolCall plan for the scheduled agent
// (or, for the MockAdapter, for its in-memory executor), and a parser turns the recorded tool response back into our types.
import { StudioError } from '../../core/errors.ts';
import type { Comment, Platform, ToolCall } from '../types.ts';

export type Operation = 'list' | 'reply' | 'postTopLevel' | 'hide' | 'unhide' | 'markSpam' | 'deleteOwn' | 'pin';
export interface Capability { available: boolean; via: 'tool' | 'proxy' | 'manual' | 'none'; tool?: string; note: string }
export type Capabilities = Record<Operation, Capability>;

export interface ListTarget { mediaId: string; episodeId: string | null; cursor: string | null; pageToken?: string | null }
export interface ListResult { comments: Comment[]; cursor: string | null; nextPage: string | null; ownIds: string[] }
export interface WriteResult { ok: boolean; id: string | null; error: string | null }

export interface CommentAdapter {
  readonly platform: Platform;
  readonly account: string;
  capabilities(): Capabilities;
  /** New comments since `cursor` (an ISO timestamp of the newest comment already seen). */
  listNew(t: ListTarget, ref: string): ToolCall;
  parseList(response: unknown, t: ListTarget): ListResult;
  reply(parentCommentId: string, text: string, ref: string, mediaId?: string): ToolCall;
  postTopLevel(mediaId: string, text: string, ref: string): ToolCall;
  hide(commentId: string, ref: string): ToolCall;
  unhide(commentId: string, ref: string): ToolCall;
  markSpam(commentId: string, ref: string): ToolCall;
  deleteOwn(commentId: string, ref: string): ToolCall;
  /** Parses the response of any write call above. */
  parseWrite(response: unknown, op: Operation): WriteResult;
}

export const unavailable = (platform: Platform, op: Operation, why: string) =>
  new StudioError('E_COMMENTS_UNAVAILABLE', 'publish', `${platform}: ${op} is not available (${why})`, 'Do it by hand in the app, or leave it; the comment system skips it.');

export function requireCap(a: CommentAdapter, op: Operation): void {
  const c = a.capabilities()[op];
  if (!c.available) throw unavailable(a.platform, op, c.note);
}

export const call = (ref: string, via: ToolCall['via'], tool_slug: string, args: Record<string, unknown>, account: string, purpose: string, workbenchCode: string | null = null): ToolCall =>
  ({ ref, via, tool_slug, arguments: args, account, purpose, notBefore: null, workbenchCode });

/** Composio wraps every result as {successful, data, error}; MULTI_EXECUTE nests it once more under `response`. Unwrap both. */
export function unwrap(resp: unknown): { ok: boolean; data: any; error: string | null } {
  let r: any = resp;
  if (r && typeof r === 'object' && 'response' in r && r.response && typeof r.response === 'object') r = r.response;
  if (!r || typeof r !== 'object') return { ok: false, data: null, error: 'empty response' };
  const ok = r.successful !== false && !r.error;
  return { ok, data: r.data ?? null, error: r.error ? String(r.error) : ok ? null : 'unsuccessful' };
}

export const isoToMs = (s: string | undefined | null) => { const t = s ? Date.parse(s.replace(/\+0000$/, 'Z')) : NaN; return Number.isFinite(t) ? t : 0; };
export const newerThan = (ts: number, cursor: string | null) => !cursor || ts > isoToMs(cursor);
export const maxCursor = (cursor: string | null, comments: { ts: number }[]) => {
  const m = Math.max(cursor ? isoToMs(cursor) : 0, ...comments.map(c => c.ts));
  return m > 0 ? new Date(m).toISOString() : cursor;
};
