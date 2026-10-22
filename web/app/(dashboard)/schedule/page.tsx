import type { Metadata } from 'next';
import Link from 'next/link';
import { PauseButton, PostNowButton, REQUEST_EXPLAINER } from '@/components/Controls';
import { Icon } from '@/components/Icon';
import { CancelRequest, PlatformToggle, SlotsEditor, SyncButton } from '@/components/ScheduleForms';
import { Badge, Card, Empty, PLATFORM_NAME, StyleChip } from '@/components/ui';
import { controlUrl } from '@/lib/config';
import { loadAll } from '@/lib/db';
import { nextUp, platformEnabled, postRows, settingsOf, slotsOf, studioState } from '@/lib/derive';
import { bytes, truncate } from '@/lib/format';
import { peakOf } from '@/lib/peaks';
import { DURATION, SLOT_RE, date, dayKey, dayLabel, londonParts, londonToUtc, relative, time, toMs, when } from '@/lib/time';
import { PLATFORMS } from '@/lib/types';

export const metadata: Metadata = { title: 'Schedule' };

const REQ_LABEL: Record<string, string> = { post_now: 'Post now', sync_metrics: 'Sync view counts' };
const REQ_TONE: Record<string, 'good' | 'warn' | 'bad' | 'accent' | undefined> = { pending: 'warn', running: 'accent', done: 'good', failed: 'bad' };
const REQ_TEXT: Record<string, string> = { pending: 'Waiting', running: 'Running', done: 'Done', failed: 'Failed' };

