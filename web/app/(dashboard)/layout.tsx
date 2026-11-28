import Link from 'next/link';
import { AutoRefresh } from '@/components/AutoRefresh';
import { TopNav } from '@/components/TopNav';
import { Toaster } from '@/components/Toaster';
import { CommandPalette } from '@/components/CommandPalette';
import { Countdown } from '@/components/Clock';
import { logout } from '@/app/actions';
import { loadAll } from '@/lib/db';
import { comments, openRequests, production, settings, upcoming } from '@/lib/model';

export const dynamic = 'force-dynamic';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { data, fetchedAt, demo, error } = await loadAll();
  const s = settings(data);
  const queued = openRequests(data).length;
  const alerts = ((data.health.find((d) => d.id === 'alerts')?.data as any)?.alerts ?? []) as string[];
  const nextUp = upcoming(data).find((v) => v.status === 'scheduled' && (v.slotAt ?? 0) > fetchedAt);
  const unanswered = comments(data).filter((c) => !c.self && !c.reply && !c.pendingReply).length;
  const prod = production(data, fetchedAt);
  const queuedVideos = upcoming(data).filter((v) => v.status === 'scheduled').length;
  return (
    <div className="app">
      <header className="top">
        <div className="top-row">
          <Link href="/" className="brand">HUSHFLOOR</Link>
          <span className={`status ${s.paused ? 'warn' : 'ok'}`}>
            <span className="dot" aria-hidden />
            {s.paused ? 'Paused' : 'Posting on schedule'}
          </span>
          {nextUp?.slotAt ? <span className="ticker" title="Next post"><span className="faint">Next</span><b>{nextUp.title}</b><span className="t"><Countdown to={nextUp.slotAt} prefix="" /></span></span> : null}
          <span className="spacer" />
          <CommandPalette paused={s.paused} />
          <AutoRefresh fetchedAt={fetchedAt} interval={30_000} />
          <form action={logout}><button className="btn btn-quiet">Sign out</button></form>
        </div>
        <TopNav badges={{ '/upcoming': upcoming(data).length, '/comments': unanswered, '/activity': queued }} />
        <div className="strip">
          <span>Queue <b>{queuedVideos}</b></span>
          <span>Factory <b>{prod.status}</b></span>
          <span>Buffer <b>{prod.buffer ?? '—'}{prod.bufferTarget ? `/${prod.bufferTarget}` : ''}</b> · {prod.bufferDays}d</span>
          <span>Last made <b>{prod.lastEpisode || '—'}</b></span>
          {prod.lastError ? <span>Error <b>{prod.lastError}</b></span> : null}
        </div>
      </header>
      {demo && <div className="banner">Demo data. Connect Supabase to see the live studio.</div>}
      {!demo && alerts.length > 0 && <div className="banner bad">Needs attention: {alerts.join(' · ')}</div>}
      {error && <div className="banner bad">Could not read the studio database: {error}</div>}
      <main id="content" className="main">{children}</main>
      <Toaster />
    </div>
  );
}
