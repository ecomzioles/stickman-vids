import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { BrandMark } from '@/components/Icon';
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
          <BrandMark />
          <div className="brand-name">
            Night Studio
            <span>Ledger</span>
          </div>
        </div>
        <div className="stack-sm">
          <h1>Sign in</h1>
          <p className="muted">Views, the posting schedule and the controls for your automated series.</p>
        </div>
        <LoginForm next={safe} hint={hint} />
      </div>
    </main>
  );
}
