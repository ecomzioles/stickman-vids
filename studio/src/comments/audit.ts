// Audit trail (§10.8): every action is recorded; undo is planned only when the platform allows it.
import type { Action, ActionKind, Comment, Platform, ToolCall } from './types.ts';
import type { CommentAdapter } from './adapters/contract.ts';
import { hash32 } from './text.ts';

export const actionId = (kind: ActionKind, platform: Platform, key: string, ts: number) => `${ts.toString(36)}-${kind}-${platform}-${hash32(key).toString(36)}`;

export function makeAction(p: { ts: number; platform: Platform; kind: ActionKind; comment?: Comment | null; commentId?: string | null; mediaId?: string | null; episodeId?: string | null;
  decision: string; text?: string | null; undoable: boolean; undoOf?: string | null; label?: Action['label'] }): Action {
  const commentId = p.comment?.commentId ?? p.commentId ?? null;
  return {
    id: actionId(p.kind, p.platform, `${commentId}|${p.undoOf ?? ''}|${p.text ?? ''}`, p.ts), ts: p.ts, platform: p.platform, kind: p.kind, commentId,
    targetId: null, mediaId: p.comment?.mediaId ?? p.mediaId ?? null, episodeId: p.comment?.episodeId ?? p.episodeId ?? null, authorId: p.comment?.authorId ?? null,
    label: p.comment?.label ?? p.label ?? null, decision: p.decision, text: p.text ?? null, result: 'planned', error: null, undoable: p.undoable, undoOf: p.undoOf ?? null,
  };
}

export type UndoPlan = { ok: true; call: ToolCall; restores: Comment['status'] | null } | { ok: false; reason: string };
/** seed/reply → delete our comment; hide/spam → unhide (publish). */
export function undoPlan(a: Action, adapter: CommentAdapter, ref: string): UndoPlan {
  if (a.result === 'undone') return { ok: false, reason: 'already undone' };
  if (a.result !== 'ok') return { ok: false, reason: `action result is ${a.result}: nothing to undo` };
  if (!a.undoable) return { ok: false, reason: 'action is not undoable' };
  const caps = adapter.capabilities();
  if (a.kind === 'seed' || a.kind === 'reply') {
    if (!a.targetId) return { ok: false, reason: 'no id of our comment recorded' };
    if (!caps.deleteOwn.available) return { ok: false, reason: caps.deleteOwn.note };
    return { ok: true, call: adapter.deleteOwn(a.targetId, ref), restores: a.kind === 'reply' ? 'new' : null };
  }
  if (a.kind === 'hide' || a.kind === 'spam') {
    if (!a.commentId) return { ok: false, reason: 'no comment id' };
    if (!caps.unhide.available) return { ok: false, reason: caps.unhide.note };
    return { ok: true, call: adapter.unhide(a.commentId, ref), restores: 'new' };
  }
  return { ok: false, reason: `${a.kind} cannot be undone` };
}
