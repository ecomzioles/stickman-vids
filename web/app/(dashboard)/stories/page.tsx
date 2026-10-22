import type { Metadata } from 'next';
import Link from 'next/link';
import { DirectionForm, IdeasPanel, NextStyleForm, type IdeaItem } from '@/components/StoriesForms';
import { Badge, Card, Empty, StyleChip } from '@/components/ui';
import { loadAll } from '@/lib/db';
import { arcRows, postRows, seriesOf, settingsOf, type ArcRow } from '@/lib/derive';
import { compact, full, plural } from '@/lib/format';
import { date, relative, shortDate, toMs, when } from '@/lib/time';
import type { Poll } from '@/lib/types';

export const metadata: Metadata = { title: 'Stories' };

export default async function StoriesPage() {
  const { data, fetchedAt: now } = await loadAll();
  const settings = settingsOf(data);
  const series = seriesOf(data);
  const rows = postRows(data);
  const arcs = arcRows(data, rows);
  const current = arcs.find((a) => a.isCurrent) ?? null;
  const ideas: IdeaItem[] = data.ideas
    .filter((d) => d.data.text)
    .map((d) => ({
      id: d.id,
      text: d.data.text!,
      status: d.data.status === 'used' ? 'used' : 'new',
      createdAt: d.data.createdAt ? relative(d.data.createdAt, now) : 'earlier',
      usedBy: d.data.usedBy,
    }));
  const dirAt = toMs((settings as Record<string, unknown>).directionAt);
  const others = arcs.filter((a) => a !== current);

  return (
    <div className="grid cols-side">
      <div className="stack">
        {series ? (
          <Card
            title="Current story"
            meta={series.arc === 'complete' ? <Badge>Complete, a new story starts next</Badge> : <Badge tone="accent">Continues next video</Badge>}
          >
            <div className="stack" style={{ gap: 18 }}>
              <div className="stack-sm" style={{ gap: 6 }}>
                <div className="row-wrap" style={{ gap: 10 }}>
                  <span className="arc-title">{series.tag ?? 'Untitled'}</span>
                  {series.unit && <span className="tag faint">{series.unit}</span>}
                </div>
                {series.premise && <p style={{ maxWidth: '62ch' }}>{series.premise}</p>}
                <div className="row-wrap faint small" style={{ gap: 12, marginTop: 2 }}>
                  {series.night && <span>Night {series.night}</span>}
                  {series.part && <span>Part {series.part}</span>}
                  <StyleChip style={series.style} />
                  {current?.total !== undefined && current?.total !== null && <span><span className="mono">{full(current.total)}</span> views so far</span>}
                  {series.nextTime && <span>Next scene at <span className="mono">{series.nextTime}</span></span>}
                </div>
              </div>

              <div className="grid cols-2" style={{ gap: 20 }}>
                <div>
                  <div className="section-title">What the audience knows</div>
                  {series.facts?.length ? (
                    <ul className="bullets">
                      {series.facts.map((f, i) => (
                        <li key={i}>{f}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="faint">No facts recorded yet.</p>
                  )}
                </div>
                <div>
                  <div className="section-title">Open threads</div>
                  {series.openThreads?.length ? (
                    <ul className="bullets q">
                      {series.openThreads.map((f, i) => (
                        <li key={i}>{f}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="faint">Nothing left open.</p>
                  )}
                </div>
              </div>

              <PollBlock poll={series.lastPoll} winner={series.winner} continues={series.arc === 'continues'} />

            </div>
          </Card>
        ) : (
          <Card title="Current story">
            <Empty title="No story yet">The studio starts a story on its first run. Add ideas on the right to steer it.</Empty>
          </Card>
        )}

        <Card title="All stories" meta={arcs.length ? plural(arcs.length, 'story', 'stories') : undefined} bodyClass="flush">
          {arcs.length ? (
            <div className="divide">
              {(current ? [current, ...others] : others).map((a) => (
                <ArcBlock key={a.id} arc={a} now={now} />
              ))}
            </div>
          ) : (
            <Empty title="No stories yet">Finished and running stories will be listed here with their parts and views.</Empty>
          )}
        </Card>
      </div>

      <div className="stack">
        <Card title="Direction for the next video" id="direction" meta={settings.direction ? <Badge tone="accent">Active</Badge> : undefined}>
          <DirectionForm initial={settings.direction ?? ''} savedLabel={settings.direction && dirAt ? `Saved ${relative(dirAt, now)}. The studio reads it before writing.` : null} />
        </Card>
        <Card title="Next style">
          <NextStyleForm initial={settings.nextStyle ?? 'auto'} />
        </Card>
        <Card
          title="Ideas queue"
          meta={`${ideas.filter((i) => i.status === 'new').length} new`}
          bodyClass="flush"
        >
          <IdeasPanel ideas={ideas} />
        </Card>
      </div>
    </div>
  );
}

function PollBlock({ poll, winner, continues }: { poll?: Poll | null; winner?: string | null; continues: boolean }) {
  if (!poll?.question) return null;
  const isWin = (v?: string) => !!winner && !!v && winner.trim().toUpperCase() === v.trim().toUpperCase();
  return (
    <div>
      <div className="section-title">Last poll</div>
      <p style={{ fontWeight: 500, marginBottom: 8 }}>{poll.question}</p>
      <div className="poll">
        {(['a', 'b'] as const).map((k) => (
          <div key={k} className={`poll-opt${isWin(poll[k]) ? ' win' : ''}`}>
            <span className="ellipsis">{poll[k] ?? '—'}</span>
            <small>{isWin(poll[k]) ? 'Winner' : k.toUpperCase()}</small>
          </div>
        ))}
      </div>
      <p className="hint" style={{ marginTop: 8 }}>
        {winner ? (continues ? `The next part opens with ${winner}.` : `The audience chose ${winner}.`) : 'No winner recorded yet. The studio reads the comments before the next part.'}
      </p>
    </div>
  );
}

function PartsTimeline({ arc, now, showNext = true }: { arc: ArcRow; now: number; showNext?: boolean }) {
  const parts = arc.rows;
  const continues = arc.arc.status === 'continues';
  return (
    <ol className="parts" aria-label={`${arc.arc.tag ?? 'Story'} parts`}>
      {parts.map((r, i) => (
        <li key={r.id} className="part">
          <div className="part-line" aria-hidden="true">
            <span className="node done" />
            {(i < parts.length - 1 || (continues && showNext)) && <span className="wire" />}
          </div>
          <Link href={`/posts?open=${encodeURIComponent(r.id)}`}>
            <span className="mono" style={{ fontSize: 11, color: 'var(--text-3)' }}>
              PART {r.post.part ?? i + 1} &middot; {r.at ? shortDate(r.at) : ''}
            </span>
            <span className="p-title" title={r.post.title}>
              {r.post.title ?? r.id}
            </span>
            <span className="mono" style={{ fontSize: 12 }}>
              {compact(r.total)} <span className="faint">views</span>
            </span>
          </Link>
        </li>
      ))}
      {continues && showNext && (
        <li className="part">
          <div className="part-line" aria-hidden="true">
            <span className="node next" />
          </div>
          <div className="p-body">
            <span className="mono" style={{ fontSize: 11, color: 'var(--accent-text)' }}>PART {(parts.at(-1)?.post.part ?? parts.length) + 1}</span>
            <span className="p-title">Next video</span>
            <span className="faint" style={{ fontSize: 12 }}>
              {arc.lastAt ? `after ${when(arc.lastAt, now)}` : ''}
            </span>
          </div>
        </li>
      )}
    </ol>
  );
}

function ArcBlock({ arc, now }: { arc: ArcRow; now: number }) {
  const a = arc.arc;
  const started = toMs(a.startedAt) ?? arc.rows[0]?.at ?? null;
  return (
    <div className="card-b stack" style={{ gap: 14 }}>
      <div className="row-wrap" style={{ gap: 10, alignItems: 'baseline' }}>
        <span className="arc-title" style={{ fontSize: 13 }}>
          {a.tag ?? arc.id}
        </span>
        <StyleChip style={a.style} />
        {a.status === 'continues' ? <Badge tone="accent">Continues</Badge> : <Badge>Complete</Badge>}
        {arc.isCurrent && <span className="faint small">Current</span>}
        <span className="spacer" />
        <span className="small">
          <span className="num" style={{ fontWeight: 500 }}>
            {compact(arc.total)}
          </span>{' '}
          <span className="faint">views &middot; {plural(arc.rows.length || a.parts?.length || 0, 'part')}</span>
        </span>
      </div>
      {a.premise && <p className="muted small" style={{ maxWidth: '72ch' }}>{a.premise}</p>}
      {arc.rows.length ? <PartsTimeline arc={arc} now={now} showNext={arc.isCurrent} /> : <p className="faint small">No posts found for this story.</p>}
      <div className="faint small row-wrap" style={{ gap: 12 }}>
        {started && <span>Started {date(started)}</span>}
        {a.winner && a.lastPoll?.question && (
          <span>
            Poll &ldquo;{a.lastPoll.question}&rdquo; won by <span style={{ color: 'var(--text-2)' }}>{a.winner}</span>
          </span>
        )}
      </div>
    </div>
  );
}
