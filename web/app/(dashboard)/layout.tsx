import Link from 'next/link';
import { AutoRefresh } from '@/components/AutoRefresh';
import { TopNav } from '@/components/TopNav';
import { Toaster } from '@/components/Toaster';
import { logout } from '@/app/actions';
import { loadAll } from '@/lib/db';
import { comments, openRequests, settings, upcoming } from '@/lib/model';

export const dynamic = 'force-dynamic';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { data, fetchedAt, demo, error } = await loadAll();
  const s = settings(data);
  const queued = openRequests(data).length;
  const alerts = ((data.health.find((d) => d.id === 'alerts')?.data as any)?.alerts ?? []) as string[];
  const unanswered = comments(data).filter((c) => !c.reply && !c.pendingReply).length;
  return (
    <div className="app">
      <header className="top">
        <div className="top-row">
          <Link href="/" className="brand">HUSHFLOOR</Link>
          <span className={`status ${s.paused ? 'warn' : 'ok'}`}>
            <span className="dot" aria-hidden />
            {s.paused ? 'Paused' : 'Posting on schedule'}
          </span>
          <span className="spacer" />
          <AutoRefresh fetchedAt={fetchedAt} interval={30_000} />
          <form action={logout}><button className="btn btn-quiet">Sign out</button></form>
        </div>
        <TopNav badges={{ '/upcoming': upcoming(data).length, '/comments': unanswered, '/activity': queued }} />
      </header>
      {demo && <div className="banner">Demo data. Connect Supabase to see the live studio.</div>}
      {!demo && alerts.length > 0 && <div className="banner bad">Needs attention: {alerts.join(' · ')}</div>}
      {error && <div className="banner bad">Could not read the studio database: {error}</div>}
      <main id="content" className="main">{children}</main>
      <Toaster />
    </div>
  );
}
