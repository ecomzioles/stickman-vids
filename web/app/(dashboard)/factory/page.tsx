import Link from 'next/link';
import { ActionButton } from '@/components/Client';
import { KeyForm } from '@/components/Connections';
import { BanForm, DirectionForm, Unban } from '@/components/Factory';
import { forgetGeminiKey, makeTestAutovid, saveFactoryDirection, saveGeminiKey, setBannedTheme, setContentMode, setContinuous, setFactory, setWeekly } from '@/app/actions';
import { production } from '@/lib/model';
import { callRpc, loadAll } from '@/lib/db';
import { time } from '@/lib/time';
import { githubToken, monthMinutes } from '@/lib/github';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Daily videos' };

  const SLOTS = ['13:15', '18:15', '21:15'];
const DAY = 86_400_000;

function londonSlot(dayOffset: number, hm: string, now: number): number {
  // the London wall-clock time hm on (today + dayOffset), as epoch ms
  const d = new Date(now + dayOffset * DAY);
  const ymd = d.toLocaleDateString('en-CA', { timeZone: 'Europe/London' });
  const guess = Date.parse(`${ymd}T${hm}:00Z`);
  const off = Date.parse(new Date(guess).toLocaleString('en-US', { timeZone: 'Europe/London' })) - Date.parse(new Date(guess).toLocaleString('en-US', { timeZone: 'UTC' }));
  return guess - off;
}

