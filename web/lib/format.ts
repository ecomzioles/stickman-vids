// Number and size formatting. null / undefined / NaN always render as an em dash, never 0.

export const DASH = '—';

export function isNum(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n);
}

const group = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 });

export function compact(n: number | null | undefined): string {
  if (!isNum(n)) return DASH;
  const a = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  const trim = (x: number, d: number) => x.toFixed(d).replace(/\.0$/, '');
  if (a < 1000) return sign + group.format(a);
  if (a < 99_950) return sign + trim(a / 1000, 1) + 'K';
  if (a < 999_500) return sign + Math.round(a / 1000) + 'K';
  if (a < 99_950_000) return sign + trim(a / 1e6, 1) + 'M';
  return sign + Math.round(a / 1e6) + 'M';
}

export function full(n: number | null | undefined): string {
  return isNum(n) ? group.format(n) : DASH;
}

export function signed(n: number | null | undefined): string {
  if (!isNum(n)) return DASH;
  return (n > 0 ? '+' : n < 0 ? '−' : '') + compact(Math.abs(n));
}

export function pct(n: number | null | undefined, digits = 0): string {
  if (!isNum(n)) return DASH;
  return (n * 100).toFixed(digits) + '%';
}

export function duration(sec: number | null | undefined): string {
  if (!isNum(sec)) return DASH;
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function bytes(n: number | null | undefined): string {
  if (!isNum(n)) return DASH;
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}

export function plural(n: number, one: string, many = one + 's'): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function truncate(s: string | undefined | null, max: number): string {
  if (!s) return '';
  return s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s;
}
