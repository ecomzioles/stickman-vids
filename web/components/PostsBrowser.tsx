'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { compact, duration, full, isNum } from '@/lib/format';
import { dateTime, relative, when } from '@/lib/time';
import { PLATFORMS, type Platform, type PlatformPost, type Post } from '@/lib/types';
import { Icon } from './Icon';
import { Thumb } from './Thumb';
import { Empty, PLATFORM_NAME, PlatformPill, StyleChip } from './ui';
import { Sparkline } from './ViewsChart';
import { PreviewPlayer } from './PreviewPlayer';

export interface BrowserRow {
  id: string;
  post: Post;
  at: number | null;
  views: Record<Platform, number | null>;
  total: number | null;
  history: { ts: number; views: number }[];
}

type Sort = 'newest' | 'views';
type PFilter = 'all' | Platform;
type SFilter = 'all' | 'published' | 'partial' | 'queued' | 'failed';

const STATUS_LABEL: Record<string, string> = { published: 'Published', partial: 'Partly posted', queued: 'Queued', failed: 'Failed' };

function hasFailure(p: Post) {
  return p.status === 'failed' || PLATFORMS.some((pl) => p.platforms?.[pl]?.status === 'failed');
}

function countOf(v: number | string[] | undefined): number {
  return Array.isArray(v) ? v.length : isNum(v) ? v : 0;
}

function listOf(v: number | string[] | undefined): string[] {
  return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
}

