// Instagram Graph API (Instagram Login) via Composio. Slugs/arguments verified with COMPOSIO_GET_TOOL_SCHEMAS on 2026-10-22;
// the list call (with the nested replies{...} field expansion) was checked read-only against the real account.
// There is no Composio tool to hide a comment (COMPOSIO_SEARCH_TOOLS "hide an Instagram comment" returns only DELETE).
// Hide/unhide therefore go through the documented workbench helper proxy_execute (POST /<comment-id>?hide=true|false, the
// Graph API's comment-moderation call). That path is planned, never executed here, so it is unverified. Instagram has no spam
// flag: markSpam is reported unavailable and the policy hides instead. No pin endpoint either.
import { Comment, type ToolCall } from '../types.ts';
import { call, unwrap, isoToMs, newerThan, maxCursor, type Capabilities, type CommentAdapter, type ListResult, type ListTarget, type Operation, type WriteResult } from './contract.ts';
import { unavailable } from './contract.ts';

export const IG_DEFAULTS = { account: 'instagram_cam-yis', igUserId: '28576290242063132' };
export const IG_FIELDS = 'id,text,username,timestamp,like_count,from,hidden,media,parent_id,replies{id,text,username,timestamp,like_count,from,hidden,parent_id}';
export const IG_MAX_LEN = 300;

export const hideCode = (commentId: string, hide: boolean) => [
  'import json',
  `res, err = proxy_execute("POST", "/${commentId}", "instagram", query_params={"hide": "${hide ? 'true' : 'false'}"})`,
  'print(json.dumps({"successful": err is None, "data": res, "error": err}))',
].join('\n');

export class InstagramAdapter implements CommentAdapter {
  readonly platform = 'instagram' as const;
  constructor(readonly account = IG_DEFAULTS.account, readonly igUserId = IG_DEFAULTS.igUserId) {}

  capabilities(): Capabilities {
    return {
      list: { available: true, via: 'tool', tool: 'INSTAGRAM_GET_IG_MEDIA_COMMENTS', note: 'own media only; replies via nested field expansion' },
      reply: { available: true, via: 'tool', tool: 'INSTAGRAM_POST_IG_COMMENT_REPLIES', note: 'max 300 chars, ≤4 hashtags, ≤1 URL, not all caps; reply to top-level comments' },
      postTopLevel: { available: true, via: 'tool', tool: 'INSTAGRAM_POST_IG_MEDIA_COMMENTS', note: 'own media; same text limits' },
      hide: { available: true, via: 'proxy', tool: 'COMPOSIO_REMOTE_WORKBENCH', note: 'no Composio tool: workbench proxy_execute POST /<id>?hide=true (unverified here)' },
      unhide: { available: true, via: 'proxy', tool: 'COMPOSIO_REMOTE_WORKBENCH', note: 'proxy_execute POST /<id>?hide=false (unverified here)' },
      markSpam: { available: false, via: 'none', note: 'the Graph API has no spam flag; policy hides instead' },
      deleteOwn: { available: true, via: 'tool', tool: 'INSTAGRAM_DELETE_COMMENT', note: 'comments our account wrote' },
      pin: { available: false, via: 'manual', note: 'no pin endpoint in the Graph API / Composio' },
    };
  }

  listNew(t: ListTarget, ref: string): ToolCall {
    const args: Record<string, unknown> = { ig_media_id: t.mediaId, limit: 50, fields: IG_FIELDS };
    if (t.pageToken) args.after = t.pageToken;
    return call(ref, 'composio', 'INSTAGRAM_GET_IG_MEDIA_COMMENTS', args, this.account, `list Instagram comments on ${t.mediaId}`);
  }

  parseList(response: unknown, t: ListTarget): ListResult {
    const { ok, data, error } = unwrap(response);
    if (!ok) throw new Error(`Instagram list failed: ${error}`);
    const items: any[] = data?.data ?? [];
    const out: Comment[] = []; const ownIds: string[] = [];
    const take = (c: any, parentId: string | null) => {
      if (!c?.id) return;
      const authorId = c.from?.id ?? c.user?.id ?? ''; const ts = isoToMs(c.timestamp);
      if (authorId === this.igUserId) { ownIds.push(c.id); return; }
      if (!newerThan(ts, t.cursor)) return;
      out.push(Comment.parse({ platform: 'instagram', commentId: c.id, parentId: c.parent_id ?? parentId, mediaId: c.media?.id ?? t.mediaId, episodeId: t.episodeId,
        author: c.from?.username ?? c.username ?? '', authorId, text: c.text ?? '', likes: c.like_count ?? 0, ts, status: c.hidden ? 'hidden' : 'new' }));
    };
    for (const c of items) { take(c, null); for (const r of c.replies?.data ?? []) take(r, c.id); }
    // ordering of this edge is not guaranteed: follow `next` while it exists (the engine bounds pages per run: MAX_PAGES)
    const after = data?.paging?.next && data?.paging?.cursors?.after ? String(data.paging.cursors.after) : null;
    return { comments: out, cursor: maxCursor(t.cursor, out), nextPage: after, ownIds };
  }

  reply(parentCommentId: string, text: string, ref: string): ToolCall {
    return call(ref, 'composio', 'INSTAGRAM_POST_IG_COMMENT_REPLIES', { ig_comment_id: parentCommentId, message: text }, this.account, `reply to ${parentCommentId}`);
  }
  postTopLevel(mediaId: string, text: string, ref: string): ToolCall {
    return call(ref, 'composio', 'INSTAGRAM_POST_IG_MEDIA_COMMENTS', { ig_media_id: mediaId, message: text }, this.account, `top-level comment on ${mediaId}`);
  }
  hide(id: string, ref: string) { const code = hideCode(id, true); return call(ref, 'workbench', 'COMPOSIO_REMOTE_WORKBENCH', { code_to_execute: code }, this.account, `hide ${id} (proxy)`, code); }
  unhide(id: string, ref: string) { const code = hideCode(id, false); return call(ref, 'workbench', 'COMPOSIO_REMOTE_WORKBENCH', { code_to_execute: code }, this.account, `unhide ${id} (proxy)`, code); }
  markSpam(_id: string, _ref: string): ToolCall { throw unavailable('instagram', 'markSpam', this.capabilities().markSpam.note); }
  deleteOwn(id: string, ref: string) { return call(ref, 'composio', 'INSTAGRAM_DELETE_COMMENT', { ig_comment_id: id }, this.account, `delete our comment ${id}`); }

  parseWrite(response: unknown, op: Operation): WriteResult {
    const { ok, data, error } = unwrap(response);
    if (!ok) return { ok: false, id: null, error };
    if (op === 'reply' || op === 'postTopLevel') return data?.id ? { ok: true, id: String(data.id), error: null } : { ok: false, id: null, error: 'no id in response' };
    const success = data?.success ?? data?.data?.success;
    return success === false ? { ok: false, id: null, error: 'not successful' } : { ok: true, id: null, error: null };
  }
}
