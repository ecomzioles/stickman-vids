// YouTube Data API via Composio (slugs and argument names verified with COMPOSIO_GET_TOOL_SCHEMAS on 2026-10-22).
// Hide = moderationStatus heldForReview (undo: published). Spam = rejected (undo: published). There is no Composio tool for
// comments.markAsSpam (deprecated by Google) and the API has no pin endpoint: pinning is a manual task with a Studio link.
import { Comment, type ToolCall } from '../types.ts';
import { call, unwrap, isoToMs, newerThan, maxCursor, type Capabilities, type CommentAdapter, type ListResult, type ListTarget, type Operation, type WriteResult } from './contract.ts';

export const YT_DEFAULTS = { account: 'youtube_heder-fray', channelId: 'UC88L96f8BJKZm8wHMi6x_LQ' };
export const studioCommentsLink = (videoId: string) => `https://studio.youtube.com/video/${videoId}/comments`;

export class YouTubeAdapter implements CommentAdapter {
  readonly platform = 'youtube' as const;
  constructor(readonly account = YT_DEFAULTS.account, readonly channelId = YT_DEFAULTS.channelId) {}

  capabilities(): Capabilities {
    return {
      list: { available: true, via: 'tool', tool: 'YOUTUBE_LIST_COMMENT_THREADS2', note: 'top-level comments + up to 5 replies per thread, newest threads first' },
      reply: { available: true, via: 'tool', tool: 'YOUTUBE_CREATE_COMMENT_REPLY', note: 'parentId must be a top-level comment id' },
      postTopLevel: { available: true, via: 'tool', tool: 'YOUTUBE_POST_COMMENT', note: 'needs videoId + channelId' },
      hide: { available: true, via: 'tool', tool: 'YOUTUBE_SET_COMMENT_MODERATION_STATUS', note: 'moderationStatus heldForReview' },
      unhide: { available: true, via: 'tool', tool: 'YOUTUBE_SET_COMMENT_MODERATION_STATUS', note: 'moderationStatus published' },
      markSpam: { available: true, via: 'tool', tool: 'YOUTUBE_SET_COMMENT_MODERATION_STATUS', note: 'moderationStatus rejected (no markAsSpam tool); author not banned' },
      deleteOwn: { available: true, via: 'tool', tool: 'YOUTUBE_DELETE_COMMENT', note: 'only comments the channel wrote' },
      pin: { available: false, via: 'manual', note: 'the YouTube Data API has no pin endpoint: manual task with the Studio link' },
    };
  }

  listNew(t: ListTarget, ref: string): ToolCall {
    const args: Record<string, unknown> = { part: 'snippet,replies', videoId: t.mediaId, order: 'time', maxResults: 100, textFormat: 'plainText' };
    if (t.pageToken) args.pageToken = t.pageToken;
    return call(ref, 'composio', 'YOUTUBE_LIST_COMMENT_THREADS2', args, this.account, `list new YouTube comments on ${t.mediaId}`);
  }

  parseList(response: unknown, t: ListTarget): ListResult {
    const { ok, data, error } = unwrap(response);
    if (!ok) throw new Error(`YouTube list failed: ${error}`);
    const items: any[] = data?.items ?? [];
    const out: Comment[] = []; const ownIds: string[] = []; let oldestThread = Infinity;
    const take = (c: any, parentId: string | null) => {
      const s = c?.snippet ?? {}; const ts = isoToMs(s.publishedAt); const authorId = s.authorChannelId?.value ?? '';
      if (!c?.id) return;
      if (authorId && authorId === this.channelId) { ownIds.push(c.id); return; }
      if (!newerThan(ts, t.cursor)) return;
      out.push(Comment.parse({ platform: 'youtube', commentId: c.id, parentId, mediaId: s.videoId ?? t.mediaId, episodeId: t.episodeId,
        author: s.authorDisplayName ?? '', authorId, text: s.textOriginal ?? s.textDisplay ?? '', likes: s.likeCount ?? 0, ts }));
    };
    for (const th of items) {
      const top = th?.snippet?.topLevelComment; if (!top) continue;
      oldestThread = Math.min(oldestThread, isoToMs(top.snippet?.publishedAt));
      take(top, null);
      for (const r of th.replies?.comments ?? []) take(r, top.id);
    }
    // threads come newest first: only page further while this page is still entirely newer than the cursor
    const nextPage = data?.nextPageToken && newerThan(oldestThread, t.cursor) ? String(data.nextPageToken) : null;
    return { comments: out, cursor: maxCursor(t.cursor, out), nextPage, ownIds };
  }

  reply(parentCommentId: string, text: string, ref: string): ToolCall {
    return call(ref, 'composio', 'YOUTUBE_CREATE_COMMENT_REPLY', { parentId: parentCommentId, textOriginal: text }, this.account, `reply to ${parentCommentId}`);
  }
  postTopLevel(mediaId: string, text: string, ref: string): ToolCall {
    return call(ref, 'composio', 'YOUTUBE_POST_COMMENT', { videoId: mediaId, channelId: this.channelId, textOriginal: text }, this.account, `top-level comment on ${mediaId}`);
  }
  private moderate(id: string, status: 'heldForReview' | 'published' | 'rejected', ref: string, why: string): ToolCall {
    return call(ref, 'composio', 'YOUTUBE_SET_COMMENT_MODERATION_STATUS', { id, moderationStatus: status, ...(status === 'rejected' ? { banAuthor: false } : {}) }, this.account, why);
  }
  hide(id: string, ref: string) { return this.moderate(id, 'heldForReview', ref, `hide ${id}`); }
  unhide(id: string, ref: string) { return this.moderate(id, 'published', ref, `unhide ${id}`); }
  markSpam(id: string, ref: string) { return this.moderate(id, 'rejected', ref, `reject ${id} as spam`); }
  deleteOwn(id: string, ref: string) { return call(ref, 'composio', 'YOUTUBE_DELETE_COMMENT', { id }, this.account, `delete our comment ${id}`); }

  parseWrite(response: unknown, op: Operation): WriteResult {
    const { ok, data, error } = unwrap(response);
    if (!ok) return { ok: false, id: null, error };
    if (op === 'postTopLevel') return { ok: true, id: data?.snippet?.topLevelComment?.id ?? data?.id ?? null, error: null };
    if (op === 'reply') return { ok: !!data?.id, id: data?.id ?? null, error: data?.id ? null : 'no id in response' };
    if (op === 'deleteOwn') return data?.deleted === false ? { ok: false, id: null, error: data?.error?.message ?? 'not deleted' } : { ok: true, id: data?.comment_id ?? null, error: null };
    return data?.success === false ? { ok: false, id: null, error: data?.message ?? 'moderation failed' } : { ok: true, id: null, error: null };
  }
}
