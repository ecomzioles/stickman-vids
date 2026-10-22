// In-memory platform + adapter for demo mode and tests. Deterministic: ids and timestamps come from counters and the clock you pass.
// It speaks the same plan/parse contract as the real adapters; execute() plays the platform and returns Composio-shaped responses.
import { Comment, type Platform, type ToolCall } from '../types.ts';
import { call, unwrap, newerThan, maxCursor, type Capabilities, type CommentAdapter, type ListResult, type ListTarget, type Operation, type WriteResult } from './contract.ts';

export interface MockComment { id: string; mediaId: string; parentId: string | null; author: string; authorId: string; text: string; likes: number; ts: number; hidden: boolean; spam: boolean; own: boolean; deleted: boolean }

export class MockPlatform {
  comments: MockComment[] = [];
  calls: ToolCall[] = [];
  private n = 0;
  constructor(readonly platform: Platform, readonly ownId = `own_${platform}`, public clock: () => number = () => 0) {}
  add(mediaId: string, author: string, text: string, ts: number, opts: Partial<Pick<MockComment, 'likes' | 'parentId' | 'authorId'>> = {}): MockComment {
    const c: MockComment = { id: `${this.platform.slice(0, 2)}c${String(++this.n).padStart(4, '0')}`, mediaId, parentId: opts.parentId ?? null, author, authorId: opts.authorId ?? `uid_${author}`,
      text, likes: opts.likes ?? 0, ts, hidden: false, spam: false, own: false, deleted: false };
    this.comments.push(c); return c;
  }
  find(id: string) { return this.comments.find(c => c.id === id && !c.deleted); }
  execute(tc: ToolCall): unknown {
    this.calls.push(tc);
    const a = tc.arguments as Record<string, any>;
    const fail = (error: string) => ({ successful: false, data: null, error });
    switch (tc.tool_slug) {
      case 'MOCK_LIST_COMMENTS': {
        const all = this.comments.filter(c => c.mediaId === a.mediaId && !c.deleted).sort((x, y) => y.ts - x.ts);
        const start = Number(a.page ?? 0) * 50; const page = all.slice(start, start + 50);
        return { successful: true, data: { items: page.map(c => ({ ...c, authorId: c.own ? this.ownId : c.authorId })), next: start + 50 < all.length ? String(Number(a.page ?? 0) + 1) : null } };
      }
      case 'MOCK_REPLY': case 'MOCK_POST': {
        if (tc.tool_slug === 'MOCK_REPLY' && !this.find(a.parentId)) return fail('parent not found');
        const mediaId = tc.tool_slug === 'MOCK_POST' ? a.mediaId : this.find(a.parentId)!.mediaId;
        const c = this.add(mediaId, 'channel', a.text, this.clock(), { parentId: a.parentId ?? null, authorId: this.ownId }); c.own = true;
        return { successful: true, data: { id: c.id } };
      }
      case 'MOCK_MODERATE': {
        const c = this.find(a.id); if (!c) return fail('not found');
        if (a.status === 'hidden') c.hidden = true; else if (a.status === 'spam') { c.spam = true; c.hidden = true; } else { c.hidden = false; c.spam = false; }
        return { successful: true, data: { success: true } };
      }
      case 'MOCK_DELETE': {
        const c = this.find(a.id); if (!c) return fail('not found'); if (!c.own) return fail('can only delete own comments');
        c.deleted = true; return { successful: true, data: { success: true } };
      }
      default: return fail(`unknown mock tool ${tc.tool_slug}`);
    }
  }
}

export class MockAdapter implements CommentAdapter {
  readonly account: string;
  constructor(readonly store: MockPlatform) { this.account = `mock_${store.platform}`; }
  get platform() { return this.store.platform; }
  capabilities(): Capabilities {
    const yes = (note: string) => ({ available: true, via: 'tool' as const, note });
    return { list: yes('mock'), reply: yes('mock'), postTopLevel: yes('mock'), hide: yes('mock'), unhide: yes('mock'), markSpam: yes('mock'), deleteOwn: yes('mock'),
      pin: { available: false, via: 'manual', note: 'mock mirrors YouTube: manual pin task' } };
  }
  listNew(t: ListTarget, ref: string): ToolCall { return call(ref, 'mock', 'MOCK_LIST_COMMENTS', { mediaId: t.mediaId, page: t.pageToken ?? 0 }, this.account, `list ${t.mediaId}`); }
  parseList(response: unknown, t: ListTarget): ListResult {
    const { ok, data, error } = unwrap(response); if (!ok) throw new Error(`mock list failed: ${error}`);
    const out: Comment[] = []; const ownIds: string[] = [];
    for (const c of (data?.items ?? []) as MockComment[]) {
      if (c.authorId === this.store.ownId) { ownIds.push(c.id); continue; }
      if (!newerThan(c.ts, t.cursor)) continue;
      out.push(Comment.parse({ platform: this.platform, commentId: c.id, parentId: c.parentId, mediaId: c.mediaId, episodeId: t.episodeId, author: c.author, authorId: c.authorId, text: c.text, likes: c.likes, ts: c.ts, status: c.hidden ? 'hidden' : 'new' }));
    }
    const oldest = Math.min(...((data?.items ?? []) as MockComment[]).map(c => c.ts));
    return { comments: out, cursor: maxCursor(t.cursor, out), nextPage: data?.next && newerThan(oldest, t.cursor) ? data.next : null, ownIds };
  }
  reply(parentId: string, text: string, ref: string) { return call(ref, 'mock', 'MOCK_REPLY', { parentId, text }, this.account, `reply to ${parentId}`); }
  postTopLevel(mediaId: string, text: string, ref: string) { return call(ref, 'mock', 'MOCK_POST', { mediaId, text }, this.account, `post on ${mediaId}`); }
  hide(id: string, ref: string) { return call(ref, 'mock', 'MOCK_MODERATE', { id, status: 'hidden' }, this.account, `hide ${id}`); }
  unhide(id: string, ref: string) { return call(ref, 'mock', 'MOCK_MODERATE', { id, status: 'published' }, this.account, `unhide ${id}`); }
  markSpam(id: string, ref: string) { return call(ref, 'mock', 'MOCK_MODERATE', { id, status: 'spam' }, this.account, `spam ${id}`); }
  deleteOwn(id: string, ref: string) { return call(ref, 'mock', 'MOCK_DELETE', { id }, this.account, `delete ${id}`); }
  parseWrite(response: unknown, op: Operation): WriteResult {
    const { ok, data, error } = unwrap(response); if (!ok) return { ok: false, id: null, error };
    return { ok: true, id: op === 'reply' || op === 'postTopLevel' ? data?.id ?? null : null, error: null };
  }
}
