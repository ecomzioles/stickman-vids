import type { Metadata } from 'next';
import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { NumberSetting } from '@/components/SettingForms';
import { Badge, Card, Empty, Meter, Scores, StyleChip } from '@/components/ui';
import { loadAll } from '@/lib/db';
import { aheadDaysOf, vaultBuffer } from '@/lib/issues';
import { truncate } from '@/lib/format';
import { relative, when } from '@/lib/time';
import { VAULT_STATUS, criticIssues, isUpcoming, mmss, statusOf, vaultRows, type VaultRow } from '@/lib/vault';
import type { VaultStatus } from '@/lib/types';

export const metadata: Metadata = { title: 'Story Vault' };

const VIEWS = [
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'past', label: 'Published' },
  { id: 'reserve', label: 'Reserve & failed' },
  { id: 'all', label: 'All' },
] as const;

export default async function VaultPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view: raw } = await searchParams;
  const view = VIEWS.find((v) => v.id === raw)?.id ?? 'upcoming';
  const { data, fetchedAt: now } = await loadAll();
  const rows = vaultRows(data);
  const buf = vaultBuffer(data, now);
  const counts = new Map<VaultStatus, number>();
  for (const r of rows) counts.set((r.v.status ?? 'draft') as VaultStatus, (counts.get((r.v.status ?? 'draft') as VaultStatus) ?? 0) + 1);

  let list: VaultRow[];
  if (view === 'upcoming') list = rows.filter((r) => isUpcoming(r, now)).sort((a, b) => (a.at ?? Infinity) - (b.at ?? Infinity));
  else if (view === 'past') list = rows.filter((r) => r.v.status === 'published').sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  else if (view === 'reserve') list = rows.filter((r) => r.v.status === 'reserve' || r.v.status === 'failed');
  else list = [...rows].sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  const short = buf.target - buf.ready;

  return (
    <div className="stack">
      <section className="vault-summary" aria-label="Vault buffer">
        <div className="vs-main">
          <span className="kpi-label">Ready for the next {buf.days} days</span>
          <span className="row" style={{ gap: 12, alignItems: 'baseline' }}>
            <span className="kpi-value">
              {buf.ready}
              <span className="faint" style={{ fontSize: 'var(--fs-xl)' }}> / {buf.target}</span>
            </span>
            <span className="small" style={{ color: short > 0 ? 'var(--warn)' : 'var(--good)' }}>
              {buf.target === 0 ? 'No posting times set' : short > 0 ? `${short} slot${short === 1 ? '' : 's'} still to write` : 'Fully stocked'}
            </span>
          </span>
          <Meter value={buf.ready} max={Math.max(1, buf.target)} tone={short > 0 ? 'warn' : 'good'} label="Vault buffer" />
        </div>
        <div className="vs-side">
          <div className="row-wrap" style={{ gap: 6 }}>
            {(Object.keys(VAULT_STATUS) as VaultStatus[])
              .filter((s) => counts.get(s))
              .map((s) => (
                <span key={s} className={`badge ${VAULT_STATUS[s].tone}`}>
                  {VAULT_STATUS[s].label} <span className="mono">{counts.get(s)}</span>
                </span>
              ))}
          </div>
          <NumberSetting setting="aheadDays" label="Produce" initial={aheadDaysOf(data)} min={1} max={30} suffix="days ahead" />
        </div>
      </section>

      <Card
        title={
          <nav className="seg" aria-label="Vault view">
            {VIEWS.map((v) => (
              <Link key={v.id} href={v.id === 'upcoming' ? '/vault' : `/vault?view=${v.id}`} aria-current={view === v.id ? 'true' : undefined} scroll={false}>
                {v.label}
              </Link>
            ))}
          </nav>
        }
        meta={
          <Link href="/vault/digest" className="btn btn-sm">
            <Icon name="print" />
            Two-week arc map
          </Link>
        }
        bodyClass="flush"
      >
        {!rows.length ? (
          <Empty title="The vault is empty">
            The studio writes stories {buf.days} days ahead. The first ones appear here after the next run. <Link className="ext" href="/schedule">Check the schedule</Link>
          </Empty>
        ) : !list.length ? (
          <Empty title="Nothing in this view">
            <Link className="ext" href="/vault?view=all">Show every story</Link>
          </Empty>
        ) : (
          <ol className="vault-list">
            {list.map((r) => {
              const st = statusOf(r.v);
              const ci = criticIssues(r.v);
              return (
                <li key={r.id}>
                  <Link href={`/vault/${encodeURIComponent(r.id)}`} className="vault-row">
                    <span className="vr-when">
                      <span className="mono">{r.at ? when(r.at, now) : 'No slot'}</span>
                      <span className="faint small">{r.at ? relative(r.at, now) : r.v.status === 'reserve' ? 'Backup' : ' '}</span>
                    </span>
                    <span className="vr-main">
                      <span className="row-wrap" style={{ gap: 8 }}>
                        <span className="tag">
                          {r.v.arcTag ?? 'Untitled'}
                          {r.v.part ? ` · ${r.v.part}` : ''}
                        </span>
                        <span className={`badge ${st.tone}`}>{st.label}</span>
                        {r.v.style && <StyleChip style={r.v.style} />}
                      </span>
                      <span className="vr-title">{r.v.title ?? r.id}</span>
                      {r.v.hook && <span className="vr-hook">&ldquo;{r.v.hook}&rdquo;</span>}
                      {r.v.synopsis && <span className="faint small vr-syn">{truncate(r.v.synopsis, 160)}</span>}
                    </span>
                    <span className="vr-meta">
                      <Scores scores={r.v.scores} />
                      <span className="small faint">
                        <span className="mono">{mmss(r.v.runtimeSec)}</span>
                        {r.v.words ? <> &middot; {r.v.words} words</> : null}
                        {r.v.critic ? (ci ? <span style={{ color: 'var(--bad)' }}> &middot; {ci} critic issue{ci === 1 ? '' : 's'}</span> : <> &middot; critic clear</>) : null}
                      </span>
                    </span>
                    <Icon name="chevronRight" className="vr-go" />
                  </Link>
                </li>
              );
            })}
          </ol>
        )}
      </Card>
      <p className="hint">
        H hook &middot; C clarity &middot; P payoff &middot; T pacing. The critic gate is 7 on every score. Opening a story never changes the schedule.
      </p>
    </div>
  );
}
