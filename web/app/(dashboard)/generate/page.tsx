import Link from 'next/link';
import { GenerateForm, ActionButton } from '@/components/Client';
import { cancelRequest, forgetGithubToken, generateVideo, saveGithubToken } from '@/app/actions';
import { KeyForm } from '@/components/Connections';
import { githubToken } from '@/lib/github';
import { loadAll } from '@/lib/db';
import { generateRequests, nextCheckAt, findVideo } from '@/lib/model';
import { relative, time } from '@/lib/time';

const STAGE: Record<string, string> = { queued: 'Waiting', starting: 'Starting the video maker', writing: 'Writing the story', voicing: 'Recording the narration', rendering: 'Voicing, animating and mixing Part 1 (about 30 min)', posting: 'Posting Part 1 to Instagram', part2: 'Part 1 posted · making Part 2', done: 'Posted', ready: 'Ready', failed: 'Failed' };

export default async function Generate() {
  const { data, fetchedAt: now } = await loadAll();
  const list = generateRequests(data);
  const token = !!(await githubToken());
  return (
    <div className="stack-lg">
      <div className="page-head">
        <h1>Generate a video</h1>
        <p className="muted">Write your own story and characters. The video maker starts straight away: Gemini writes it as a two-part story, Kokoro voices it, it is animated and checked, and <b>Part 1 posts itself to Instagram the moment it is ready</b> (about 35 minutes: 5 to write, 30 for the free GitHub server to voice and animate it). Part 2 follows in the next free slot.</p>
      </div>
      {!token && (
        <section className="card stack">
          <div className="card-head"><h2>One-time setup: GitHub key</h2><span className="chip chip-held">Needed</span></div>
          <p className="muted small">The website starts the video maker on GitHub, so it needs a key that can do only that. On GitHub: your photo → <b>Settings</b> → <b>Developer settings</b> → <b>Fine-grained tokens</b> → <b>Generate new token</b>. Name it HUSHFLOOR, set Expiration to <b>No expiration</b> (or a year), under Repository access choose <b>Only select repositories</b> → <b>stickman-vids</b>, then under Permissions → Repository permissions set <b>Actions</b> to <b>Read and write</b>. Generate it and paste it here.</p>
          <KeyForm action={saveGithubToken} placeholder="Paste your GitHub key (github_pat_…)" label="GitHub key" />
        </section>
      )}
      <section className="card stack"><GenerateForm action={generateVideo} />{token && <div className="row-between"><span className="hint">GitHub key saved</span><ActionButton action={forgetGithubToken} args={[]} tone="quiet" confirm="Remove the GitHub key? Generate stops working until you add a new one.">Remove key</ActionButton></div>}</section>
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
