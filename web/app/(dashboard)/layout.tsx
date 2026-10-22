import { AutoRefresh } from '@/components/AutoRefresh';
import { LiveClock } from '@/components/Clock';
import { PauseButton, PostNowButton } from '@/components/Controls';
import { ErrorBanner } from '@/components/ErrorBanner';
import { BrandMark, Icon } from '@/components/Icon';
import { PageTitle, SidebarNav, TabBar } from '@/components/Nav';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Toaster } from '@/components/Toaster';
import { logout } from '@/app/actions';
import { controlUrl } from '@/lib/config';
import { loadAll } from '@/lib/db';
import { pendingRequests, settingsOf, studioState } from '@/lib/derive';
import { relative, time } from '@/lib/time';

export const dynamic = 'force-dynamic';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { data, fetchedAt, demo, error } = await loadAll();
  const now = fetchedAt;
  const settings = settingsOf(data);
  const state = studioState(data, now);
  const pending = state.pendingRequest;
  const pendingSince = pending?.data.createdAt ? `${relative(pending.data.createdAt, now)}, ${time(pending.data.createdAt)}` : null;
  const counts = { '/schedule': pendingRequests(data).length + data.ytqueue.length };

  const statusTone = state.kind === 'paused' ? 'warn' : state.kind === 'running' ? 'live' : state.kind === 'idle' ? 'off' : 'good';
  const statusText =
    state.kind === 'running' && state.runningSince
      ? `Running since ${time(state.runningSince)}`
      : state.kind === 'paused'
        ? 'Paused'
        : state.kind === 'requested'
          ? 'Video requested'
          : state.kind === 'idle'
            ? 'No posting times'
            : 'On schedule';

  return (
    <div className="shell">
      <a className="skip-link" href="#content">
        Skip to content
      </a>
      <aside className="sidebar" aria-label="Sidebar">
        <div className="brand">
          <BrandMark />
          <div className="brand-name">
            Night Studio
            <span>Ledger</span>
          </div>
        </div>
        <SidebarNav counts={counts} />
        <div className="sidebar-foot">
          <div className="side-status">
            <div className="row">
              <span className={`dot ${statusTone}`} aria-hidden="true" />
              <span>{statusText}</span>
            </div>
            <LiveClock />
          </div>
          <div className="side-actions">
            <ThemeToggle />
            <form action={logout}>
              <button type="submit" className="btn btn-ghost btn-sm">
                <Icon name="logout" />
                Sign out
              </button>
            </form>
          </div>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <div className="topbar-title">
            <BrandMark />
            <PageTitle />
            {demo && (
              <span className="badge accent" title="No database configured. Showing sample data; changes are kept in memory only.">
                Demo data
              </span>
            )}
          </div>
          <div className="topbar-actions">
            <AutoRefresh fetchedAt={fetchedAt} />
            <PauseButton paused={!!settings.paused} />
            <PostNowButton controlUrl={controlUrl()} pendingSince={pendingSince} />
            <span className="mobile-only-theme">
              <ThemeToggle />
            </span>
          </div>
        </header>
        <main id="content" className="page">
          {error && <ErrorBanner message={error} />}
          {settings.paused && !error && (
            <div className="banner warn">
              <Icon name="pause" />
              <div className="body">
                <strong>Automation is paused.</strong> <span className="muted">No videos will be made at the posting times until you resume. Post now still works.</span>
              </div>
            </div>
          )}
          {children}
        </main>
      </div>
      <TabBar />
      <Toaster />
    </div>
  );
}
