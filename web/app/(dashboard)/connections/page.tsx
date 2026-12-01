import { ActionButton } from '@/components/Client';
import { KeyForm, ConnectButton, ChooseAccount } from '@/components/Connections';
import { chooseAccount, connectPlatform, forgetComposioKey, runPostingNow, saveComposioKey, setWebsitePosting, startAutopilot } from '@/app/actions';
import { callRpc, loadAll } from '@/lib/db';
import { composioKey, listAccounts, type Account } from '@/lib/composio';
import { production } from '@/lib/model';
import { relative, time } from '@/lib/time';

export const dynamic = 'force-dynamic';

export default async function Connections() {
  const { data } = await loadAll();
  const now = Date.now();
  const s = (data.settings.find((d) => d.id === 'main')?.data ?? {}) as any;
  const ap = s.autopost ?? {};
  const health = (data.health.find((d) => d.id === 'website')?.data ?? null) as any;
  const eng = (data.health.find((d) => d.id === 'engage')?.data ?? null) as any;
  const key = await composioKey();

  let accounts: Account[] = [], listError = '';
  if (key) { try { accounts = await listAccounts(key, ['instagram', 'youtube', 'tiktok']); } catch (e) { listError = (e as Error).message; } }
  let gemini = false;
  try { gemini = await callRpc<boolean>('night_secret_has', { p_key: 'gemini_api_key' }); } catch { /* setup state stays unavailable */ }
  const recent = data.log.filter((d) => String((d.data as any)?.msg ?? '').startsWith('website:')).slice(0, 8);
  const ready = !!key && !!(ap.instagram?.accountId || ap.youtube?.accountId || ap.tiktok?.accountId);
  const postingReady = (['instagram', 'youtube', 'tiktok'] as const).some((p) => {
    const selected = ap[p];
    return s.platforms?.[p] !== false && !!selected?.accountId &&
      (p !== 'instagram' || !!selected.igUserId) &&
      accounts.some((a) => a.toolkit === p && a.id === selected.accountId && /active/i.test(a.status));
  });
  const prod = production(data, Date.now());
  const autopilotReady = key && gemini && postingReady && !s.paused;
  const postingFresh = typeof health?.lastRun === 'number' && now - health.lastRun < 20 * 60_000;
  const autopilotConfigured = ap.enabled && prod.enabled && !s.paused;
  const autopilotOn = autopilotConfigured && prod.status === 'running' && postingFresh;
  const NAME = { instagram: 'Instagram', youtube: 'YouTube', tiktok: 'TikTok' } as const;
  const STEP = { instagram: '2. Instagram', youtube: '3. YouTube', tiktok: '4. TikTok' } as const;
  return (
    <div className="stack-lg">
      <div className="page-head"><h1>Website posting</h1></div>
      <section className="card stack">
        <div className="card-head"><h2>How it works</h2><span className={`chip ${ap.enabled ? 'chip-scheduled' : 'chip-held'}`}>{ap.enabled ? 'On' : 'Off'}</span></div>
        <p className="muted">When this is on, this website posts every video itself at its slot through your own Composio account: Instagram Reels with the seed comment, YouTube going public, the morning YouTube uploads, TikTok, and storage clean-up. A database timer wakes it every 5 minutes. Every 10 minutes it also answers new comments in the channel voice with your free Gemini key (never spam, never anything sensitive) and refreshes the stats every hour. Claude is not involved and uses none of your Claude usage.</p>
        <div className="slots">
          {ap.enabled
            ? <ActionButton action={setWebsitePosting} args={[false]} tone="danger" confirm="Turn website posting off?">Turn off</ActionButton>
            : <ActionButton action={setWebsitePosting} args={[true]} tone="primary" disabled={!ready}>Turn on website posting</ActionButton>}
          {key && <ActionButton action={runPostingNow} args={[]} tone="default">Check now</ActionButton>}
        </div>
        {eng?.lastRun ? <p className="hint">Replies &amp; stats: last run {time(eng.lastRun)}{eng.did?.length ? ` · ${eng.did.join(' · ')}` : ' · no new comments'}{eng.lastStats ? ` · stats refreshed ${time(eng.lastStats)}` : ''}{eng.errors?.length ? ` · problems: ${eng.errors.join(' · ')}` : ''}</p> : null}
        {health?.lastRun ? <p className="hint">Last check {time(health.lastRun)}{health.did?.length ? ` · ${health.did.join(' · ')}` : ' · nothing was due'}{health.errors?.length ? ` · problems: ${health.errors.join(' · ')}` : ''}</p> : null}
      </section>

      <section className="card stack">
        <div className="card-head"><h2>Full autopilot</h2><span className={`chip ${autopilotOn ? 'chip-scheduled' : 'chip-held'}`}>{s.paused ? 'Paused' : autopilotOn ? 'Running' : autopilotConfigured ? 'Needs attention' : 'Off'}</span></div>
        <p className="muted small">Start continuous video production and automatic posting together. The queue stays five days ahead and replenishes as videos post; it is not unlimited throughput. Generation still depends on the production-box service, provider quotas and configured spend limits. You must authorize each social account yourself.</p>
        {autopilotOn
          ? <p className="hint">The factory has a fresh heartbeat and the posting worker checked in {relative(health.lastRun, now)}.</p>
          : autopilotConfigured
            ? <div className="stack-sm">
              {prod.status !== 'running' && <p className="small bad-text">Video production is enabled but not running: {prod.status === 'waiting' ? 'no recent heartbeat from the factory box. Start or repair hushfloor-factory.service on the Linux production machine.' : prod.lastError || 'the factory is backing off.'} <a href="/system">Open System status</a>.</p>}
              {!postingFresh && <p className="small bad-text">Posting is enabled but the website worker has not checked in within 20 minutes ({health?.lastRun ? `last check ${relative(health.lastRun, now)}` : 'no check recorded'}). Verify the Supabase hushfloor-autopost cron job is scheduled every five minutes and calls this deployment with its authorization header. <a href="/system">Open System status</a>.</p>}
              {health?.errors?.length > 0 && <p className="small bad-text">Last posting errors: {health.errors.slice(0, 3).join(' · ')}</p>}
            </div>
          : s.paused
            ? <a className="btn btn-default" href="/settings">Resume in Settings</a>
            : <ActionButton action={startAutopilot} args={[]} tone="primary" disabled={!autopilotReady}
            title={!key ? 'Save the Composio API key first' : !gemini ? 'Save the Gemini API key on Daily videos first' : !postingReady ? 'Connect and choose an active account first' : s.paused ? 'Resume posting in Settings first' : undefined}
            confirm="Enable automatic posting to your connected account(s) and keep the production queue filled? Public posts will go out at their scheduled slots.">Start full autopilot</ActionButton>}
        {!autopilotReady && !autopilotConfigured && !s.paused && <p className="hint">To enable: save the Composio and Gemini keys, connect and select at least one active posting account, and resume posting if paused.</p>}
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
            {p === 'tiktok' && <ol className="muted small" style={{ margin: '0 0 8px 18px', lineHeight: 1.55 }}>
              <li>Press <b>Connect TikTok</b>. A Composio page opens.</li>
              <li>Press <b>Continue</b>, then sign in to TikTok and press <b>Authorize</b>. Allow every permission it lists.</li>
              <li>You land back here. Press <b>Use this account</b> on the TikTok row.</li>
              <li>Turn website posting on if it is off. From then on the 5-minute timer posts each due video. No assistant is involved.</li>
            </ol>}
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
