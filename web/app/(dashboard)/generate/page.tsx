import Link from 'next/link';
import { GenerateForm, ActionButton } from '@/components/Client';
import { cancelRequest, generateVideo } from '@/app/actions';
import { loadAll } from '@/lib/db';
import { generateRequests, nextCheckAt, findVideo } from '@/lib/model';
import { relative, time } from '@/lib/time';

const STAGE: Record<string, string> = { queued: 'Waiting for the next check', writing: 'Writing the story', voicing: 'Recording the narration', rendering: 'Animating and mixing', ready: 'Ready to watch', failed: 'Failed' };

export default async function Generate() {
  const { data, fetchedAt: now } = await loadAll();
  const list = generateRequests(data);
  return (
    <div className="stack-lg">
      <div className="page-head">
        <h1>Generate a video</h1>
        <p className="muted">Type an idea and the studio writes, voices, animates and mixes a full episode from it. Writing starts at the next check ({time(nextCheckAt(now))}); the finished video appears here about 20 minutes after that.</p>
      </div>
      <section className="card stack"><GenerateForm action={generateVideo} /></section>
      <section className="card">
        <div className="card-head"><h2>Your videos</h2><span className="muted">{list.length}</span></div>
        {list.length === 0 ? <p className="muted">Nothing generated yet.</p> : (
          <ul className="list">
            {list.map((g) => {
              const v = g.vaultId ? findVideo(data, g.vaultId) : null;
              const stage = g.status === 'done' ? 'ready' : g.status === 'failed' ? 'failed' : g.stage ?? 'queued';
              return (
                <li key={g.id} className="list-row">
                  <div className="stack-sm">
                    <p>{g.idea}</p>
                    <p className="muted small">
                      <span className={`chip ${stage === 'ready' ? 'chip-scheduled' : stage === 'failed' ? 'chip-held' : 'chip-posting'}`}>{STAGE[stage] ?? stage}</span>
                      {' '}asked {relative(g.createdAt, now)}{g.error ? ` · ${g.error}` : ''}
                    </p>
                  </div>
                  <div className="actions">
                    {v && <Link className="btn btn-primary" href={`/upcoming/${v.id}`}>Watch</Link>}
                    {g.status === 'pending' && <ActionButton action={cancelRequest} args={[g.id]} tone="quiet" confirm="Cancel this video?">Cancel</ActionButton>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
