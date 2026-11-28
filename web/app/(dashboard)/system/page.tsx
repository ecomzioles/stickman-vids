import { callRpc, loadAll } from '@/lib/db';
import { time } from '@/lib/time';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'System' };

const MIN = 60_000;
function ago(t: number | undefined, now: number) {
  if (!t) return 'never';
  const m = Math.round((now - t) / MIN);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
}

export default async function SystemPage() {
  const { data, fetchedAt: now } = await loadAll();
  const h = (id: string) => (data.health.find((d) => d.id === id)?.data ?? {}) as any;
  const web = h('website'), eng = h('engage'), fac = h('factory'), al = h('alerts');
  let store: { bytes: number; files: number } | null = null;
  try { store = await callRpc('night_storage_usage', {}); } catch { /* demo */ }
  const LIMIT = 1024 ** 3;
  const pct = store ? Math.min(100, (store.bytes / LIMIT) * 100) : 0;
  const vault = data.vault.map((d) => d.data as any);
  const queued = vault.filter((v) => v.status === 'scheduled' && v.slotAt > now).length;
  const engines = [
    { name: 'Posting', note: 'every 5 min', last: web.lastRun, okWithin: 20 * MIN, detail: web.did?.length ? web.did.join(' · ') : 'nothing was due', errors: web.errors ?? [] },
    { name: 'Replies & stats', note: 'every 10 min', last: eng.lastRun, okWithin: 30 * MIN, detail: eng.did?.length ? eng.did.join(' · ') : 'no new comments', errors: eng.errors ?? [] },
    { name: 'Video maker', note: 'box service, continuous', last: fac.continuous?.heartbeat ?? fac.lastRun, okWithin: 10 * MIN, detail: fac.continuous?.status ? `${fac.continuous.status} · buffer ${fac.continuous.buffer ?? '—'}` : (fac.made?.length ? `made ${fac.made.length}` : 'idle until continuous production is on'), errors: fac.ok === false ? fac.errors ?? [] : (fac.continuous?.lastError ? [fac.continuous.lastError] : []) },
    { name: 'Self-check', note: 'hourly, free', last: al.ts, okWithin: 2 * 60 * MIN, detail: al.alerts?.length ? `${al.alerts.length} alert(s)` : 'all clear', errors: al.alerts ?? [] },
  ];
  return (
    <div className="stack-lg">
      <div className="page-head"><h1>System</h1><p className="muted">The four engines that run the channel without Claude, and how full storage is. Green means it ran recently with no problems.</p></div>
      <section className="engines">
        {engines.map((e) => {
          const stale = !e.last || now - e.last > e.okWithin;
          const cls = e.errors.length ? 'bad' : stale ? 'idle' : '';
          return (
            <div key={e.name} className={`engine ${cls}`}>
              <div className="state"><i />{e.errors.length ? 'Problem' : stale ? 'Waiting' : 'Running'}</div>
              <div className="big">{e.name}</div>
              <div className="muted small">{e.note} · last {ago(e.last, now)}</div>
              <div className="faint small">{e.detail}</div>
              {e.errors.slice(0, 2).map((x: string) => <div key={x} className="small bad-text">{x}</div>)}
            </div>
          );
        })}
      </section>
      <div className="grid-2">
        <section className="card">
          <div className="card-head"><h2>Video storage</h2><span className="chip">{store ? `${store.files} files` : '—'}</span></div>
          <div className="kpi-value">{store ? `${(store.bytes / 1024 ** 2).toFixed(0)} MB` : '—'}<span className="muted small"> of 1,024 MB</span></div>
          <div className="meter"><span className={pct > 85 ? 'warn' : ''} style={{ width: `${pct}%` }} /></div>
          <p className="muted small">{store && store.files ? `Videos average about ${(store.bytes / 1024 ** 2 / Math.max(1, store.files / 2)).toFixed(1)} MB each.` : ''} Files are deleted automatically once a video is live on every platform.{pct > 85 ? ' Storage is nearly full, so the video maker pauses until the queue drains.' : ''}</p>
        </section>
        <section className="card">
          <div className="card-head"><h2>Queue</h2><span className={`chip ${queued >= 6 ? 'chip-scheduled' : 'chip-held'}`}>{queued} waiting</span></div>
          <div className="kpi-value">{queued}<span className="muted small"> videos scheduled</span></div>
          <p className="muted small">The video maker tops this up nightly, looking at most 14 days ahead. It pauses at 60 scheduled videos so storage can never overflow{queued >= 60 ? ' (paused now, it resumes as the queue drains)' : ''}. Fewer than 3 waiting raises an alert.</p>
          <p className="hint">Checked {time(now)}</p>
        </section>
      </div>
    </div>
  );
}