export default async function Factory() {
  const { data } = await loadAll();
  const now = Date.now();
  const s = (data.settings.find((d) => d.id === 'main')?.data ?? {}) as any;
  const fac = s.factory ?? {};
  const on = fac.enabled !== false;
  const perDay = Number(fac.perDay ?? 6);
  const slots: string[] = Array.isArray(s.slotsLocal) && s.slotsLocal.length ? s.slotsLocal : SLOTS;
  const prod = production(data, now);
  const health = (data.health.find((d) => d.id === 'factory')?.data ?? null) as any;
  let gemini = false; try { gemini = await callRpc<boolean>('night_secret_has', { p_key: 'gemini_api_key' }); } catch { /* demo */ }
  const vault = data.vault.map((d) => ({ id: d.id, ...(d.data as any) })).filter((v) => v.slotAt);
  const made = vault.filter((v) => v.factory).sort((a, b) => b.createdAt - a.createdAt);
  const mode: 'stickman' | 'autovid' = fac.contentMode === 'autovid' ? 'autovid' : 'stickman';
  const capUsd = Number(fac.autovidMaxUsd ?? 25);
  const autovids = data.vault.map((d) => ({ id: d.id, ...(d.data as any) })).filter((v) => v.format === 'autovid').sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
  const tests = autovids.filter((v) => v.status === 'review');
  const queuedStickman = vault.filter((v) => v.status === 'scheduled' && v.format !== 'autovid' && v.slotAt > now).length;
  const log = data.log.filter((d) => String((d.data as any)?.msg ?? '').startsWith('factory:')).slice(0, 12);
  const days = [0, 1, 2, 3].map((o) => ({
    label: o === 0 ? 'Today' : o === 1 ? 'Tomorrow' : new Date(now + o * DAY).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'Europe/London' }),
    cells: slots.map((hm) => {
      const t = londonSlot(o, hm, now);
      const v = vault.find((x) => Math.abs(x.slotAt - t) < 45 * 60_000);
      return { hm, t, v, past: t < now };
    }),
  }));
  const free = days.flatMap((d) => d.cells).filter((c) => !c.v && !c.past).length;
  // render budget: GitHub Pro gives 3,000 Actions minutes a month for private repositories
  const FREE_MIN = 3000;
  const perVideo = health?.minutes && health?.made?.length ? Math.max(15, Math.round(health.minutes / health.made.length)) : 31;
  const monthly = perDay * 30 * perVideo;
  const fitsPerDay = [6, 4, 2].find((n) => n * 30 * perVideo <= FREE_MIN * 0.95) ?? 2;
  const tok = await githubToken();
  const usage = tok ? await monthMinutes(tok).catch(() => null) : null;
  const dayOfMonth = new Date(now).getUTCDate();
  const daysInMonth = new Date(Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth() + 1, 0)).getUTCDate();
  // weekly batch: Sunday 04:37 UTC (see factory.yml), up to factory.weekly.count videos, files kept on GitHub
  const wk = fac.weekly ?? {};
  const wkOn = wk.enabled !== false;
  const wkCount = Number(wk.count ?? 60);
  const nextSunday = (() => { const d = new Date(now); const t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 8, 37); let x = t + ((7 - d.getUTCDay()) % 7) * DAY; if (x <= now) x += 7 * DAY; return x; })();
  const weeksLeft = Math.max(1, (daysInMonth - dayOfMonth + 1) / 7);
  const wkFits = usage ? Math.max(0, Math.floor((FREE_MIN - 150 - usage.used) / weeksLeft / perVideo)) : null;
  const wkWill = wkFits === null ? wkCount : Math.min(wkCount, wkFits - (wkFits % 2));
  const wkLog = data.log.filter((d) => /weekly batch|staged \d/.test(String((d.data as any)?.msg ?? ''))).slice(0, 4);
  const onGithub = vault.filter((v) => v.status === 'scheduled' && String(v.finalUrl ?? '').startsWith('https://github.com/')).length;
  const projected = usage ? Math.round(usage.used + (daysInMonth - dayOfMonth) * perDay * perVideo) : null;

  return (
    <div className="stack-lg">
      <div className="page-head"><h1>Daily videos</h1></div>
      <section className="card stack">
        <div className="card-head"><h2>Continuous production</h2><span className={`chip ${prod.status === 'running' ? 'chip-scheduled' : prod.status === 'backing-off' ? 'chip-held' : 'chip-failed'}`}>{prod.status}</span></div>
        <p className="muted small">The box service keeps making videos while this is on. It fills the buffer, waits, and retries after a quota error. Turn it off here and it stops. No assistant is in the loop.</p>
        {prod.enabled && prod.status === 'waiting' && <p className="small bad-text">The switch is on, but the factory box has not checked in. On the Linux production machine, check <code>sudo systemctl status hushfloor-factory</code> and start it with <code>sudo systemctl restart hushfloor-factory</code>. See <code>automation/RUNBOOK.md</code> if the service is not installed.</p>}
        <div className="slots">
          {prod.enabled
            ? <ActionButton action={setContinuous} args={[false, prod.bufferDays]} tone="danger" confirm="Stop the box from making new videos?">Turn off</ActionButton>
            : <ActionButton action={setContinuous} args={[true, prod.bufferDays || 2]} tone="primary">Turn on</ActionButton>}
          {[1, 2, 3, 5].map((n) => <ActionButton key={n} action={setContinuous} args={[prod.enabled, n]} tone={n === prod.bufferDays ? 'primary' : 'default'}>{n} day buffer</ActionButton>)}
        </div>
        <p className="hint">Buffer {prod.buffer ?? '—'}{prod.bufferTarget ? ` / ${prod.bufferTarget}` : ''} scheduled in the window · last episode {prod.lastEpisode || 'none'}{prod.lastError ? ` · ${prod.lastError}` : ''}{prod.heartbeat ? ` · heartbeat ${time(prod.heartbeat)}` : ' · no worker heartbeat yet'}</p>
      </section>

      <section className="card stack">
        <div className="card-head"><h2>Robot writer</h2><span className={`chip ${gemini && on ? 'chip-scheduled' : 'chip-held'}`}>{!gemini ? 'Needs a Gemini key' : on ? `On · up to ${perDay} a day` : 'Off'}</span></div>
        <p className="muted">The box writes a two-part horror story with Gemini, voices it with Kokoro, renders the night 3D film, and queues it into the posting slots below. The website posts it. Nothing here calls an assistant.</p>
        {gemini ? (
          <div className="setting-row"><div className="muted small">Your Gemini key is stored in the database's private vault, never in the browser or the code.</div>
            <ActionButton action={forgetGeminiKey} args={[]} tone="quiet" confirm="Remove the Gemini key? New videos stop being made.">Remove key</ActionButton></div>
        ) : (
          <>
            <p className="muted small">Go to aistudio.google.com, sign in with Google, press Get API key, then Create API key. It is free. Paste it here.</p>
            <KeyForm action={saveGeminiKey} placeholder="Paste your Gemini API key" label="Gemini API key" />
          </>
        )}
        <div className="slots">
          {on
            ? <ActionButton action={setFactory} args={[false, perDay]} tone="danger" confirm="Stop making new videos every night?">Turn off</ActionButton>
            : <ActionButton action={setFactory} args={[true, perDay]} tone="primary">Turn on</ActionButton>}
          {[2, 4, 6].map((n) => <ActionButton key={n} action={setFactory} args={[on, n]} tone={n === perDay ? 'primary' : 'default'}>{n} a day</ActionButton>)}
          <a className="btn btn-default" href="https://github.com/ecomzioles/stickman-vids/actions/workflows/factory.yml" target="_blank" rel="noreferrer">Make some now (GitHub, Run workflow)</a>
        </div>
        {health?.lastRun
          ? <p className="hint">Last run {new Date(health.lastRun).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Europe/London' })} {time(health.lastRun)} · {health.made?.length ? `made ${health.made.length} (${health.made.join(', ')})` : 'made nothing'}{health.minutes ? ` · took ${health.minutes} min` : ''}{health.errors?.length ? ` · problems: ${health.errors.join(' · ')}` : ''}</p>
          : <p className="hint">No run yet. The first one is tonight once the key is saved.</p>}
      </section>

      <section className="card stack">
        <div className="card-head"><h2>Weekly batch</h2><span className={`chip ${wkOn ? 'chip-scheduled' : 'chip-held'}`}>{wkOn ? `On · ${wkCount} a week` : 'Off'}</span></div>
        <p className="muted small">Every Sunday morning six GitHub machines make a big batch of stickman videos at once and fill the next empty slots, up to 30 days ahead. The files are kept on GitHub (no storage limit); a small job twice a day moves each video due in the next 3 days into the posting storage, which is cleared again once it is posted.</p>
        <div className="slots">
          {wkOn
            ? <ActionButton action={setWeekly} args={[false, wkCount]} tone="danger" confirm="Stop the weekly batch?">Turn off</ActionButton>
            : <ActionButton action={setWeekly} args={[true, wkCount]} tone="primary">Turn on</ActionButton>}
          {[20, 40, 60, 80].map((n) => <ActionButton key={n} action={setWeekly} args={[wkOn, n]} tone={n === wkCount ? 'primary' : 'default'}>{n} a week</ActionButton>)}
        </div>
        <div className="row-between"><span>Next batch</span><b>{new Date(nextSunday).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Europe/London' })} {time(nextSunday)}</b></div>
        <div className="row-between"><span>Videos waiting on GitHub</span><b>{onGithub}</b></div>
        {wkFits !== null && wkWill < wkCount && (
          <p className="small"><b>Heads up:</b> this repository is private, so GitHub gives {FREE_MIN.toLocaleString('en-GB')} free render minutes a month. At about {perVideo} min a video, this week's batch can make about <b>{Math.max(0, wkWill)}</b> of {wkCount}; the rest is skipped instead of running out of minutes. Making the repository public (unlimited free minutes) or allowing paid minutes in GitHub billing lifts the limit.</p>
        )}
        {wkLog.map((d) => <div key={d.id} className="muted small">{String((d.data as any).msg).replace(/^factory: /, '')}</div>)}
      </section>

      <section className="card stack">
        <div className="card-head"><h2>Content</h2><span className={`chip ${mode === 'autovid' ? 'chip-autovid' : 'chip-scheduled'}`}>{mode === 'autovid' ? 'Animated auto vids' : 'Stickman'}</span></div>
        <p className="muted small">What the robot makes each night. Stickman is the horror two-parter you have now. Animated auto vids are 30 to 45 second Pixar-style 3D shorts with character dialogue, one standalone video per slot, made with Gemini and Veo (an estimated $15 to $30 of Veo per video, capped at ${capUsd} a run).</p>
        <div className="slots" role="group" aria-label="Content">
          <ActionButton action={setContentMode} args={['stickman']} tone={mode === 'stickman' ? 'primary' : 'default'} disabled={mode === 'stickman'}>Stickman</ActionButton>
          <ActionButton action={setContentMode} args={['autovid']} tone={mode === 'autovid' ? 'primary' : 'default'} disabled={mode === 'autovid'}
            confirm={`Switch to Animated auto vids? New stickman stories stop from tonight. The ${queuedStickman} stickman video${queuedStickman === 1 ? '' : 's'} already queued still post unless you cancel them. Each autovid costs an estimated $15 to $30.`}>Animated auto vids</ActionButton>
        </div>
        <div className="setting-row">
          <div><div className="strong">Make a test autovid</div><div className="muted small">One video, made now on GitHub and kept for review: it shows on the Watch page marked For review and never posts. About $15 to $30.</div></div>
          <ActionButton action={makeTestAutovid} args={[]} disabled={!tok || !gemini} title={!tok ? 'Add the GitHub key on the Generate page first' : !gemini ? 'Save the Gemini key first' : undefined}
            confirm="Make one test autovid now? It uses Veo (an estimated $15 to $30) and is not posted.">Make a test autovid</ActionButton>
        </div>
        {tests.length > 0 && tests.slice(0, 6).map((v) => (
          <div key={v.id} className="setting-row">
            <div><div className="strong">{v.title} <span className="chip chip-review">For review</span></div><div className="muted small">{v.id}{v.cost?.usd ? ` · $${Number(v.cost.usd).toFixed(2)}` : ''}{v.createdAt ? ` · made ${new Date(v.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Europe/London' })}` : ''}</div></div>
            <Link className="btn btn-default" href={`/watch?v=${v.id}`}>Watch</Link>
          </div>
        ))}
        {mode === 'autovid' && queuedStickman > 0 && <p className="hint">{queuedStickman} stickman video{queuedStickman === 1 ? ' is' : 's are'} still queued and will post in their slots. New autovids fill the empty slots.</p>}
      </section>

      <section className="card stack">
        <div className="card-head"><h2>Render budget</h2><span className={`chip ${(projected ?? monthly) > FREE_MIN ? 'chip-held' : 'chip-scheduled'}`}>{(projected ?? monthly) > FREE_MIN ? 'Over the free minutes' : 'Within the free minutes'}</span></div>
        <p className="muted small">GitHub Pro includes {FREE_MIN.toLocaleString('en-GB')} free render minutes a month for this private repo. One video takes about {perVideo} min to write, voice, animate and check.</p>
        {usage ? (
          <>
            <div className="row-between"><span>Used since the 1st</span><b>{usage.used.toLocaleString('en-GB')} / {FREE_MIN.toLocaleString('en-GB')} min</b></div>
            <div className="meter"><span className={usage.used > FREE_MIN * 0.9 ? 'warn' : ''} style={{ width: `${Math.min(100, (usage.used / FREE_MIN) * 100)}%` }} /></div>
            <p className="hint">{usage.runs} runs this month · at {perDay} a day the month ends near {projected?.toLocaleString('en-GB')} min{projected && projected > FREE_MIN ? `, so GitHub would stop the video maker around day ${Math.max(dayOfMonth, Math.floor(dayOfMonth + (FREE_MIN - usage.used) / Math.max(1, perDay * perVideo)))}` : ''}.</p>
          </>
        ) : (
          <p className="hint">At {perDay} a day that is about {monthly.toLocaleString('en-GB')} min a month. Add the GitHub key on the Generate page to see the real minutes used.</p>
        )}
        {monthly > FREE_MIN && <p className="small"><b>Tip:</b> {fitsPerDay} a day fits inside the free minutes. More than that needs paid minutes (about $0.008 a minute, set a spending limit in GitHub billing) or a public repository (unlimited free minutes).</p>}
      </section>

      <section className="card stack">
        <div className="card-head"><h2>Video style</h2><span className="chip chip-scheduled">New look</span></div>
        <img src="/v3-style.jpg" alt="Frames in the current video style" style={{ width: '100%', borderRadius: 10, display: 'block' }} />
        <ul className="muted small" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
          <li>Every place has its own colours: teal halls, purple bedrooms, green woods, warm cabins, mint wards.</li>
          <li>Outlined white stickmen with cartoon eyes; emotional close-ups that glance, blink, breathe and sweat.</li>
          <li>Chunky captions with one keyword in colour, red RULE cards, a big title card and a red PART 2 ending.</li>
          <li>What the narrator says happens on that word: knocks, creaks, screams, whispers, glass, thunder, each with its own sound and a shake, flash or zoom.</li>
        </ul>
      </section>

      <section className="card stack">
        <div className="card-head"><h2>Story direction</h2><span className="chip">{fac.direction ? 'Set' : 'Writer chooses'}</span></div>
        <p className="muted small">Tell the writer what you want more of: places, monsters, moods, what viewers liked. It reads this every night. Leave it empty to let it choose.</p>
        <DirectionForm initial={String(fac.direction ?? '')} action={saveFactoryDirection} />
      </section>

      <section className="card stack">
        <div className="card-head"><h2>Story lab</h2><span className="chip">{(fac.banned ?? []).length} banned</span></div>
        <p className="muted small">Every night the writer picks a new setting, story shape and hook style it has not used in the last 12 stories. Ban anything you never want to see again.</p>
        <BanForm action={setBannedTheme} />
        {(fac.banned ?? []).length > 0 && <div className="taglist">{(fac.banned as string[]).map((t) => <Unban key={t} theme={t} action={setBannedTheme} />)}</div>}
        {made.filter((v) => v.factoryMeta && v.part === 1).slice(0, 8).map((v) => (
          <div key={v.id} className="setting-row"><div><div className="strong">{v.arcTag}</div><div className="muted small">{v.factoryMeta.seed} · {v.factoryMeta.structure}</div><div className="faint small">Hook: {v.factoryMeta.hook?.split(' (')[0]} · look {v.factoryMeta.grade}</div></div><Link className="btn btn-quiet" href={`/watch?v=${v.id}`}>Watch</Link></div>
        ))}
      </section>

      <section className="card stack">
        <div className="card-head"><h2>Next 4 days</h2><span className="chip">{free} empty slot{free === 1 ? '' : 's'}</span></div>
        <div className="fac-grid">
          {days.map((d) => (
            <div key={d.label} className="fac-day">
              <div className="strong">{d.label}</div>
              {d.cells.map((c) => (
                <div key={c.hm} className={`fac-cell ${c.v ? (c.v.factory ? 'fac-robot' : 'fac-hand') : c.past ? 'fac-past' : 'fac-free'}`}>
                  <span className="mono">{c.hm}</span>
                  {c.v ? <Link href={`/watch?v=${c.v.id}`} className="small">{c.v.arcTag ?? c.v.title ?? c.v.id}{c.v.part ? ` · ${c.v.part}` : ''}</Link> : <span className="small muted">{c.past ? 'passed' : d.label === 'Today' ? 'empty' : 'empty, filled tonight'}</span>}
                </div>
              ))}
            </div>
          ))}
        </div>
        <p className="hint">Amber = made by the robot writer · grey = made earlier by the studio.</p>
      </section>

      {made.length > 0 && (
        <section className="card stack">
          <div className="card-head"><h2>Made by the robot</h2><span className="chip">{made.length}</span></div>
          {made.slice(0, 18).map((v) => (
            <div key={v.id} className="setting-row">
              <div><div className="strong">{v.title}{v.format === 'autovid' && <> <span className="chip chip-autovid">Autovid</span></>}</div><div className="muted small">{v.format === 'autovid' ? 'Animated auto vid' : `${v.arcTag} · part ${v.part}`} · {v.id} · posts {new Date(v.slotAt).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Europe/London' })} {time(v.slotAt)}</div></div>
              <Link className="btn btn-default" href={`/watch?v=${v.id}`}>Watch</Link>
            </div>
          ))}
        </section>
      )}

      {log.length > 0 && (
        <section className="card stack">
          <div className="card-head"><h2>Robot log</h2></div>
          {log.map((d) => <div key={d.id} className="muted small">{String((d.data as any).msg).replace(/^factory: /, '')}</div>)}
        </section>
      )}
    </div>
  );
}
