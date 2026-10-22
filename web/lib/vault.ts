import { isNum } from './format';
import { toMs } from './time';
import type { Collections, VaultItem, VaultStatus } from './types';

export interface VaultRow {
  id: string;
  v: VaultItem;
  at: number | null;
}

export const VAULT_STATUS: Record<VaultStatus, { label: string; tone: '' | 'good' | 'warn' | 'bad' | 'accent' }> = {
  draft: { label: 'Draft', tone: '' },
  ready: { label: 'Ready', tone: 'good' },
  scheduled: { label: 'Scheduled', tone: 'accent' },
  held: { label: 'Held', tone: 'warn' },
  publishing: { label: 'Publishing', tone: 'accent' },
  published: { label: 'Published', tone: '' },
  failed: { label: 'Failed gates', tone: 'bad' },
  reserve: { label: 'Reserve', tone: '' },
};

export function statusOf(v: VaultItem) {
  return VAULT_STATUS[(v.status ?? 'draft') as VaultStatus] ?? VAULT_STATUS.draft;
}

export function vaultRows(c: Collections): VaultRow[] {
  return c.vault.map((d) => ({ id: d.id, v: d.data, at: toMs(d.data.slotAt) }));
}

export function isUpcoming(r: VaultRow, now: number): boolean {
  const st = r.v.status;
  if (st === 'published') return false;
  if (st === 'reserve' || st === 'failed') return false;
  return r.at === null || r.at > now - 60 * 60_000;
}

export function upcomingSorted(rows: VaultRow[], now: number): VaultRow[] {
  return rows.filter((r) => isUpcoming(r, now)).sort((a, b) => (a.at ?? Infinity) - (b.at ?? Infinity));
}

export function avgScore(v: VaultItem): number | null {
  const s = v.scores;
  if (!s) return null;
  const vals = [s.hook, s.clarity, s.payoff, s.pacing].filter(isNum);
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
}

export function criticIssues(v: VaultItem): number {
  const c = v.critic;
  if (!c) return 0;
  return (c.plotHoles?.length ?? 0) + (c.unpaidSetups?.length ?? 0) + (c.unmotivatedActions?.length ?? 0) + (c.canonConflicts?.length ?? 0);
}

export function narrationOf(v: VaultItem): string {
  return (v.script ?? []).map((s) => s.text ?? '').filter(Boolean).join('\n');
}

export function mmss(sec: number | null | undefined): string {
  if (!isNum(sec)) return '—';
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