export default async function SchedulePage() {
  const { data, fetchedAt: now } = await loadAll();
  const settings = settingsOf(data);
  const slots = slotsOf(settings);
  const state = studioState(data, now);
  const next = nextUp(data, now);
  const rows = postRows(data);
  const paused = !!settings.paused;
  const ctl = controlUrl();
  const enabledPlatforms = PLATFORMS.filter((p) => platformEnabled(settings, p));

  // Seven London days starting today, with every slot (past ones today show what went out).
  const today = londonParts(now);
  const days = Array.from({ length: 7 }, (_, i) => {
    const noon = londonToUtc(today.year, today.month, today.day, 12, 0) + i * DURATION.DAY;
    const p = londonParts(noon);
    const items = slots
      .map((s) => {
        const m = SLOT_RE.exec(s)!;
        const at = londonToUtc(p.year, p.month, p.day, Number(m[1]), Number(m[2]));
        const posted = at < now ? rows.find((r) => r.at && Math.abs(r.at - at) < 90 * DURATION.MIN) ?? null : null;
        return { s, at, posted };
      })
      .filter((x) => i > 0 || x.at > now - 12 * DURATION.HOUR);
    return { key: dayKey(noon), noon, items };
  });

  const requests = [...data.requests].sort((a, b) => (toMs(b.data.createdAt) ?? 0) - (toMs(a.data.createdAt) ?? 0)).slice(0, 10);
  const pendingReq = state.pendingRequest;

  let nightCounter = next.night ?? null;

  return (
    <div className="grid cols-side">
      <div className="stack">
        <Card title="Post now" meta={pendingReq ? <Badge tone="warn">1 waiting</Badge> : undefined}>
          <div className="postnow">
            <p className="muted" style={{ maxWidth: '60ch' }}>
              Makes one extra video outside the schedule. You can add a note, like &ldquo;make it part 2&rdquo; or &ldquo;a new story about a lift&rdquo;. {REQUEST_EXPLAINER}
            </p>
            <div className="row-wrap" style={{ gap: 8 }}>
              <PostNowButton
                variant="large"
                controlUrl={ctl}
                pendingSince={pendingReq?.data.createdAt ? `${relative(pendingReq.data.createdAt, now)}, ${time(pendingReq.data.createdAt)}` : null}
              />
              {ctl && (
                <a className="btn btn-lg" href={ctl} target="_blank" rel="noopener noreferrer">
                  Start instantly
                  <Icon name="external" />
                </a>
              )}
              <SyncButton />
            </div>
            {ctl && <p className="hint">Start instantly opens the studio&rsquo;s control page on claude.ai and begins a run straight away.</p>}
          </div>
        </Card>

        <Card title="Next 7 days" meta={<>UK time &middot; {paused ? 'paused' : `${slots.length} a day`}</>} bodyClass="flush">
          {!slots.length ? (
            <Empty title="No posting times">Add a time on the right. Until then, videos are only made when you press Post now.</Empty>
          ) : (
            <div>
              {days.map((d) => (
                <div key={d.key} className="agenda-day">
                  <div className="d">
                    {dayLabel(d.noon, now)}
                    <span>{date(d.noon)}</span>
                  </div>
                  <div className="slots">
                    {d.items.map(({ s, at, posted }) => {
                      const isNext = !paused && next.at === at;
                      const past = at < now;
                      const nightHere = !past && nightCounter !== null ? nightCounter++ : null;
                      return (
                        <div key={s} className={`slot-row${isNext ? ' is-next' : ''}${paused && !past ? ' is-off' : ''}`}>
                          <span className="t">{s}</span>
                          <div className="w" style={{ minWidth: 0 }}>
                            {past ? (
                              posted ? (
                                <Link href={`/posts?open=${encodeURIComponent(posted.id)}`} className="stack-sm" style={{ gap: 0 }}>
                                  <span className="ellipsis" style={{ fontWeight: 500 }}>{posted.post.title ?? posted.id}</span>
                                  <span className="faint small">Posted {time(posted.at)}</span>
                                </Link>
                              ) : (
                                <span className="faint">No post recorded at this time</span>
                              )
                            ) : isNext ? (
                              <div className="stack-sm" style={{ gap: 2 }}>
                                <span className="row" style={{ gap: 8 }}>
                                  <span className="tag" style={{ color: 'var(--text)' }}>{next.title}</span>
                                  {next.style && <StyleChip style={next.style} />}
                                </span>
                                <span className="faint small">Run starts {time(at - 17 * DURATION.MIN)} &middot; {relative(at, now)}</span>
                              </div>
                            ) : (
                              <span className="faint small">
                                {paused ? 'Paused' : nightHere ? `Night ${nightHere}` : 'Scheduled'}
                                {peakOf(s) ? ` · ${peakOf(s)}` : ''}
                              </span>
                            )}
                          </div>
                          <span className="row" style={{ gap: 4 }} aria-label={past ? undefined : `Posts to ${enabledPlatforms.map((p) => PLATFORM_NAME[p]).join(', ')}`}>
                            {past ? (
                              posted ? <Icon name="check" style={{ color: 'var(--good)' }} /> : null
                            ) : isNext ? (
                              <Badge tone="accent">Next</Badge>
                            ) : (
                              enabledPlatforms.map((p) => <span key={p} className={`dot ${p}`} style={{ width: 6, height: 6 }} aria-hidden="true" />)
                            )}
                          </span>
                        </div>
                      );
                    })}
                    {!d.items.length && <div className="slot-row"><span /><span className="faint small">No more slots today</span></div>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="stack">
        <Card title="Automation" meta={paused ? <Badge tone="warn" icon="pause">Paused</Badge> : state.kind === 'running' ? <Badge tone="accent" live>Running</Badge> : <Badge tone="good">On</Badge>}>
          <div className="stack-sm" style={{ gap: 12 }}>
            <p className="muted">
              {paused
                ? 'Nothing is made at the posting times while paused. Post now requests still run.'
                : state.kind === 'running' && state.runningSince
                  ? `A run started at ${time(state.runningSince)} and is making a video now.`
                  : next.at
                    ? `The next video posts ${when(next.at, now)}. Pause to skip slots until you resume.`
                    : 'No posting times are set.'}
            </p>
            <div>
              <PauseButton paused={paused} variant="large" />
            </div>
          </div>
        </Card>

        <Card title="Posting times" meta="Europe/London">
          <SlotsEditor initial={slots} />
        </Card>

        <Card title="Platforms" bodyClass="flush" meta={<Link href="/connections">Accounts</Link>}>
          {PLATFORMS.map((p) => (
            <PlatformToggle
              key={p}
              platform={p}
              enabled={platformEnabled(settings, p)}
              note={
                p === 'tiktok'
                  ? 'Needs a TikTok connection in Composio first'
                  : p === 'youtube'
                    ? 'Shorts. May wait for the 08:02 quota reset'
                    : 'Reels, posted on the minute'
              }
            />
          ))}
        </Card>

        <Card title="Requests" id="requests" bodyClass="flush">
          {requests.length ? (
            <ul className="list">
              {requests.map((r) => {
                const st = r.data.status ?? 'pending';
                return (
                  <li key={r.id} style={{ alignItems: 'flex-start' }}>
                    <div className="stack-sm" style={{ gap: 2, flex: 1 }}>
                      <span className="row" style={{ gap: 8 }}>
                        <span style={{ fontWeight: 500 }}>{REQ_LABEL[r.data.type ?? ''] ?? r.data.type ?? 'Request'}</span>
                        <Badge tone={REQ_TONE[st]}>{REQ_TEXT[st] ?? st}</Badge>
                      </span>
                      {r.data.note && <span className="small muted">&ldquo;{truncate(r.data.note, 120)}&rdquo;</span>}
                      <span className="faint small">
                        Sent {when(toMs(r.data.createdAt), now)}
                        {r.data.doneAt ? ` · finished ${time(toMs(r.data.doneAt))}` : ''}
                        {r.data.result ? ` · ${truncate(r.data.result, 80)}` : ''}
                      </span>
                    </div>
                    {st === 'pending' && <CancelRequest id={r.id} />}
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty title="No requests yet">Post now and sync requests show here with their progress.</Empty>
          )}
        </Card>

        <Card title="YouTube upload queue" id="youtube-queue" meta={data.ytqueue.length ? `${data.ytqueue.length} waiting` : undefined} bodyClass="flush">
          {data.ytqueue.length ? (
            <>
              <ul className="list">
                {data.ytqueue.map((q) => (
                  <li key={q.id} style={{ alignItems: 'flex-start' }}>
                    <span className="dot youtube" style={{ marginTop: 7 }} aria-hidden="true" />
                    <div className="stack-sm" style={{ gap: 2, flex: 1 }}>
                      <span className="ellipsis" style={{ fontWeight: 500 }}>{q.data.title ?? q.data.episodeId ?? q.id}</span>
                      <span className="faint small">
                        {q.data.status === 'uploading' ? 'Uploading now' : 'Queued'} {q.data.queuedAt ? relative(q.data.queuedAt, now) : ''} &middot; {bytes(q.data.sizeBytes)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
              <p className="hint card-b tight" style={{ borderTop: '1px solid var(--line)' }}>
                The shared YouTube app runs out of daily uploads most afternoons. Queued videos go up at 08:02 UK, right after the quota resets, and are scheduled for the first posting time.
              </p>
            </>
          ) : (
            <Empty title="Queue is empty">Every video so far has reached YouTube.</Empty>
          )}
        </Card>
      </div>
    </div>
  );
}
