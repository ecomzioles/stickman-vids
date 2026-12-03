import Link from 'next/link';
import { GenerateForm, ActionButton } from '@/components/Client';
import { cancelRequest, generateVideo } from '@/app/actions';
import { loadAll } from '@/lib/db';
import { generateRequests, nextCheckAt, findVideo } from '@/lib/model';
import { relative, time } from '@/lib/time';

const STAGE: Record<string, string> = { queued: 'Waiting', starting: 'Starting the video maker', writing: 'Writing the story', voicing: 'Recording the narration', rendering: 'Voicing, animating and mixing Part 1 (about 30 min)', posting: 'Posting Part 1 to Instagram', part2: 'Part 1 posted · making Part 2', done: 'Posted', ready: 'Ready', failed: 'Failed' };

export default async function Generate() {
  const { data, fetchedAt: now } = await loadAll();
  const list = generateRequests(data);
  return (
    <div className="stack-lg">
      <div className="page-head">
        <h1>Generate a video</h1>
        <p className="muted">Write your own story. It is queued on the ledger. The box service writes it, voices it and renders it, then the site posts Part 1. Part 2 takes the next free slot. No assistant and no GitHub runner.</p>
      </div>
      <section className="card stack"><GenerateForm action={generateVideo} /></section>
      <section className="card">
        <div className="card-head"><h2>Your videos</h2><span className="muted">{list.length}</span></div>
        {list.length === 0 ? <p className="muted">Nothing generated yet.</p> : (
          <ul className="list">
            {list.map((g) => {
              const v = g.vaultId ? findVideo(data, g.vaultId) : null;
              const stage = g.status === 'done' ? (g.stage ?? 'done') : g.status === 'failed' ? 'failed' : g.stage ?? 'queued';
              return (
                <li key={g.id} className="list-row">
                  <div className="stack-sm">
                    <p>{g.idea}</p>
                    {g.characters ? <p className="muted small">Characters: {g.characters}</p> : null}
                    <p className="muted small">
                      <span className={`chip ${stage === 'ready' || stage === 'done' ? 'chip-scheduled' : stage === 'failed' ? 'chip-failed' : 'chip-posting'}`}>{STAGE[stage] ?? stage}</span>
                      {' '}asked {relative(g.createdAt, now)}{g.error ? ` · ${g.error}` : ''}
                    </p>
                  </div>
                  <div className="actions">
                    {v && <Link className="btn btn-primary" href={`/watch?v=${v.id}`}>Watch</Link>}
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
