import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { SESSION_COOKIE, verifySessionToken } from '@/lib/auth';
import { isDemo } from '@/lib/config';
import { LoginForm } from './LoginForm';

export const metadata: Metadata = { title: 'Sign in' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const jar = await cookies();
  const safe = typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') ? next : '/';
  if (await verifySessionToken(jar.get(SESSION_COOKIE)?.value)) redirect(safe);
  const hint = isDemo() && !process.env.DASHBOARD_PASSWORD ? 'Demo mode: the password is “demo”.' : null;
  return (
    <main className="login">
      <div className="login-card">
        <div className="brand">
          <span className="brand-word">HUSHFLOOR</span>
          <span className="brand-tag">Rules after midnight.</span>
        </div>
        <div className="stack-sm">
          <h1>Sign in</h1>
          <p className="muted">The studio dashboard: stories, schedule, views and controls.</p>
        </div>
        <LoginForm next={safe} hint={hint} />
      </div>
    </main>
  );
}
