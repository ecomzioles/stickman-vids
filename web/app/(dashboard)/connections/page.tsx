import { ActionButton } from '@/components/Client';
import { KeyForm, ConnectButton, ChooseAccount } from '@/components/Connections';
import { chooseAccount, connectPlatform, forgetComposioKey, forgetGeminiKey, runPostingNow, saveComposioKey, saveGeminiKey, setFactory, setWebsitePosting } from '@/app/actions';
import { callRpc } from '@/lib/db';
import { loadAll } from '@/lib/db';
import { composioKey, listAccounts, type Account } from '@/lib/composio';
import { time } from '@/lib/time';

export const dynamic = 'force-dynamic';

export default async function Connections() {
  const { data } = await loadAll();
  const s = (data.settings.find((d) => d.id === 'main')?.data ?? {}) as any;
  const ap = s.autopost ?? {};
  const health = (data.health.find((d) => d.id === 'website')?.data ?? null) as any;
  const key = await composioKey();
  const fac = s.factory ?? {};
  const facOn = fac.enabled !== false;
  const perDay = Number(fac.perDay ?? 6);
  const facHealth = (data.health.find((d) => d.id === 'factory')?.data ?? null) as any;
  let gemini = false; try { gemini = await callRpc<boolean>('night_secret_has', { p_key: 'gemini_api_key' }); } catch { /* demo or old database */ }
  const facLog = data.log.filter((d) => String((d.data as any)?.msg ?? '').startsWith('factory:')).slice(0, 6);
  let accounts: Account[] = [], listError = '';
  if (key) { try { accounts = await listAccounts(key, ['instagram', 'youtube', 'tiktok']); } catch (e) { listError = (e as Error).message; } }
  const recent = data.log.filter((d) => String((d.data as any)?.msg ?? '').startsWith('website:')).slice(0, 8);
  const ready = !!key && !!(ap.instagram?.accountId || ap.youtube?.accountId || ap.tiktok?.accountId);
  const NAME = { instagram: 'Instagram', youtube: 'YouTube', tiktok: 'TikTok' } as const;
  const STEP = { instagram: '2. Instagram', youtube: '3. YouTube', tiktok: '4. TikTok' } as const;
  return (
    <div className="stack-lg">
      <div className="page-head"><h1>Automation</h1></div>
      <section className="card stack">
        <div className="card-head"><h2>How it works</h2><span className={`chip ${ap.enabled ? 'chip-scheduled' : 'chip-held'}`}>{ap.enabled ? 'On' : 'Off'}</span></div>
        <p className="muted">When this is on, this website posts every video itself at its slot through your own Composio account: Instagram Reels with the seed comment, YouTube going public, the morning YouTube uploads, TikTok, and storage clean-up. A database timer wakes it every 5 minutes. Claude is not involved and uses none of your Claude usage.</p>
        <div className="slots">
          {ap.enabled
            ? <ActionButton action={setWebsitePosting} args={[false]} tone="danger" confirm="Turn website posting off?">Turn off</ActionButton>
            : <ActionButton action={setWebsitePosting} args={[true]} tone="primary" disabled={!ready}>Turn on website posting</ActionButton>}
          {key && <ActionButton action={runPostingNow} args={[]} tone="default">Check now</ActionButton>}
        </div>
        {health?.lastRun ? <p className="hint">Last check {time(health.lastRun)}{health.did?.length ? ` · ${health.did.join(' · ')}` : ' · nothing was due'}{health.errors?.length ? ` · problems: ${health.errors.join(' · ')}` : ''}</p> : null}
      </section>

      <section className="card stack">
        <div className="card-head"><h2>Daily videos</h2><span className={`chip ${gemini && facOn ? 'chip-scheduled' : 'chip-held'}`}>{!gemini ? 'Needs a Gemini key' : facOn ? `On · ${perDay} a day` : 'Off'}</span></div>
        <p className="muted">Every night at about 2 AM a free GitHub server writes new horror stories with Google Gemini, voices them with Kokoro, renders them, checks them and schedules them into the free posting slots (09:15, 11:15, 13:15, 16:15, 18:15, 21:15). Claude is not involved.</p>
        {gemini ? (
          <div className="setting-row"><div className="muted small">Your Gemini key is stored in the database's private vault.</div>
            <ActionButton action={forgetGeminiKey} args={[]} tone="quiet" confirm="Remove the Gemini key? New videos stop being made.">Remove key</ActionButton></div>
        ) : (
          <>
            <p className="muted small">Go to aistudio.google.com, sign in with Google, press Get API key, then Create API key. It is free. Paste it here.</p>
            <KeyForm action={saveGeminiKey} placeholder="Paste your Gemini API key" label="Gemini API key" />
          </>
        )}
        <div className="slots">
          {facOn
            ? <ActionButton action={setFactory} args={[false, perDay]} tone="danger" confirm="Stop making new videos every night?">Turn off</ActionButton>
            : <ActionButton action={setFactory} args={[true, perDay]} tone="primary">Turn on</ActionButton>}
          {[2, 4, 6].map((n) => <ActionButton key={n} action={setFactory} args={[facOn, n]} tone={n === perDay ? 'primary' : 'default'}>{n} a day</ActionButton>)}
        </div>
        {facHealth?.lastRun ? <p className="hint">Last night's run {time(facHealth.lastRun)} · {facHealth.made?.length ? `made ${facHealth.made.join(', ')}` : 'made nothing'}{facHealth.minutes ? ` · ${facHealth.minutes} min` : ''}{facHealth.errors?.length ? ` · problems: ${facHealth.errors.join(' · ')}` : ''}</p> : <p className="hint">No run yet.</p>}
        {facLog.map((d) => <div key={d.id} className="muted small">{String((d.data as any).msg).replace(/^factory: /, '')}</div>)}
      </section>

      <section className="card stack">
        <div className="card-head"><h2>1. Composio API key</h2><span className={`chip ${key ? 'chip-scheduled' : 'chip-held'}`}>{key ? 'Saved' : 'Needed'}</span></div>
        {key ? (
          <div className="setting-row"><div className="muted small">Your key is stored in the database's private vault. It is never shown in the browser.</div>
            <ActionButton action={forgetComposioKey} args={[]} tone="quiet" confirm="Remove the key and turn website posting off?">Remove key</ActionButton></div>
        ) : (
          <>
            <p className="muted small">Sign in at platform.composio.dev, open your project, then Settings, then API Keys. Create a key (it starts with ak_) and paste it here. It is checked with Composio before it is saved.</p>
            <KeyForm action={saveComposioKey} />
          </>
        )}
      </section>

      {key && (['instagram', 'youtube', 'tiktok'] as const).map((p) => {
        const mine = accounts.filter((a) => a.toolkit === p && /active/i.test(a.status));
        const pending = accounts.some((a) => a.toolkit === p && /initiated|initializing/i.test(a.status));
        const chosen = ap[p]?.accountId as string | undefined;
        return (
          <section key={p} className="card stack">
            <div className="card-head"><h2>{STEP[p]}</h2><span className={`chip ${chosen ? 'chip-scheduled' : 'chip-held'}`}>{chosen ? 'Ready' : 'Pick an account'}</span></div>
            {listError && <p className="muted small">Could not list accounts: {listError}</p>}
            {pending && mine.length === 0 && <p className="muted small">A sign-in was started but not finished. Press Connect again and complete it (allow every permission it asks for).</p>}
            {mine.length === 0 && !listError && !pending && <p className="muted small">No {NAME[p]} account is connected to this Composio key yet. Press Connect, sign in and allow access, then come back here.</p>}
            {mine.map((a) => (
              <div key={a.id} className="setting-row">
                <div><div className="strong">{a.label}</div><div className="muted small">{a.id}{chosen === a.id ? ' · in use' : ''}{p === 'instagram' && chosen === a.id ? ` · IG id ${ap.instagram?.igUserId}` : ''}{p === 'tiktok' && chosen === a.id ? (ap.tiktok?.privacy === 'PUBLIC_TO_EVERYONE' ? ' · posts publicly' : ' · TikTok allows private posts only for now') : ''}</div></div>
                {chosen === a.id ? <span className="chip chip-scheduled">In use</span> : <ChooseAccount platform={p} accountId={a.id} label={a.label} action={chooseAccount} needsIgId={p === 'instagram'} />}
              </div>
            ))}
            <div><ConnectButton platform={p} action={connectPlatform}>{mine.length ? `Connect another ${NAME[p]} account` : `Connect ${NAME[p]}`}</ConnectButton></div>
          </section>
        );
      })}

      {recent.length > 0 && (
        <section className="card stack">
          <div className="card-head"><h2>Recent website posts</h2></div>
          {recent.map((d) => <div key={d.id} className="muted small">{String((d.data as any).msg).replace(/^website: /, '')}</div>)}
        </section>
      )}
    </div>
  );
}
