// Runtime configuration read from environment variables. Server-side only; never import from a client component.

export function liveConfig(): { url: string; anonKey: string; token: string } | null {
  const url = process.env.SUPABASE_URL?.trim();
  const token = process.env.DASHBOARD_TOKEN?.trim();
  const anonKey = process.env.SUPABASE_ANON_KEY?.trim() ?? '';
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ''), anonKey, token };
}

/** Demo mode: no database configured, data comes from lib/demo.json and writes stay in memory. */
export function isDemo(): boolean {
  return liveConfig() === null;
}

export function controlUrl(): string | null {
  const u = process.env.CONTROL_URL?.trim();
  if (!u) return null;
  try {
    const parsed = new URL(u);
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}
