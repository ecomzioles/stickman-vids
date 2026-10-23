import { ActionButton } from '@/components/Client';
import { cancelRequest } from '@/app/actions';
import { loadAll } from '@/lib/db';
import { findVideo, logLines, nextCheckAt, requests } from '@/lib/model';
import { dateTime, relative, time } from '@/lib/time';

const LABEL: Record<string, string> = { post_now: 'Post now', sync_metrics: 'Refresh stats', reply: 'Reply to comment', update_slots: 'Change posting times', reschedule_youtube: 'Move YouTube schedule' };
const STATE: Record<string, string> = { pending: 'Waiting', running: 'Working on it', done: 'Done', failed: 'Failed' };

export default async function Activity() {
  const { data, fetchedAt: now } = await loadAll();
  const reqs = requests(data).slice(0, 30);
  return (
    <div className="stack-lg">
      <div className="page-head"><h1>Activity</h1><p className="muted">What you asked for, and everything the studio did. Next check: {time(nextCheckAt(now))}.</p></div>
      <section className="card">
        <div className="card-head"><h2>Your requests</h2></div>
        {reqs.length === 0 ? <p className="muted">None yet. Buttons like Post now and Refresh stats show up here.</p> : (
          <table className="table">
            <thead><tr><th>Request</th><th>When</th><th>Status</th><th /></tr></thead>
            <tbody>
              {reqs.map((r) => {
                const v = r.vaultId ? findVideo(data, r.vaultId) : null;
                return (
                  <tr key={r.id}>
                    <td>{LABEL[r.type] ?? r.type}{v ? `: ${v.title}` : ''}{r.text ? <div className="muted small">&ldquo;{r.text}&rdquo;</div> : null}{r.error ? <div className="bad-text small">{r.error}</div> : null}</td>
                    <td className="muted tabular">{relative(r.createdAt, now)}</td>
                    <td><span className={`chip chip-${r.status}`}>{STATE[r.status] ?? r.status}</span>{r.status === 'done' && r.doneAt ? <div className="muted small">{dateTime(r.doneAt)}</div> : null}</td>
                    <td>{r.status === 'pending' && <ActionButton action={cancelRequest} args={[r.id, r.vaultId ?? '']} tone="quiet">Cancel</ActionButton>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
      <section className="card">
        <div className="card-head"><h2>Studio log</h2></div>
        <ul className="log">{logLines(data, 80).map((l) => <li key={l.id} className={`log-${l.level}`}><span className="muted tabular">{dateTime(l.ts)}</span><span>{l.msg}</span></li>)}</ul>
      </section>
    </div>
  );
}
