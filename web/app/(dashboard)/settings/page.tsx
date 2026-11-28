import { ActionButton, SlotsForm } from '@/components/Client';
import { ConnectButton } from '@/components/Connections';
import { connectPlatform, saveSlots, setPaused, setPlatform } from '@/app/actions';
import { loadAll } from '@/lib/db';
import { PLATFORM_LABEL, settings } from '@/lib/model';

export default async function Settings() {
  const { data } = await loadAll();
  const s = settings(data);
  return (
    <div className="stack-lg">
      <div className="page-head"><h1>Settings</h1></div>
      <section className="card stack">
        <div className="card-head"><h2>Posting</h2><span className={`chip ${s.paused ? 'chip-held' : 'chip-scheduled'}`}>{s.paused ? 'Paused' : 'On'}</span></div>
        <p className="muted">{s.paused ? 'Nothing posts and no new stories are made until you resume.' : 'Videos post automatically at the times below.'}</p>
        <div>{s.paused ? <ActionButton action={setPaused} args={[false]} tone="primary">Resume posting</ActionButton> : <ActionButton action={setPaused} args={[true]} tone="danger" confirm="Pause all posting?">Pause posting</ActionButton>}</div>
      </section>
      <section className="card stack">
        <div className="card-head"><h2>Posting times (UK)</h2></div>
        <SlotsForm initial={s.slots} action={saveSlots} />
        <p className="hint">New times apply from the next check. Videos already in the queue keep their slots; use Move earlier or later on a video to reorder.</p>
      </section>
      <section className="card stack">
        <div className="card-head"><h2>Connections</h2><a className="btn btn-quiet" href="/connections">Website posting</a></div>
        <div className="setting-row"><div><div className="strong">Instagram</div><div className="muted small">Connected through Composio</div></div><span className="chip chip-scheduled">Connected</span></div>
        <div className="setting-row"><div><div className="strong">YouTube</div><div className="muted small">Connected through Composio · uploads each morning at 08:00</div></div><span className="chip chip-scheduled">Connected</span></div>
        <div className="setting-row">
          <div>
            <div className="strong">TikTok</div>
            <div className="muted small">{s.tiktok.status === 'connected' ? `Posting as ${s.tiktok.account ?? 'your account'} through Composio. The site uploads each video at its slot.` : 'Not connected. Until you connect, a box poster can use the TikTok API. Connect once and the ledger posts by itself.'}</div>
          </div>
          {s.tiktok.status === 'connected' ? <span className="chip chip-scheduled">Connected</span>
            : <ConnectButton platform="tiktok" action={connectPlatform}>Connect TikTok</ConnectButton>}
        </div>
      </section>
      <section className="card stack">
        <div className="card-head"><h2>Platforms</h2></div>
        {(['instagram', 'youtube', 'tiktok'] as const).map((p) => (
          <div key={p} className="setting-row">
            <div><div className="strong">{PLATFORM_LABEL[p]}</div><div className="muted small">{s.platforms[p] ? 'Posts every video' : 'Skipped'}</div></div>
            <ActionButton action={setPlatform} args={[p, !s.platforms[p]]} tone={s.platforms[p] ? 'default' : 'primary'}>{s.platforms[p] ? 'Turn off' : 'Turn on'}</ActionButton>
          </div>
        ))}
      </section>
    </div>
  );
}
