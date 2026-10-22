'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { SESSION_COOKIE, SESSION_MAX_AGE, authConfigured, checkPassword, createSessionToken } from '@/lib/auth';

export interface LoginState {
  error: string | null;
}

// Small in-memory brake on guessing. Per instance only, but enough to slow a script down.
const attempts = new Map<string, { n: number; until: number }>();

function safeNext(v: FormDataEntryValue | null): string {
  const s = typeof v === 'string' ? v : '';
  return s.startsWith('/') && !s.startsWith('//') && !s.startsWith('/\\') && !s.startsWith('/login') ? s : '/';
}

export async function login(_prev: LoginState, form: FormData): Promise<LoginState> {
  if (!authConfigured()) return { error: 'Sign-in is not set up. Add DASHBOARD_PASSWORD and SESSION_SECRET to the environment.' };
  const h = await headers();
  const ip = (h.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'local';
  const now = Date.now();
  const a = attempts.get(ip);
  if (a && a.until > now) {
    return { error: `Too many attempts. Try again in ${Math.ceil((a.until - now) / 1000)} s.` };
  }
  const password = form.get('password');
  if (typeof password !== 'string' || !password || password.length > 512 || !(await checkPassword(password))) {
    const n = (a?.n ?? 0) + 1;
    attempts.set(ip, { n, until: n >= 5 ? now + Math.min(300, 2 ** (n - 4) * 15) * 1000 : 0 });
    await new Promise((r) => setTimeout(r, 400));
    return { error: 'That password is not right.' };
  }
  attempts.delete(ip);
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
