import type { Metadata } from 'next';
import Link from 'next/link';
import { logout } from '@/app/actions';
import { Icon, type IconName } from '@/components/Icon';
import { AccountForm } from '@/components/AccountForm';
import { Badge, Card, ExtLink, PLATFORM_NAME } from '@/components/ui';
import { UNVERIFIED_FALLBACK } from '@/lib/issues';
import { isDemo } from '@/lib/config';
import { loadAll } from '@/lib/db';
import { kpis, lastPublished, platformEnabled, postRows, settingsOf } from '@/lib/derive';
import { compact, full } from '@/lib/format';
import { relative, toMs, when } from '@/lib/time';
import { PLATFORMS, type Platform } from '@/lib/types';

export const metadata: Metadata = { title: 'Platforms' };

const ICON: Record<Platform, IconName> = { instagram: 'camera', youtube: 'video', tiktok: 'music' };

function profileUrl(p: Platform, handle?: string, channelId?: string): string | null {
  const h = handle?.replace(/^@/, '').trim();
  if (p === 'instagram' && h) return `https://www.instagram.com/${encodeURIComponent(h)}/`;
  if (p === 'youtube') {
    if (h) return `https://www.youtube.com/@${encodeURIComponent(h)}`;
    if (channelId) return `https://www.youtube.com/channel/${encodeURIComponent(channelId)}`;
  }
  if (p === 'tiktok' && h) return `https://www.tiktok.com/@${encodeURIComponent(h)}`;
  return null;
}

