import Link from 'next/link';
import { ActionButton, Countdown } from '@/components/Client';
import { postNow } from '@/app/actions';
import { loadAll } from '@/lib/db';
import { health, overdue, upcoming, nextCheckAt, requestFor } from '@/lib/model';
import { relative, when, time } from '@/lib/time';

export default async function Studio() {
  const { data, fetchedAt: now } = await loadAll();
  const h = health(data);
  const up = upcoming(data);
  const late = overdue(data, now);
  const count = (s: string) => up.filter((v) => v.status === s).length;
  const ready = count('scheduled'), rendering = count('rendering'), held = count('held');
  const pct = up.length ? Math.round((ready / up.length) * 100) : 100;
  const storage = h.storageMB ?? 0, limit = h.storageLimitMB ?? 1024;
  return (
    <div className="stack-lg">
      <div className="page-head">
        <h1>Studio status</h1>
        <p className="muted">What the studio machine is doing right now. Checked every hour; last check {h.checkedAt ? relative(h.checkedAt, now) : 'not yet'}, next at {time(nextCheckAt(now))} (<Countdown to={nextCheckAt(now)} now={now} />).</p>
      </div>

      {late.length > 0 && (
        <section className="card alert">
          <div className="card-head"><h2>Missed posts</h2><span className="chip chip-held">{late.length}</span></div>
          <p className="muted">These passed their slot without posting. The next check posts them automatically; you can also push them now.</p>
          <ul className="list">{late.map((v) => (
            <li key={v.id} className="list-row"><div><p>{v.title}</p><p className="muted small">was due {when(v.slotAt!, now)}</p></div>
              {requestFor(data, v.id) ? <span className="chip chip-posting">Queued</span> : <ActionButton action={postNow} args={[v.id]} tone="primary">Post now</ActionButton>}</li>))}
          </ul>
        </section>
      )}

      <div className="grid-3">
        <section className="card">
          <div className="card-head"><h2>Production</h2><span className="muted">{pct}% ready</span></div>
          <div className="meter"><span style={{ width: `${pct}%` }} /></div>
          <ul className="factlist"><li><b className="tabular">{ready}</b> ready and scheduled</li><li><b className="tabular">{rendering}</b> being voiced or rendered</li><li><b className="tabular">{held}</b> on hold</li></ul>
          {h.renderingNow && <p className="muted small">Rendering now: {h.renderingNow}</p>}
        </section>
        <section className="card">
          <div className="card-head"><h2>Video storage</h2><span className="muted">{storage} of {limit} MB</span></div>
          <div className="meter"><span className={storage / limit > 0.85 ? 'warn' : ''} style={{ width: `${Math.min(100, (storage / limit) * 100)}%` }} /></div>
          <p className="muted small">Full videos are uploaded 5 days before their slot and removed once they are live on both platforms, so storage stays free.</p>
        </section>
        <section className="card">
          <div className="card-head"><h2>YouTube uploads</h2><span className={`chip ${h.ytQuota === 'exhausted' ? 'chip-held' : 'chip-scheduled'}`}>{h.ytQuota === 'exhausted' ? 'Daily limit reached' : h.ytQuota === 'ok' ? 'Working' : 'Unknown'}</span></div>
          <p className="muted small">YouTube allows a limited number of uploads a day. The 8am run uploads and schedules as many as it can in advance, and every hourly check retries anything missing.{h.ytQuotaAt ? ` Last checked ${relative(h.ytQuotaAt, now)}.` : ''}</p>
        </section>
      </div>

      <section className="card">
        <div className="card-head"><h2>Pipeline</h2><Link href="/calendar" className="muted">Calendar</Link></div>
        <div className="pipeline">
          {up.slice(0, 40).map((v) => (
            <Link key={v.id} href={`/upcoming/${v.id}`} className={`pip pip-${v.status}`} title={`${v.title} · ${v.status}`}>{v.night ?? '·'}</Link>
          ))}
        </div>
        <div className="legend"><span><i className="sw pip-scheduled" />Ready</span><span><i className="sw pip-rendering" />In production</span><span><i className="sw pip-held" />On hold</span></div>
        {h.notes?.length ? <ul className="log">{h.notes.map((n, i) => <li key={i}><span>{n}</span></li>)}</ul> : null}
      </section>
    </div>
  );
}
