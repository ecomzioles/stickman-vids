import Link from 'next/link';
import { ActionButton } from '@/components/Client';
import { KeyForm } from '@/components/Connections';
import { BanForm, DirectionForm, Unban } from '@/components/Factory';
import { forgetGeminiKey, saveFactoryDirection, saveGeminiKey, setBannedTheme, setFactory } from '@/app/actions';
import { callRpc, loadAll } from '@/lib/db';
import { time } from '@/lib/time';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Daily videos' };

const SLOTS = ['09:15', '11:15', '13:15', '16:15', '18:15', '21:15'];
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
  const slots: string[] = Array.isArray(fac.slotsLocal) && fac.slotsLocal.length ? fac.slotsLocal : SLOTS;
  const health = (data.health.find((d) => d.id === 'factory')?.data ?? null) as any;
  let gemini = false; try { gemini = await callRpc<boolean>('night_secret_has', { p_key: 'gemini_api_key' }); } catch { /* demo */ }
  const vault = data.vault.map((d) => ({ id: d.id, ...(d.data as any) })).filter((v) => v.slotAt);
  const made = vault.filter((v) => v.factory).sort((a, b) => b.createdAt - a.createdAt);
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

  return (
    <div className="stack-lg">
      <div className="page-head"><h1>Daily videos</h1></div>

      <section className="card stack">
        <div className="card-head"><h2>Robot writer</h2><span className={`chip ${gemini && on ? 'chip-scheduled' : 'chip-held'}`}>{!gemini ? 'Needs a Gemini key' : on ? `On · up to ${perDay} a day` : 'Off'}</span></div>
        <p className="muted">Every night at about 2 AM a GitHub server writes new two-part horror stories with Google Gemini, checks they make sense, voices them with Kokoro, renders and tests them, then drops them into the empty slots below. Claude is not involved and it costs nothing.</p>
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
        <p className="hint">Violet = made by the robot writer · grey = made earlier by the studio.</p>
      </section>

      {made.length > 0 && (
        <section className="card stack">
          <div className="card-head"><h2>Made by the robot</h2><span className="chip">{made.length}</span></div>
          {made.slice(0, 18).map((v) => (
            <div key={v.id} className="setting-row">
              <div><div className="strong">{v.title}</div><div className="muted small">{v.arcTag} · part {v.part} · {v.id} · posts {new Date(v.slotAt).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Europe/London' })} {time(v.slotAt)}</div></div>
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
