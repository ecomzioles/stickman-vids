import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { PreviewPlayer } from '@/components/PreviewPlayer';
import { Spoiler, SpoilerProvider, SpoilerToggle } from '@/components/Spoiler';
import { Badge, Card, Empty, Meter, StyleChip } from '@/components/ui';
import { VaultActions } from '@/components/VaultActions';
import { loadAll } from '@/lib/db';
import { isNum } from '@/lib/format';
import { relative, when } from '@/lib/time';
import type { VaultItem } from '@/lib/types';
import { criticIssues, mmss, narrationOf, statusOf, upcomingSorted, vaultRows } from '@/lib/vault';

export const metadata: Metadata = { title: 'Preview Room' };

const KIT_LABEL: Record<string, string> = {
  grade: 'Grade', captionAccent: 'Caption accent', captionEntrance: 'Caption entrance', ruleCard: 'Rule card', locationSet: 'Location set',
  transitionPack: 'Transitions', character: 'Character', bed: 'Ambient bed', sting: 'Sting',
};

function isSpoilerBeat(sceneId?: string) {
  return !!sceneId && /reveal|dilemma|twist|ending/i.test(sceneId);
}

export default async function PreviewRoom({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data, fetchedAt: now } = await loadAll();
  const rows = vaultRows(data);
  const row = rows.find((r) => r.id === decodeURIComponent(id));
  if (!row) notFound();
  const v: VaultItem = row.v;
  const st = statusOf(v);
  const runtime = isNum(v.runtimeSec) ? v.runtimeSec : Math.max(0, ...(v.script ?? []).map((s) => s.end ?? 0));
  const half = runtime / 2;
  const script = v.script ?? [];
  const firstHalf = script.filter((s) => (s.start ?? 0) < half);
  const secondHalf = script.filter((s) => (s.start ?? 0) >= half);
  const stills = v.stills ?? [];
  const cut = Math.ceil((stills.length * 2) / 3);
  const others = upcomingSorted(rows, now)
    .filter((r) => r.id !== row.id && (r.v.status === 'ready' || r.v.status === 'scheduled'))
    .map((r) => ({ id: r.id, label: `${r.at ? when(r.at, now) : 'No slot'} · ${r.v.arcTag ?? ''} ${r.v.part ? `· ${r.v.part}` : ''} · ${r.v.title ?? r.id}` }));
  const critic = v.critic;
  const ci = criticIssues(v);

  const line = (s: (typeof script)[number], i: number) => (
    <li key={`${s.sceneId}-${i}`} className="script-line">
      <span className="mono faint">
        {mmss(s.start)}
        <span className="hide-sm">&ndash;{mmss(s.end)}</span>
      </span>
      <span>{s.text}</span>
      <span className="mono faint small hide-sm">{s.sceneId}</span>
    </li>
  );

  return (
    <SpoilerProvider>
      <div className="stack">
        <div className="room-head">
          <div className="stack-sm" style={{ gap: 6, minWidth: 0 }}>
            <Link href="/vault" className="small faint row" style={{ gap: 4 }}>
              <Icon name="chevronRight" style={{ transform: 'rotate(180deg)' }} width={14} height={14} />
              Story Vault
            </Link>
            <div className="row-wrap" style={{ gap: 8 }}>
              <span className="tag">
                {v.arcTag ?? 'Untitled'}
                {v.part ? ` · Part ${v.part}` : ''}
              </span>
              <span className={`badge ${st.tone}`}>{st.label}</span>
              {v.style && <StyleChip style={v.style} />}
            </div>
            <h2 className="room-title">{v.title ?? row.id}</h2>
            <div className="small faint">
              {row.at ? (
                <>
                  Slot <span className="mono" style={{ color: 'var(--text)' }}>{when(row.at, now)}</span> UK &middot; {relative(row.at, now)}
                </>
              ) : (
                'No slot assigned'
              )}
              {' '}&middot; <span className="mono">{mmss(runtime)}</span>
              {v.words ? <> &middot; {v.words} words</> : null}
            </div>
          </div>
          <SpoilerToggle />
        </div>

        <div className="banner">
          <Icon name="eye" />
          <div className="body small">
            <strong>Viewing never changes the schedule.</strong> <span className="muted">Only the buttons under the player do, and each one asks before sending a request.</span>
          </div>
        </div>
        {v.notice && (
          <div className={`banner ${v.status === 'failed' ? 'bad' : 'accent'}`}>
            <Icon name={v.status === 'failed' ? 'alert' : 'info'} />
            <div className="body small">{v.notice}</div>
          </div>
        )}

        <div className="room">
          <div className="room-left">
            <PreviewPlayer src={v.previewUrl ?? null} srcNoCaps={v.previewNoCapsUrl ?? null} poster={stills[0]?.url ?? null} title={v.title ?? row.id} />
            <Card title="Actions">
              <VaultActions storyId={row.id} status={v.status ?? 'draft'} narration={narrationOf(v)} others={others} />
            </Card>
            {v.kit && (
              <Card title="Style kit" bodyClass="card-b tight">
                <dl className="kv small">
                  {Object.entries(v.kit).map(([k, val]) => (
                    <div key={k} style={{ display: 'contents' }}>
                      <dt>{KIT_LABEL[k] ?? k}</dt>
                      <dd>{val}</dd>
                    </div>
                  ))}
                </dl>
              </Card>
            )}
          </div>

          <div className="stack">
            <Card title="Story">
              <div className="stack-sm" style={{ gap: 12 }}>
                {v.hook && <p className="quote">{v.hook}</p>}
                {v.synopsis && (
                  <Spoiler label="Synopsis">
                    <p className="muted">{v.synopsis}</p>
                  </Spoiler>
                )}
                {!!v.hookAlternatives?.length && (
                  <p className="small faint">
                    {v.hookAlternatives.length} alternative hooks stored for A/B testing. <Link className="ext" href="/hooks">See Hook A/B</Link>
                  </p>
                )}
              </div>
            </Card>

            <Card title="Narration" meta={script.length ? `${script.length} lines` : undefined} bodyClass="flush">
              {script.length ? (
                <>
                  <ol className="script">
                    {firstHalf.map((s, i) =>
                      isSpoilerBeat(s.sceneId) ? (
                        <li key={`sp-${i}`} className="script-spoiler">
                          <Spoiler label="Reveal beat">
                            <ol>{line(s, i)}</ol>
                          </Spoiler>
                        </li>
                      ) : (
                        line(s, i)
                      ),
                    )}
                  </ol>
                  {secondHalf.length > 0 && (
                    <Spoiler label={`Second half of the script (${secondHalf.length} lines)`}>
                      <ol className="script">{secondHalf.map(line)}</ol>
                    </Spoiler>
                  )}
                </>
              ) : (
                <Empty title="No script yet">The narration appears once the draft pass is done.</Empty>
              )}
            </Card>

            <Card title="Storyboard" meta={stills.length ? `${stills.length} stills` : undefined}>
              {stills.length ? (
                <div className="stack-sm" style={{ gap: 8 }}>
                  <div className="stills">
                    {stills.slice(0, cut).map((s, i) => (
                      <Still key={i} s={s} />
                    ))}
                  </div>
                  {stills.length > cut && (
                    <Spoiler label={`Last ${stills.length - cut} stills`}>
                      <div className="stills">
                        {stills.slice(cut).map((s, i) => (
                          <Still key={i} s={s} />
                        ))}
                      </div>
                    </Spoiler>
                  )}
                </div>
              ) : (
                <Empty title="No stills yet">Stills are captured from the render.</Empty>
              )}
            </Card>

            <Card title="Rules and knocks">
              {v.rules?.length || v.knocks?.length ? (
                <div className="stack" style={{ gap: 16 }}>
                  <div className="track" aria-label="Timeline of rules and knocks">
                    {(v.rules ?? []).map((r, i) => {
                      const t = script.find((s) => s.sceneId === r.payoffScene)?.start;
                      return isNum(t) && runtime ? (
                        <span key={`r${i}`} className="tk rule" style={{ left: `${(t / runtime) * 100}%` }} title={`Rule ${r.n} pays off at ${mmss(t)}`}>
                          {r.n}
                        </span>
                      ) : null;
                    })}
                    {(v.knocks ?? []).map((k, i) =>
                      isNum(k.t) && runtime ? <span key={`k${i}`} className="tk knock" style={{ left: `${(k.t / runtime) * 100}%` }} title={`Knock at ${mmss(k.t)}`} /> : null,
                    )}
                    <span className="track-axis mono">
                      <span>0:00</span>
                      <span>{mmss(runtime / 2)}</span>
                      <span>{mmss(runtime)}</span>
                    </span>
                  </div>
                  <div className="grid cols-2" style={{ gap: 16 }}>
                    <div>
                      <div className="section-title">Rules (each must pay off)</div>
                      <ol className="stack-sm" style={{ gap: 6 }}>
                        {(v.rules ?? []).map((r, i) => {
                          const t = script.find((s) => s.sceneId === r.payoffScene)?.start;
                          return (
                            <li key={i} className="row small" style={{ alignItems: 'flex-start', gap: 8 }}>
                              <span className="rule-n">{r.n ?? i + 1}</span>
                              <span>
                                {r.text}
                                <span className="faint" style={{ display: 'block' }}>
                                  {r.payoffScene ? `Pays off in ${r.payoffScene}${isNum(t) ? ` at ${mmss(t)}` : ''}` : 'No payoff recorded'}
                                </span>
                              </span>
                            </li>
                          );
                        })}
                      </ol>
                    </div>
                    <div>
                      <div className="section-title">Knocks (each needs a cause)</div>
                      <Spoiler label="Knock causes">
                        <ol className="stack-sm" style={{ gap: 6 }}>
                          {(v.knocks ?? []).map((k, i) => (
                            <li key={i} className="row small" style={{ alignItems: 'flex-start', gap: 8 }}>
                              <span className="mono faint" style={{ width: 36, flex: 'none' }}>{mmss(k.t)}</span>
                              <span>{k.cause ?? <span style={{ color: 'var(--bad)' }}>No cause recorded</span>}</span>
                            </li>
                          ))}
                        </ol>
                      </Spoiler>
                    </div>
                  </div>
                </div>
              ) : (
                <Empty title="No rules or knocks recorded" />
              )}
            </Card>

            <div className="grid cols-2">
              <Card title="Critic report" meta={critic ? (ci ? <Badge tone="bad">{ci} issue{ci === 1 ? '' : 's'}</Badge> : <Badge tone="good">Gates passed</Badge>) : undefined}>
                {critic || v.scores ? (
                  <div className="stack" style={{ gap: 14 }}>
                    <div className="score-bars">
                      {(['hook', 'clarity', 'payoff', 'pacing'] as const).map((k) => {
                        const val = v.scores?.[k];
                        return (
                          <div key={k} className="score-bar">
                            <span className="small" style={{ textTransform: 'capitalize' }}>{k}</span>
                            <Meter value={val} max={10} tone={isNum(val) && val < 7 ? 'bad' : 'good'} label={`${k} score`} />
                            <span className="mono small" style={{ color: isNum(val) && val < 7 ? 'var(--bad)' : undefined }}>{isNum(val) ? val.toFixed(1) : '—'}</span>
                          </div>
                        );
                      })}
                      <span className="hint">Gate: 7 or more on every score.</span>
                    </div>
                    <CriticList title="Plot holes" items={(critic?.plotHoles ?? []).map((p) => `${p.scene ? `${p.scene}: ` : ''}${p.problem ?? ''}`)} />
                    <CriticList title="Unpaid setups" items={critic?.unpaidSetups ?? []} />
                    <CriticList title="Unmotivated actions" items={critic?.unmotivatedActions ?? []} />
                    <CriticList title="Canon conflicts" items={critic?.canonConflicts ?? []} />
                    {critic?.oneSentenceSummary && (
                      <div>
                        <div className="section-title">One-sentence summary</div>
                        <Spoiler label="Critic summary">
                          <p className="small">{critic.oneSentenceSummary}</p>
                        </Spoiler>
                      </div>
                    )}
                  </div>
                ) : (
                  <Empty title="Not reviewed yet">The critic runs after the draft.</Empty>
                )}
              </Card>

              <div className="stack">
                <Card title="Reader test" meta={v.readerTest ? v.readerTest.pass === false ? <Badge tone="bad">Failed</Badge> : <Badge tone="good">Passed</Badge> : undefined}>
                  {v.readerTest?.qa?.length ? (
                    <Spoiler label="Reader answers">
                      <dl className="qa">
                        {v.readerTest.qa.map((q, i) => (
                          <div key={i}>
                            <dt>{q.q}</dt>
                            <dd>{q.a}</dd>
                            {q.expected && <dd className="faint small">Expected: {q.expected}</dd>}
                          </div>
                        ))}
                      </dl>
                    </Spoiler>
                  ) : (
                    <Empty title={v.readerTest ? 'No answers stored' : 'Not run yet'}>A fresh reader sees only the narration and answers what happened, what the rules are and what the choice is.</Empty>
                  )}
                </Card>
                <Card title="Story bible context">
                  {v.canonUsed?.length || v.canonAdded?.length ? (
                    <div className="stack" style={{ gap: 12 }}>
                      <div>
                        <div className="section-title">Uses canon</div>
                        <ul className="bullets small">{(v.canonUsed ?? []).map((c, i) => <li key={i}>{c}</li>)}</ul>
                      </div>
                      <div>
                        <div className="section-title">Adds to canon</div>
                        <Spoiler label="New canon facts">
                          <ul className="bullets small">{(v.canonAdded ?? []).map((c, i) => <li key={i}>{c}</li>)}</ul>
                        </Spoiler>
                      </div>
                      <Link href="/canon" className="ext small">Open the canon map</Link>
                    </div>
                  ) : (
                    <Empty title="No canon links recorded" />
                  )}
                </Card>
              </div>
            </div>
          </div>
        </div>
      </div>
    </SpoilerProvider>
  );
}

function Still({ s }: { s: { sceneId?: string; url?: string; t?: number } }) {
  const ok = typeof s.url === 'string' && (/^data:image\/(jpeg|png|webp);base64,/.test(s.url) || s.url.startsWith('https://'));
  return (
    <figure className="still">
      {ok ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={s.url} alt={`Still at ${mmss(s.t)}${s.sceneId ? `, ${s.sceneId}` : ''}`} loading="lazy" />
      ) : (
        <span className="still-empty" />
      )}
      <figcaption className="mono">{mmss(s.t)}</figcaption>
    </figure>
  );
}

function CriticList({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <div className="section-title">{title}</div>
      {items.length ? (
        <ul className="bullets small">
          {items.map((t, i) => (
            <li key={i} style={{ color: 'var(--bad)' }}>
              {t}
            </li>
          ))}
        </ul>
      ) : (
        <p className="small" style={{ color: 'var(--good)' }}>None</p>
      )}
    </div>
  );
}
