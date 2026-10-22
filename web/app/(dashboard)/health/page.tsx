import type { Metadata } from 'next';
import { Card, Empty, Badge, StatusDot } from '@/components/ui';
import { Act } from '@/components/Act';
import { loadAll } from '@/lib/db';
import { healthDoc, issues } from '@/lib/issues';
import { relative, countdown, dateTime } from '@/lib/time';

export const metadata: Metadata = { title: 'Health' };

export default async function HealthPage() {
  const { data, fetchedAt: now } = await loadAll();
  const h = healthDoc(data);
  const list = issues(data, now);
  return (
    <div className="stack">
      <Card title="Alerts" meta={<span className="mono faint">{list.length ? `${list.length} open` : 'all systems normal'}</span>}>
        {!list.length ? <Empty title="All systems normal">Failed jobs, stuck renders, an empty vault, unverified accounts and expiring tokens show up here.</Empty> : (
          <ul className="stack-sm">{list.map((i, k) => <li key={i.id ?? k} className="row"><StatusDot tone={i.severity === 'error' ? 'bad' : 'warn'} /><a href={i.href}>{i.title}</a><span className="faint">{i.detail}</span></li>)}</ul>
        )}
      </Card>
      <div className="grid cols-2">
        <Card title="Checks">
          {!h.checks?.length ? <p className="faint">The run writes its checks (disk, renderer, voice, platforms) here after each production.</p> : (
            <ul className="stack-sm">{h.checks.map((c, i) => <li key={i} className="row"><StatusDot tone={c.ok ? 'good' : 'bad'} /><span>{c.name}</span><span className="spacer" /><span className="faint">{c.detail} · {relative(c.at, now)}</span></li>)}</ul>
          )}
        </Card>
        <Card title="Access tokens">
          {!h.tokens?.length ? <p className="faint">Composio holds the platform tokens and refreshes them; expiry dates appear here when the run can read them.</p> : (
            <ul className="stack-sm">{h.tokens.map((t, i) => <li key={i} className="row"><span>{t.platform}</span><span className="spacer" />{t.expiresAt ? <Badge tone={t.expiresAt - now < 3 * 86400000 ? 'warn' : 'outline'}>expires in {countdown(t.expiresAt - now)}</Badge> : <span className="faint">no expiry reported</span>}</li>)}</ul>
          )}
        </Card>
      </div>
      <Card title="Failed jobs" bodyClass="flush">
        {!h.failed?.length ? <Empty title="No failures">A failed stage can be re-run from here.</Empty> : (
          <div className="table-wrap"><table className="table"><thead><tr><th>Story</th><th>Stage</th><th>Error</th><th>When</th><th /></tr></thead><tbody>
            {h.failed.map((f, i) => <tr key={i}><td className="mono">{f.storyId}</td><td>{f.stage}</td><td>{f.error}</td><td className="faint">{dateTime(f.at)}</td><td><Act name="rerunStage" args={[f.storyId, f.stage]} label="Re-run" /></td></tr>)}
          </tbody></table></div>
        )}
      </Card>
    </div>
  );
}
