// Session cookies signed with HMAC-SHA256 through Web Crypto, so the same code runs in middleware (edge) and in Node.
import { isDemo } from './config';

export const SESSION_COOKIE = 'ns_session';
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days, in seconds
const DEMO_SECRET = 'night-studio-demo-session-secret-not-for-production';

const enc = new TextEncoder();

function sessionSecret(): string | null {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 16) return s;
  return isDemo() ? DEMO_SECRET : null;
}

/** The password that unlocks the dashboard. In demo mode without DASHBOARD_PASSWORD it is "demo". */
export function expectedPassword(): string | null {
  const p = process.env.DASHBOARD_PASSWORD;
  if (p) return p;
  return isDemo() ? 'demo' : null;
}

export function authConfigured(): boolean {
  return expectedPassword() !== null && sessionSecret() !== null;
}

function b64url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function hmac(secret: string, msg: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', key, enc.encode(msg)));
}

async function sha256(msg: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(msg)));
}

function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/** Constant-time string comparison: both sides are hashed first, so length leaks nothing either. */
export async function safeEqual(a: string, b: string): Promise<boolean> {
  const [ha, hb] = await Promise.all([sha256(a), sha256(b)]);
  return equalBytes(ha, hb);
}

export async function createSessionToken(now = Date.now()): Promise<string | null> {
  const secret = sessionSecret();
  if (!secret) return null;
  const exp = Math.floor(now / 1000) + SESSION_MAX_AGE;
  return `${exp}.${await hmac(secret, `ns1.${exp}`)}`;
}

export async function verifySessionToken(token: string | undefined | null, now = Date.now()): Promise<boolean> {
  if (!token) return false;
  const secret = sessionSecret();
  if (!secret) return false;
  const dot = token.indexOf('.');
  if (dot < 1) return false;
  const expStr = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!/^\d{9,12}$/.test(expStr)) return false;
  const exp = Number(expStr);
  if (exp * 1000 <= now) return false;
  const expected = await hmac(secret, `ns1.${exp}`);
  return safeEqual(sig, expected);
}

export async function checkPassword(input: string): Promise<boolean> {
  const expected = expectedPassword();
  if (!expected || !sessionSecret()) return false;
  return safeEqual(input, expected);
}
