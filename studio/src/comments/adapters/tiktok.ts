// TikTok: the connected Composio toolkits only offer posting and third-party public scrapers; there is no first-party comment
// read/reply/moderate API for this account type. Everything reports "not available" (brief §10: treat as not available).
import type { ToolCall } from '../types.ts';
import { unavailable, type Capabilities, type CommentAdapter, type ListResult, type Operation, type WriteResult } from './contract.ts';

const NOTE = 'no first-party TikTok comment API via Composio for this account';
export class TikTokAdapter implements CommentAdapter {
  readonly platform = 'tiktok' as const;
  readonly account = 'tiktok';
  capabilities(): Capabilities {
    const no = { available: false, via: 'none' as const, note: NOTE };
    return { list: no, reply: no, postTopLevel: no, hide: no, unhide: no, markSpam: no, deleteOwn: no, pin: no };
  }
  private no(op: Operation): never { throw unavailable('tiktok', op, NOTE); }
  listNew(): ToolCall { return this.no('list'); }
  parseList(): ListResult { return this.no('list'); }
  reply(): ToolCall { return this.no('reply'); }
  postTopLevel(): ToolCall { return this.no('postTopLevel'); }
  hide(): ToolCall { return this.no('hide'); }
  unhide(): ToolCall { return this.no('unhide'); }
  markSpam(): ToolCall { return this.no('markSpam'); }
  deleteOwn(): ToolCall { return this.no('deleteOwn'); }
  parseWrite(): WriteResult { return this.no('reply'); }
}
