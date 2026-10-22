import Link from 'next/link';
import { Countdown } from '@/components/Clock';
import { Icon } from '@/components/Icon';
import { Thumb } from '@/components/Thumb';
import { Badge, Card, Delta, Empty, PLATFORM_NAME, StyleChip } from '@/components/ui';
import { ViewsChart } from '@/components/ViewsChart';
import { loadAll } from '@/lib/db';
import {
  dailyGains,
  health,
  kpis,
  latestSnapshot,
  metricSeries,
  nextUp,
  platformEnabled,
  postRows,
  settingsOf,
  studioState,
} from '@/lib/derive';
import { compact, full, isNum, plural, truncate } from '@/lib/format';
import { dayLabel, relative, time, tzAbbr, when } from '@/lib/time';
import { PLATFORMS } from '@/lib/types';

export default async function OverviewPage() {
  const { data, fetchedAt: now } = await loadAll();
  const settings = settingsOf(data);
  const rows = postRows(data);
  const k = kpis(data, rows, now);
  const points = metricSeries(data);
  const days = dailyGains(points).slice(-14);
  const next = nextUp(data, now);
  const state = studioState(data, now);
  const h = health(data, rows, now);

  const activePlatforms = PLATFORMS.filter((p) => platformEnabled(settings, p) || points.some((pt) => isNum(pt.by[p]) && pt.by[p]! > 0));
  const top = rows.filter((r) => r.total !== null).sort((a, b) => (b.total ?? 0) - (a.total ?? 0)).slice(0, 5);
  const topMax = top[0]?.total ?? 0;

  const latest = points.at(-1);
  const snap = latestSnapshot(data);
  const split = PLATFORMS.map((p) => {
    const views = latest?.by[p] ?? rows.reduce<number | null>((s, r) => (isNum(r.views[p]) ? (s ?? 0) + r.views[p]! : s), null);
    return { p, views, enabled: platformEnabled(settings, p), followers: k.followersBy[p] };
  });
  const splitTotal = split.reduce((s, x) => s + (x.views ?? 0), 0);

  return (
    <>
      <section className="kpis" aria-label="Key numbers">
        <div className="kpi">
          <span className="kpi-label">Total views</span>
          <span className={`kpi-value${k.totalViews === null ? ' na' : ''}`} title={full(k.totalViews)}>
            {compact(k.totalViews)}
          </span>
          <span className="kpi-sub">{k.lastSyncAt ? `Synced ${relative(k.lastSyncAt, now)}` : 'Waiting for the first sync'}</span>
        </div>
        <div className="kpi">
          <span className="kpi-label">Last 24 hours</span>
          <span className={`kpi-value${k.last24 === null ? ' na' : ''}`} title={full(k.last24)}>
            {k.last24 === null ? '—' : `+${compact(k.last24)}`}
          </span>
          <span className="kpi-sub">
            {k.delta24 !== null ? (
              <>
                <Delta value={k.delta24} /> vs previous 24 h
              </>
            ) : k.last24 !== null ? (
              'Needs two days of syncs to compare'
            ) : (
              'Needs a day of syncs'
            )}
          </span>
        </div>
        <div className="kpi">
          <span className="kpi-label">Average per post</span>
          <span className={`kpi-value${k.avgPerPost === null ? ' na' : ''}`}>{compact(k.avgPerPost)}</span>
          <span className="kpi-sub">{k.likes !== null ? `${compact(k.likes)} likes · ${compact(k.comments)} comments` : 'Across published posts'}</span>
        </div>
        <div className="kpi">
          <span className="kpi-label">Posts published</span>
          <span className="kpi-value">{k.published}</span>
          <span className="kpi-sub">{k.publishedThisWeek} in the last 7 days</span>
        </div>
        <div className="kpi">
          <span className="kpi-label">Followers</span>
          <span className={`kpi-value${k.followers === null ? ' na' : ''}`} title={full(k.followers)}>
            {compact(k.followers)}
          </span>
          <span className="kpi-sub">
            {k.followers === null ? (
              'Shown after a sync reports them'
            ) : (
              <>
                {k.followersGain24 !== null && k.followersGain24 !== 0 && <span className="delta up">+{compact(k.followersGain24)}</span>}
                {PLATFORMS.filter((p) => k.followersBy[p] !== null).map((p) => (
                  <span key={p} className="row" style={{ gap: 4 }}>
                    <span className={`dot ${p}`} aria-hidden="true" />
                    <span className="mono">{compact(k.followersBy[p])}</span>
                    <span className="sr-only">{PLATFORM_NAME[p]}</span>
                  </span>
                ))}
              </>
            )}
          </span>
        </div>
      </section>

      <div className="grid cols-main">
        <Card title="Views" meta={latest ? <>Last sync {when(latest.ts, now)}</> : undefined}>
          <ViewsChart points={points} days={days} platforms={activePlatforms} />
        </Card>

        <Card
          title="Next on air"
          className="onair"
          meta={
            state.kind === 'running' ? (
              <Badge tone="accent" live>
                Running now
              </Badge>
            ) : state.kind === 'paused' ? (
              <Badge tone="warn" icon="pause">
                Paused
              </Badge>
            ) : state.kind === 'requested' ? (
              <Badge tone="accent">Video requested</Badge>
            ) : next.at ? (
              <Badge tone="good">Scheduled</Badge>
            ) : (
              <Badge>No posting times</Badge>
            )
          }
          footer={
            <>
              <Link className="btn btn-sm" href="/stories#direction">
                Direction
              </Link>
              <Link className="btn btn-sm btn-ghost" href="/schedule">
                Schedule
                <Icon name="chevronRight" />
              </Link>
            </>
          }
        >
          <div className="stack" style={{ gap: 16 }}>
            {state.kind === 'running' && state.runningSince ? (
              <div className="stack-sm" style={{ gap: 2 }}>
                <div className="onair-time">
                  <span className="big">{time(state.runningSince)}</span>
                  <span className="tz">started {relative(state.runningSince, now)}</span>
                </div>
                <span className="muted small">Writing, voicing and rendering. Posts in about {Math.max(1, 20 - Math.round((now - state.runningSince) / 60000))} min.</span>
              </div>
            ) : next.at ? (
              <div className="stack-sm" style={{ gap: 2 }}>
                <div className="onair-time">
                  <span className="big" style={state.kind === 'paused' ? { color: 'var(--text-3)' } : undefined}>
                    {time(next.at)}
                  </span>
                  <span className="tz">
                    {dayLabel(next.at, now)} &middot; {tzAbbr(next.at)}
                  </span>
                </div>
                {state.kind === 'paused' ? (
                  <span className="muted small">Skipped while paused. Resume to post at this time.</span>
                ) : (
                  <Countdown to={next.at} />
                )}
              </div>
            ) : (
              <Empty title="No posting times">Add a time in Schedule, or use Post now.</Empty>
            )}

            {state.pendingRequest && (
              <div className="banner accent">
                <Icon name="clock" />
                <div className="body small">
                  Post now requested {relative(state.pendingRequest.data.createdAt, now)}
                  {state.pendingRequest.data.note ? <> &middot; &ldquo;{truncate(state.pendingRequest.data.note, 80)}&rdquo;</> : null}. Starts within the hour.
                </div>
              </div>
            )}

            <dl className="kv">
              <dt>Episode</dt>
              <dd>
                <span className="tag" style={{ color: 'var(--text)' }}>
                  {next.title}
                </span>
                {next.night && <span className="faint small"> &middot; Night {next.night}</span>}
              </dd>
              <dt>Story</dt>
              <dd className="muted">{truncate(next.detail, 120)}</dd>
              <dt>Style</dt>
              <dd className="row-wrap">
                {next.style ? <StyleChip style={next.style} /> : <span className="style-chip" style={{ paddingLeft: 8 }}>Auto</span>}
                <span className="faint small">{next.styleNote}</span>
              </dd>
              {settings.direction && (
                <>
                  <dt>Your note</dt>
                  <dd className="muted">{truncate(settings.direction, 140)}</dd>
                </>
              )}
            </dl>
          </div>
        </Card>
      </div>

      <section className="health" aria-label="Health">
        <Link href="/activity">
          <span className="h-label">
            <span className={`dot ${h.lastLog?.level === 'error' ? 'bad' : h.lastLog?.level === 'warn' ? 'warn' : h.lastLog ? 'good' : 'off'}`} aria-hidden="true" />
            Last activity {h.lastLog?.ts ? relative(h.lastLog.ts, now) : ''}
          </span>
          <span className="h-value ellipsis" title={h.lastLog?.msg}>
            {h.lastLog?.msg ?? 'Nothing logged yet'}
          </span>
        </Link>
        <Link href="/schedule#youtube-queue">
          <span className="h-label">
            <span className={`dot ${h.ytQueue ? 'warn' : 'good'}`} aria-hidden="true" />
            YouTube queue
          </span>
          <span className="h-value">{h.ytQueue ? `${plural(h.ytQueue, 'video')} waiting for quota` : 'Empty'}</span>
        </Link>
        <Link href="/schedule#requests">
          <span className="h-label">
            <span className={`dot ${h.pending ? 'warn' : 'good'}`} aria-hidden="true" />
            Requests
          </span>
          <span className="h-value">{h.pending ? `${h.pending} pending` : 'None pending'}</span>
        </Link>
        <Link href="/posts?status=failed">
          <span className="h-label">
            <span className={`dot ${h.failures7d || h.errors24h ? 'bad' : 'good'}`} aria-hidden="true" />
            Failures
          </span>
          <span className="h-value">
            {h.failures7d || h.errors24h
              ? [h.failures7d ? `${plural(h.failures7d, 'post')} in 7 days` : null, h.errors24h ? `${plural(h.errors24h, 'error')} today` : null].filter(Boolean).join(' · ')
              : 'None in the last 7 days'}
          </span>
        </Link>
      </section>

      <div className="grid cols-main">
        <Card title="Top posts" meta={<Link href="/posts?sort=views">All posts</Link>} bodyClass="flush">
          {top.length ? (
            <ol className="list">
              {top.map((r, i) => (
                <li key={r.id}>
                  <span className="rank">{i + 1}</span>
                  <Link href={`/posts?open=${encodeURIComponent(r.id)}`} className="post-cell" style={{ flex: 1 }}>
                    <Thumb src={r.post.thumb} style={r.post.style} tag={r.post.seriesTag} />
                    <span className="txt">
                      <span className="title">{r.post.title ?? r.id}</span>
                      <span className="sub">
                        <span className="tag">
                          {r.post.seriesTag ?? 'Untitled'}
                          {r.post.part ? ` · ${r.post.part}` : ''}
                        </span>
                        <span>{r.at ? when(r.at, now) : ''}</span>
                      </span>
                    </span>
                  </Link>
                  <div className="stack-sm hide-sm" style={{ width: 120, gap: 6 }}>
                    <div className="bar" aria-hidden="true">
                      {PLATFORMS.map((p) =>
                        r.views[p] ? <span key={p} className={p} style={{ width: `${((r.views[p] ?? 0) / Math.max(1, topMax)) * 100}%` }} /> : null,
                      )}
                    </div>
                  </div>
                  <span className="num" style={{ width: 56, textAlign: 'right', fontWeight: 500 }} title={full(r.total)}>
                    {compact(r.total)}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <Empty title="No views yet">Posts appear here once a metrics sync has read their view counts.</Empty>
          )}
        </Card>

        <Card title="Platform split" meta={splitTotal ? `${full(splitTotal)} views` : undefined} bodyClass="flush">
          <ul className="list">
            {split.map(({ p, views, enabled, followers }) => (
              <li key={p} style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
                <div className="row">
                  <span className={`dot ${p}`} aria-hidden="true" />
                  <span style={{ fontWeight: 500 }}>{PLATFORM_NAME[p]}</span>
                  {!enabled && <span className="faint small">{p === 'tiktok' ? 'Not connected' : 'Off'}</span>}
                  <span className="spacer" />
                  <span className="num">{compact(views)}</span>
                  <span className="num faint" style={{ width: 40, textAlign: 'right' }}>
                    {splitTotal && isNum(views) ? `${Math.round((views / splitTotal) * 100)}%` : '—'}
                  </span>
                </div>
                <div className="bar" aria-hidden="true">
                  <span className={p} style={{ width: `${splitTotal && views ? (views / splitTotal) * 100 : 0}%` }} />
                </div>
                {(followers !== null || (latest && isNum(views))) && (
                  <div className="row faint small" style={{ gap: 12 }}>
                    {followers !== null && <span>{full(followers)} {p === 'youtube' ? 'subscribers' : 'followers'}</span>}
                    <PlatformEngagement data={snap?.perPlatform?.[p]} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}

function PlatformEngagement({ data }: { data?: { likes?: number | null; comments?: number | null } }) {
  if (!data || (!isNum(data.likes) && !isNum(data.comments))) return null;
  return (
    <span>
      {compact(data.likes)} likes &middot; {compact(data.comments)} comments
    </span>
  );
}