export default async function PlatformsPage() {
  const { data, fetchedAt: now } = await loadAll();
  const settings = settingsOf(data);
  const rows = postRows(data);
  const k = kpis(data, rows, now);
  const demo = isDemo();

  const unverified = PLATFORMS.filter((p) => platformEnabled(settings, p) && settings.accounts?.[p]?.verified !== true);
  return (
    <div className="stack">
      {unverified.length > 0 && (
        <div className="banner warn" role="status">
          <Icon name="alert" />
          <div className="body">
            <strong>The connected accounts are not HUSHFLOOR accounts.</strong>{' '}
            {unverified
              .map((p) => `${PLATFORM_NAME[p]} is connected to \u201c${settings.accounts?.[p]?.connectedAs ?? UNVERIFIED_FALLBACK[p] ?? 'an unconfirmed account'}\u201d`)
              .join(' and ')}
            . Every post goes to {unverified.length === 1 ? 'that account' : 'those accounts'} until you reconnect HUSHFLOOR in Composio and tick the check below.
          </div>
        </div>
      )}
    <div className="grid cols-side">
      <div className="stack">
        <Card title="Accounts" bodyClass="flush">
          {PLATFORMS.map((p) => {
            const enabled = platformEnabled(settings, p);
            const acct = settings.accounts?.[p];
            const last = lastPublished(rows, p);
            const attempts = rows.filter((r) => r.post.platforms?.[p] && r.post.platforms[p]!.status !== 'skipped');
            const published = rows.filter((r) => r.post.platforms?.[p]?.status === 'published');
            const lastAttempt = attempts[0]?.post.platforms?.[p];
            const lastFail = rows.find((r) => r.post.platforms?.[p]?.status === 'failed');
            const views = rows.reduce((s, r) => s + (r.views[p] ?? 0), 0);
            const connected = published.length > 0 || !!acct?.handle;
            const url = profileUrl(p, acct?.handle, acct?.channelId);
            const badge = enabled && !acct?.verified ? (
              <Badge tone="warn">Verify manually</Badge>
            ) : !enabled ? (
              connected ? <Badge>Off</Badge> : <Badge>Not connected</Badge>
            ) : lastAttempt?.status === 'failed' ? (
              <Badge tone="bad">Last post failed</Badge>
            ) : lastAttempt?.status === 'queued' ? (
              <Badge tone="warn">Waiting for quota</Badge>
            ) : published.length ? (
              <Badge tone="good">Posting</Badge>
            ) : (
              <Badge tone="warn">On, no posts yet</Badge>
            );
            return (
              <div key={p} className="conn">
                <span className="conn-icon" style={{ color: `var(--${p === 'instagram' ? 'ig' : p === 'youtube' ? 'yt' : 'tt'})` }}>
                  <Icon name={ICON[p]} />
                </span>
                <div className="stack-sm" style={{ gap: 6 }}>
                  <div className="row-wrap" style={{ gap: 8 }}>
                    <h3>{PLATFORM_NAME[p]}</h3>
                    {acct?.handle && (url ? <ExtLink href={url}>{acct.handle}</ExtLink> : <span className="mono small muted">{acct.handle}</span>)}
                  </div>
                  <dl className="kv small">
                    <dt>Last post</dt>
                    <dd>
                      {last ? (
                        <>
                          <Link href={`/posts?open=${encodeURIComponent(last.id)}`} style={{ color: 'var(--text)' }}>
                            {when(last.at, now)}
                          </Link>{' '}
                          <span className="faint">{relative(last.at, now)}</span>
                        </>
                      ) : (
                        <span className="faint">None yet</span>
                      )}
                    </dd>
                    <dt>Published</dt>
                    <dd>
                      <span className="mono">{published.length}</span> <span className="faint">posts &middot;</span> <span className="mono">{compact(views || null)}</span> <span className="faint">views</span>
                      {k.followersBy[p] !== null && (
                        <>
                          {' '}
                          <span className="faint">&middot;</span> <span className="mono">{full(k.followersBy[p])}</span> <span className="faint">{p === 'youtube' ? 'subscribers' : 'followers'}</span>
                        </>
                      )}
                    </dd>
                    {lastFail && lastFail.post.platforms?.[p]?.error && (
                      <>
                        <dt>Last error</dt>
                        <dd style={{ color: 'var(--bad)' }}>
                          {lastFail.post.platforms[p]!.error}{' '}
                          <span className="faint">({relative(toMs(lastFail.post.platforms[p]!.updatedAt) ?? lastFail.at, now)})</span>
                        </dd>
                      </>
                    )}
                    <dt>Connected as</dt>
                    <dd>
                      {acct?.verified ? (
                        <span>{acct.handle ?? 'Confirmed'} <span className="faint">(checked by you)</span></span>
                      ) : (
                        <span style={{ color: 'var(--warn)' }}>
                          {acct?.connectedAs ?? UNVERIFIED_FALLBACK[p] ?? 'Unknown'} <span className="faint">(not verified as HUSHFLOOR)</span>
                        </span>
                      )}
                    </dd>
                    {p === 'youtube' && acct?.channelId && (
                      <>
                        <dt>Channel ID</dt>
                        <dd className="mono">{acct.channelId}</dd>
                      </>
                    )}
                  </dl>
                  <div style={{ marginTop: 8 }}>
                    <AccountForm platform={p} handle={acct?.handle ?? ''} verified={!!acct?.verified} />
                  </div>
                </div>
                <div className="row" style={{ gap: 8 }}>
                  {badge}
                </div>
              </div>
            );
          })}
          <div className="card-f">
            <span className="hint">Turn platforms on or off in</span>
            <Link href="/schedule" className="btn btn-sm">
              Schedule
              <Icon name="chevronRight" />
            </Link>
          </div>
        </Card>

        <Card title="Connect TikTok" meta={platformEnabled(settings, 'tiktok') ? <Badge tone="good">On</Badge> : <Badge>About 3 minutes</Badge>}>
          <ol className="steps">
            <li>
              <div>
                Open <ExtLink href="https://platform.composio.dev">platform.composio.dev</ExtLink> and sign in with the account the studio uses.
              </div>
            </li>
            <li>
              <div>
                Go to <b>Connected accounts</b> (or <b>Auth configs</b>) and choose <b>Add</b>. Search for <b>TikTok</b>.
              </div>
            </li>
            <li>
              <div>Sign in with the TikTok account you want to post to, and approve the permissions (video upload and publish).</div>
            </li>
            <li>
              <div>
                Back in Composio the TikTok connection shows as <code>ACTIVE</code>. The next run sees it and starts posting there.
              </div>
            </li>
            <li>
              <div>
                Turn <b>TikTok</b> on in{' '}
                <Link href="/schedule" className="ext">
                  Schedule &rarr; Platforms
                </Link>
                .
              </div>
            </li>
          </ol>
          <p className="hint" style={{ marginTop: 4 }}>
            Until TikTok reviews the posting app, it may only allow &ldquo;Only me&rdquo; visibility for posts made through the API. The studio always picks the most public option TikTok offers.
          </p>
        </Card>
      </div>

      <div className="stack">
        <Card title="Make YouTube post instantly" meta="Optional, free">
          <div className="stack-sm" style={{ gap: 12 }}>
            <p className="muted">
              The shared YouTube app in Composio runs out of daily uploads most afternoons, so some videos wait for the 08:02 run. Your own Google Cloud app has its own quota.
            </p>
            <ol className="steps">
              <li>
                <div>
                  In <ExtLink href="https://console.cloud.google.com/">Google Cloud Console</ExtLink>, create a project and enable <b>YouTube Data API v3</b>.
                </div>
              </li>
              <li>
                <div>Create an OAuth client of type <b>Web application</b>.</div>
              </li>
              <li>
                <div>
                  In Composio, open <b>YouTube &rarr; Auth config</b>, paste your client ID and secret, then reconnect the channel.
                </div>
              </li>
            </ol>
          </div>
        </Card>

        <Card title="This dashboard">
          <dl className="kv small">
            <dt>Data</dt>
            <dd>{demo ? <Badge tone="accent">Demo data, changes kept in memory</Badge> : 'Live, from the studio database'}</dd>
            <dt>Times</dt>
            <dd>Always UK time (Europe/London)</dd>
            <dt>Refresh</dt>
            <dd>Every 60 seconds while this tab is open</dd>
            <dt>Shortcuts</dt>
            <dd className="row-wrap" style={{ gap: 4 }}>
              <kbd>g</kbd> then the letter shown next to each page in the sidebar
            </dd>
          </dl>
          <form action={logout} style={{ marginTop: 16 }}>
            <button type="submit" className="btn">
              <Icon name="logout" />
              Sign out
            </button>
          </form>
        </Card>
      </div>
    </div>
    </div>
  );
}
