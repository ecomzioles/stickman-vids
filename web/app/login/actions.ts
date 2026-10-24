'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { callRpcPlain } from '@/lib/db';
import { SESSION_COOKIE, SESSION_MAX_AGE, authConfigured, checkPassword, createSessionToken } from '@/lib/auth';

export interface LoginState {
  error: string | null;
}

// Rate limit: 5 failed attempts per 10 minutes per IP. Kept in memory, so it is per server instance:
// enough to stop casual guessing of a short password, not a substitute for a long one.
const WINDOW_MS = 10 * 60 * 1000;
const MAX_FAILS = 5;
const failures = new Map<string, number[]>();

function recentFailures(ip: string, now: number): number[] {
  const list = (failures.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (list.length) failures.set(ip, list);
  else failures.delete(ip);
  return list;
}

function safeNext(v: FormDataEntryValue | null): string {
  const s = typeof v === 'string' ? v : '';
  return s.startsWith('/') && !s.startsWith('//') && !s.startsWith('/\\') && !s.startsWith('/login') ? s : '/';
}

export async function login(_prev: LoginState, form: FormData): Promise<LoginState> {
  if (!authConfigured()) return { error: 'Sign-in is not set up. Add DASHBOARD_PASSWORD and SESSION_SECRET to the environment.' };
  const h = await headers();
  const ip = (h.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'local';
  const now = Date.now();
  // shared limit in the database (every server instance sees it): 5 per IP per 15 min, 20 overall per hour
  try {
    const wait = await callRpcPlain<number>('night_login_gate', { p_ip: ip });
    if (wait && wait > 0) { const m = Math.ceil(wait / 60); return { error: `Too many attempts. Try again in ${m} minute${m === 1 ? '' : 's'}.` }; }
  } catch { /* database unreachable: fall back to the in-memory limit */ }
  const recent = recentFailures(ip, now);
  if (recent.length >= MAX_FAILS) {
    const wait = Math.ceil((recent[0] + WINDOW_MS - now) / 60000);
    return { error: `Too many attempts. Try again in ${wait} minute${wait === 1 ? '' : 's'}.` };
  }
  const password = form.get('password');
  if (typeof password !== 'string' || !password || password.length > 512 || !(await checkPassword(password))) {
    recent.push(now);
    failures.set(ip, recent);
    await callRpcPlain('night_login_failed', { p_ip: ip }).catch(() => undefined);
    await new Promise((r) => setTimeout(r, 400));
    const left = MAX_FAILS - recent.length;
    return { error: left > 0 ? `That password is not right. ${left} attempt${left === 1 ? '' : 's'} left.` : 'Too many attempts. Try again in 10 minutes.' };
  }
  failures.delete(ip);
  const token = await createSessionToken();
  if (!token) return { error: 'Sign-in is not set up. Add SESSION_SECRET to the environment.' };
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE,
  });
  redirect(safeNext(form.get('next')));
}