export function PostsBrowser({
  rows,
  now,
  initial,
}: {
  rows: BrowserRow[];
  now: number;
  initial: { platform?: string; status?: string; story?: string; sort?: string; open?: string };
}) {
  const [platform, setPlatform] = useState<PFilter>(PLATFORMS.includes(initial.platform as Platform) ? (initial.platform as Platform) : 'all');
  const [status, setStatus] = useState<SFilter>(['published', 'partial', 'queued', 'failed'].includes(initial.status ?? '') ? (initial.status as SFilter) : 'all');
  const [story, setStory] = useState<string>(initial.story ?? 'all');
  const [sort, setSort] = useState<Sort>(initial.sort === 'views' ? 'views' : 'newest');
  const [openId, setOpenId] = useState<string | null>(initial.open ?? null);

  const stories = useMemo(() => Array.from(new Set(rows.map((r) => r.post.seriesTag).filter(Boolean) as string[])), [rows]);

  // Keep the URL in step so a filtered view can be bookmarked or shared.
  useEffect(() => {
    const q = new URLSearchParams();
    if (platform !== 'all') q.set('platform', platform);
    if (status !== 'all') q.set('status', status);
    if (story !== 'all') q.set('story', story);
    if (sort !== 'newest') q.set('sort', sort);
    if (openId) q.set('open', openId);
    const s = q.toString();
    window.history.replaceState(window.history.state, '', s ? `?${s}` : window.location.pathname);
  }, [platform, status, story, sort, openId]);

  const viewsFor = useCallback((r: BrowserRow) => (platform === 'all' ? r.total : r.views[platform]), [platform]);

  const list = useMemo(() => {
    const out = rows.filter((r) => {
      const p = r.post;
      if (platform !== 'all') {
        const st = p.platforms?.[platform]?.status;
        if (!st || st === 'skipped') return false;
      }
      if (status === 'failed' && !hasFailure(p)) return false;
      if (status !== 'all' && status !== 'failed' && p.status !== status) return false;
      if (story !== 'all' && p.seriesTag !== story) return false;
      return true;
    });
    if (sort === 'views') out.sort((a, b) => (viewsFor(b) ?? -1) - (viewsFor(a) ?? -1));
    return out;
  }, [rows, platform, status, story, sort, viewsFor]);

  const open = rows.find((r) => r.id === openId) ?? null;
  const filtered = platform !== 'all' || status !== 'all' || story !== 'all';

  const onRowClick = (e: React.MouseEvent, id: string) => {
    if ((e.target as HTMLElement).closest('a')) return;
    setOpenId(id);
  };

  return (
    <section className="card" aria-label="Posts">
      <div className="toolbar">
        <div className="seg" role="group" aria-label="Platform">
          {(['all', ...PLATFORMS] as PFilter[]).map((p) => (
            <button key={p} type="button" aria-pressed={platform === p} onClick={() => setPlatform(p)}>
              {p !== 'all' && <span className={`dot ${p}`} aria-hidden="true" style={{ width: 6, height: 6 }} />}
              {p === 'all' ? 'All' : PLATFORM_NAME[p]}
            </button>
          ))}
        </div>
        <label className="sr-only" htmlFor="f-status">
          Status
        </label>
        <select id="f-status" className="select sm" style={{ width: 'auto' }} value={status} onChange={(e) => setStatus(e.target.value as SFilter)}>
          <option value="all">Any status</option>
          <option value="published">Published</option>
          <option value="partial">Partly posted</option>
          <option value="queued">Queued</option>
          <option value="failed">Has a failure</option>
        </select>
        <label className="sr-only" htmlFor="f-story">
          Story
        </label>
        <select id="f-story" className="select sm" style={{ width: 'auto', maxWidth: 180 }} value={story} onChange={(e) => setStory(e.target.value)}>
          <option value="all">All stories</option>
          {stories.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <div className="seg" role="group" aria-label="Sort">
          <button type="button" aria-pressed={sort === 'newest'} onClick={() => setSort('newest')}>
            Newest
          </button>
          <button type="button" aria-pressed={sort === 'views'} onClick={() => setSort('views')}>
            Most views
          </button>
        </div>
        <span className="count" aria-live="polite">
          {list.length} of {rows.length}
          {filtered && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ marginLeft: 6 }}
              onClick={() => {
                setPlatform('all');
                setStatus('all');
                setStory('all');
              }}
            >
              Clear
            </button>
          )}
        </span>
      </div>

      {!rows.length ? (
        <Empty title="No posts yet">The first video appears here as soon as the studio finishes its first run.</Empty>
      ) : !list.length ? (
        <Empty title="Nothing matches these filters">Try another platform or status.</Empty>
      ) : (
        <>
          <div className="table-wrap post-table">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Post</th>
                  <th scope="col">Story</th>
                  <th scope="col" className="hide-md">
                    Style
                  </th>
                  <th scope="col" className="r hide-md">
                    Length
                  </th>
                  <th scope="col">Published (UK)</th>
                  <th scope="col">Platforms</th>
                  <th scope="col" className="r">
                    {platform === 'all' ? 'Views' : `${PLATFORM_NAME[platform]} views`}
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.map((r) => (
                  <tr key={r.id} className="clickable" onClick={(e) => onRowClick(e, r.id)}>
                    <td style={{ maxWidth: 360 }}>
                      <div className="post-cell">
                        <Thumb src={r.post.thumb} style={r.post.style} tag={r.post.seriesTag} />
                        <span className="txt">
                          <button
                            type="button"
                            className="title"
                            style={{ all: 'unset', cursor: 'pointer', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'block' }}
                            onClick={() => setOpenId(r.id)}
                            title={r.post.title}
                          >
                            {r.post.title ?? r.id}
                          </button>
                          <span className="sub">
                            <span className="mono">{r.id}</span>
                            {r.post.status && r.post.status !== 'published' && (
                              <span style={{ color: r.post.status === 'failed' ? 'var(--bad)' : 'var(--warn)' }}>{STATUS_LABEL[r.post.status]}</span>
                            )}
                          </span>
                        </span>
                      </div>
                    </td>
                    <td>
                      <span className="tag">{r.post.seriesTag ?? '—'}</span>
                      <div className="faint small">{r.post.part ? `Part ${r.post.part}` : ''}{r.post.night ? ` · Night ${r.post.night}` : ''}</div>
                    </td>
                    <td className="hide-md">
                      <StyleChip style={r.post.style} />
                    </td>
                    <td className="r num hide-md">{duration(r.post.durationSec)}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <span className="mono small">{when(r.at, now)}</span>
                      <div className="faint small">{relative(r.at, now)}</div>
                    </td>
                    <td>
                      <div className="pills">
                        {PLATFORMS.map((p) => (
                          <PlatformPill key={p} platform={p} info={r.post.platforms?.[p]} views={r.views[p]} />
                        ))}
                      </div>
                    </td>
                    <td className="r num" style={{ fontWeight: 500 }} title={full(viewsFor(r))}>
                      {compact(viewsFor(r))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="post-cards">
            {list.map((r) => (
              <div key={r.id} className="post-card" role="button" tabIndex={0} onClick={(e) => onRowClick(e, r.id)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setOpenId(r.id))}>
                <Thumb src={r.post.thumb} style={r.post.style} tag={r.post.seriesTag} size="md" />
                <div className="stack-sm" style={{ gap: 6 }}>
                  <div className="row" style={{ alignItems: 'flex-start' }}>
                    <span style={{ fontWeight: 500, flex: 1, minWidth: 0, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{r.post.title ?? r.id}</span>
                    <span className="num" style={{ fontWeight: 500 }}>
                      {compact(viewsFor(r))}
                    </span>
                  </div>
                  <div className="row-wrap small faint" style={{ gap: 8 }}>
                    <span className="tag">
                      {r.post.seriesTag}
                      {r.post.part ? ` · ${r.post.part}` : ''}
                    </span>
                    <StyleChip style={r.post.style} />
                    <span className="mono">{when(r.at, now)}</span>
                  </div>
                  <div className="pills">
                    {PLATFORMS.map((p) => (
                      <PlatformPill key={p} platform={p} info={r.post.platforms?.[p]} views={r.views[p]} />
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
      <PostDrawer row={open} now={now} onClose={() => setOpenId(null)} />
    </section>
  );
}

function PostDrawer({ row, now, onClose }: { row: BrowserRow | null; now: number; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (row && !d.open) d.showModal();
    if (!row && d.open) d.close();
  }, [row]);

  const p = row?.post;
  const errors = listOf(p?.qa?.errors);
  const warnings = listOf(p?.qa?.warnings);
  const errCount = countOf(p?.qa?.errors);
  const warnCount = countOf(p?.qa?.warnings);
  const lufs = isNum(p?.loudness) ? p!.loudness : typeof p?.loudness === 'object' && p?.loudness ? p.loudness.lufs : null;
  const truePeak = typeof p?.loudness === 'object' && p?.loudness ? p.loudness.truePeak : null;

  return (
    <dialog
      ref={ref}
      className="drawer"
      aria-labelledby="drawer-title"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current?.close()}
    >
      {row && p && (
        <>
          <div className="drawer-h">
            <Thumb src={p.thumb} style={p.style} tag={p.seriesTag} size="lg" alt={`Thumbnail for ${p.title ?? row.id}`} />
            <div className="stack-sm" style={{ flex: 1, gap: 6 }}>
              <div className="row-wrap" style={{ gap: 8 }}>
                <span className="tag">
                  {p.seriesTag ?? 'Untitled'}
                  {p.part ? ` · Part ${p.part}` : ''}
                </span>
                <StyleChip style={p.style} />
              </div>
              <h2 id="drawer-title" style={{ fontSize: 15, lineHeight: 1.4 }}>
                {p.title ?? row.id}
              </h2>
              <div className="faint small mono">
                {dateTime(row.at)} &middot; {duration(p.durationSec)} &middot; {row.id}
              </div>
              <div className="row" style={{ gap: 16, marginTop: 4 }}>
                <span>
                  <span className="num" style={{ fontSize: 20, fontWeight: 500 }}>
                    {full(row.total)}
                  </span>{' '}
                  <span className="faint small">views</span>
                </span>
              </div>
            </div>
            <button type="button" className="icon-btn" onClick={() => ref.current?.close()} aria-label="Close details" autoFocus>
              <Icon name="close" />
            </button>
          </div>
          <div className="drawer-b">
            <PreviewPlayer src={row.post.videoUrl ?? null} srcNoCaps={null} poster={row.post.posterUrl ?? null} title={row.post.title ?? row.id} />
            {row.history.length >= 2 && (
              <div>
                <div className="section-title">Views since posting</div>
                <Sparkline values={row.history} width={480} height={56} label="Views since posting" />
              </div>
            )}

            <div>
              <div className="section-title">Platforms</div>
              <div className="card divide">
                {PLATFORMS.map((pl) => (
                  <PlatformDetail key={pl} pl={pl} info={p.platforms?.[pl]} views={row.views[pl]} now={now} />
                ))}
              </div>
            </div>

            {p.hook && (
              <div>
                <div className="section-title">Hook</div>
                <p className="quote">{p.hook}</p>
              </div>
            )}

            {!!p.rules?.length && (
              <div>
                <div className="section-title">Rules on screen</div>
                <ol className="bullets">
                  {p.rules.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ol>
              </div>
            )}

            {p.poll && (
              <div>
                <div className="section-title">Poll</div>
                <p style={{ marginBottom: 8, fontWeight: 500 }}>{p.poll}</p>
                {(p.pollOptions?.a || p.pollOptions?.b) && (
                  <div className="poll">
                    <div className="poll-opt">
                      {p.pollOptions?.a ?? '—'}
                      <small>A</small>
                    </div>
                    <div className="poll-opt">
                      {p.pollOptions?.b ?? '—'}
                      <small>B</small>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div>
              <div className="section-title">Quality checks</div>
              <dl className="kv">
                <dt>Errors</dt>
                <dd style={{ color: errCount ? 'var(--bad)' : undefined }}>{errCount ? errCount : 'None'}</dd>
                <dt>Warnings</dt>
                <dd style={{ color: warnCount ? 'var(--warn)' : undefined }}>{warnCount ? warnCount : 'None'}</dd>
                <dt>Loudness</dt>
                <dd className="mono">
                  {isNum(lufs) ? `${lufs.toFixed(1)} LUFS` : '—'}
                  {isNum(truePeak) ? ` · ${truePeak.toFixed(1)} dBTP` : ''}
                  {isNum(lufs) && <span className="faint"> (target −14)</span>}
                </dd>
                <dt>Voice pitch</dt>
                <dd className="mono">
                  {isNum(p.voice?.f0) ? `${p.voice!.f0!.toFixed(1)} Hz` : '—'}
                  {p.voice?.provider && <span className="faint"> &middot; {p.voice.provider}</span>}
                </dd>
              </dl>
              {(errors.length > 0 || warnings.length > 0) && (
                <ul className="bullets small" style={{ marginTop: 10 }}>
                  {errors.map((e, i) => (
                    <li key={`e${i}`} style={{ color: 'var(--bad)' }}>
                      {e}
                    </li>
                  ))}
                  {warnings.map((w, i) => (
                    <li key={`w${i}`} className="muted">
                      {w}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </dialog>
  );
}

const PSTATUS: Record<string, { text: string; tone: string }> = {
  published: { text: 'Live', tone: 'good' },
  scheduled: { text: 'Scheduled', tone: 'accent' },
  queued: { text: 'Queued', tone: 'warn' },
  failed: { text: 'Failed', tone: 'bad' },
  skipped: { text: 'Skipped', tone: '' },
};

function PlatformDetail({ pl, info, views, now }: { pl: Platform; info: PlatformPost | undefined; views: number | null; now: number }) {
  const st = info?.status ? PSTATUS[info.status] : null;
  return (
    <div className="card-b tight stack-sm" style={{ gap: 6 }}>
      <div className="row">
        <span className={`dot ${pl}`} aria-hidden="true" />
        <span style={{ fontWeight: 500 }}>{PLATFORM_NAME[pl]}</span>
        {st ? <span className={`badge ${st.tone}`}>{st.text}</span> : <span className="faint small">Not posted</span>}
        <span className="spacer" />
        {info?.url && (
          <a className="ext small" href={info.url} target="_blank" rel="noopener noreferrer">
            Open <Icon name="external" />
          </a>
        )}
      </div>
      {info?.status === 'published' && (
        <div className="row small" style={{ gap: 16 }}>
          <span title="Views">
            <span className="num">{full(views)}</span> <span className="faint">views</span>
          </span>
          <span>
            <span className="num">{full(info.likes)}</span> <span className="faint">likes</span>
          </span>
          <span>
            <span className="num">{full(info.comments)}</span> <span className="faint">comments</span>
          </span>
        </div>
      )}
      {info?.publishAt && info.status !== 'published' && <div className="small muted">Goes live {dateTime(info.publishAt)}</div>}
      {info?.error && (
        <div className="small" style={{ color: info.status === 'failed' ? 'var(--bad)' : 'var(--text-2)' }}>
          {info.error}
        </div>
      )}
      {info?.updatedAt && <div className="faint small">Updated {relative(typeof info.updatedAt === 'number' ? info.updatedAt : Date.parse(info.updatedAt), now)}</div>}
    </div>
  );
}
