import type { Metadata } from 'next';
import { Card, Empty, Badge, PLATFORM_NAME } from '@/components/ui';
import { Act, ReplyBox, LimitsForm } from '@/components/Act';
import { loadAll } from '@/lib/db';
import { settingsOf } from '@/lib/derive';
import { relative, countdown } from '@/lib/time';
import { truncate } from '@/lib/format';
import type { Platform } from '@/lib/types';

export const metadata: Metadata = { title: 'Comments' };
const LABELS = ['poll_vote', 'question', 'praise', 'theory', 'criticism', 'spam', 'abuse', 'self_promo', 'other'];

export default async function CommentsPage() {
  const { data, fetchedAt: now } = await loadAll();
  const s = settingsOf(data) as Record<string, any>;
  const comments = data.comments.map((d) => ({ id: d.id, ...d.data }));
  const needs = comments.filter((c) => c.status === 'needs_me').sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
  const queued = comments.filter((c) => c.status === 'queued').sort((a, b) => (a.scheduledAt ?? 0) - (b.scheduledAt ?? 0));
  const counts = Object.fromEntries(LABELS.map((l) => [l, comments.filter((c) => c.label === l).length]));
  const actions = data.actions.map((d) => ({ id: d.id, ...d.data })).sort((a, b) => (b.ts ?? 0) - (a.ts ?? 0)).slice(0, 40);
  const polls = data.polls.map((d) => ({ id: d.id, ...d.data }));
  const auto = (s.autoReplies ?? {}) as Record<string, { on?: boolean; labels?: Record<string, boolean> }>;
  const limits = (s.replyLimits ?? { perHour: 20, perDay: 120 }) as { perHour: number; perDay: number };
  return (
    <div className="stack">
      <div className="grid cols-main">
        <Card title="Needs me" meta={<span className="mono faint">{needs.length}</span>}>
          {!needs.length ? <Empty title="Inbox zero">Comments the studio will not answer on its own (safety topics, legal, anything unclear) land here with three suggested replies.</Empty> : (
            <ol className="stack">
              {needs.map((c) => (
                <li key={c.id} className="stack-sm" style={{ borderBottom: '1px solid var(--line)', paddingBottom: 12 }}>
                  <div className="row"><Badge tone="warn">{c.label ?? 'review'}</Badge><span className="faint">{c.platform ? PLATFORM_NAME[c.platform as Platform] : ''} · {c.author} · {relative(c.ts, now)}</span></div>
                  <p>{c.text}</p>
                  <ReplyBox commentId={c.id} platform={c.platform ?? 'youtube'} suggestions={c.suggestions ?? []} />
                </li>
              ))}
            </ol>
          )}
        </Card>
        <div className="stack">
          <Card title="Classifier">
            <dl className="kv">{LABELS.map((l) => (<div key={l}><dt>{l.replace('_', ' ')}</dt><dd className="mono">{counts[l]}</dd></div>))}</dl>
          </Card>
          <Card title="Poll tally">
            {!polls.length ? <Empty title="No votes yet">Votes are counted from comments on both platforms (one vote per person).</Empty> : polls.map((p) => {
              const a = p.votes?.a ?? 0, b = p.votes?.b ?? 0, t = Math.max(1, a + b);
              return (
                <div key={p.id} className="stack-sm" style={{ marginBottom: 12 }}>
                  <div className="row"><strong>{p.question ?? p.id}</strong><span className="spacer" /><span className="faint">{p.voters ?? a + b} voters</span></div>
                  <div className="row"><span style={{ width: 90 }}>{p.a}</span><div style={{ flex: 1, height: 8, background: 'var(--line)', borderRadius: 4 }}><div style={{ width: `${(a / t) * 100}%`, height: 8, background: 'var(--accent)', borderRadius: 4 }} /></div><span className="mono">{a}</span></div>
                  <div className="row"><span style={{ width: 90 }}>{p.b}</span><div style={{ flex: 1, height: 8, background: 'var(--line)', borderRadius: 4 }}><div style={{ width: `${(b / t) * 100}%`, height: 8, background: 'var(--text-2, #888)', borderRadius: 4 }} /></div><span className="mono">{b}</span></div>
                  <div className="row-wrap"><span className="faint">Winner: {p.override ?? p.winner ?? '—'}{p.override ? ' (override)' : ''}</span><span className="spacer" />
                    {p.a && <Act name="overridePoll" args={[p.id, p.a]} label={`Force ${p.a}`} />}{p.b && <Act name="overridePoll" args={[p.id, p.b]} label={`Force ${p.b}`} />}</div>
                </div>
              );
            })}
          </Card>
        </div>
      </div>
      <div className="grid cols-2">
        <Card title="Reply queue" meta={<span className="faint">replies wait 2 to 25 minutes, like a person would</span>}>
          {!queued.length ? <Empty title="Nothing queued">Auto-replies wait here until their send time.</Empty> : (
            <ul className="stack-sm">{queued.map((c) => (<li key={c.id} className="row"><span className="mono faint" style={{ width: 70 }}>{c.scheduledAt ? countdown(c.scheduledAt - now) : '—'}</span><span>{truncate(c.reply?.text ?? c.text, 90)}</span></li>))}</ul>
          )}
        </Card>
        <Card title="Auto-replies">
          <div className="stack-sm">
            {(['youtube', 'instagram'] as const).map((p) => (
              <div key={p} className="stack-sm">
                <div className="row"><strong>{PLATFORM_NAME[p]}</strong><span className="spacer" /><Act name="setAutoReply" args={[p, '*', !(auto[p]?.on ?? true)]} label={(auto[p]?.on ?? true) ? 'On — turn off' : 'Off — turn on'} /></div>
                <div className="row-wrap">{['poll_vote', 'question', 'praise', 'theory', 'criticism'].map((l) => { const on = auto[p]?.labels?.[l] ?? true; return <Act key={l} name="setAutoReply" args={[p, l, !on]} label={`${l.replace('_', ' ')}: ${on ? 'on' : 'off'}`} />; })}</div>
              </div>
            ))}
            <div className="row"><strong>TikTok</strong><span className="spacer" /><Badge tone="outline">Not available</Badge></div>
            <LimitsForm perHour={limits.perHour} perDay={limits.perDay} />
          </div>
        </Card>
      </div>
      <Card title="Audit log" bodyClass="flush">
        {!actions.length ? <Empty title="No automatic actions yet">Every seed comment, reply, hide and undo is listed here.</Empty> : (
          <div className="table-wrap"><table className="table"><thead><tr><th>When</th><th>Platform</th><th>Action</th><th>Text</th><th>Result</th><th /></tr></thead><tbody>
            {actions.map((a) => (<tr key={a.id}><td className="mono">{relative(a.ts, now)}</td><td>{a.platform ? PLATFORM_NAME[a.platform] : ''}</td><td>{a.kind}{a.label ? ` · ${a.label}` : ''}</td><td>{truncate(a.text, 80)}</td><td className="faint">{a.result}</td><td>{a.undoable ? <Act name="undoAction" args={[a.id]} label="Undo" /> : null}</td></tr>))}
          </tbody></table></div>
        )}
      </Card>
    </div>
  );
}
