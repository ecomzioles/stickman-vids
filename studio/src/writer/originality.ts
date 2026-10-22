// src/writer/originality.ts -- the premise ledger (series/originality.json) and similarity checks (V2 §5.1).
// Embeddings are not available offline, so similarity is the documented fallback: normalised character
// 5-gram Jaccard, per field. Threshold 0.80 on narration, rule texts, title and hook.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import type { StyleKit } from '../design/kit.ts';

export const SIMILARITY_THRESHOLD = 0.8;

export interface LedgerEntry {
  episodeId: string; arcTag: string; part: number; at: number;
  premise: string; entity: string; rules: string[]; locations: string[]; title: string; hook: string; hookPattern: string;
  narration: string; kit: StyleKit;
}
export interface Ledger { version: 1; entries: LedgerEntry[] }

export const normText = (t: string) => t.toLowerCase().replace(/\{[^}]*\}/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

export function shingles(t: string, n = 5): Set<string> {
  const s = normText(t), out = new Set<string>();
  if (s.length <= n) { if (s) out.add(s); return out; }
  for (let i = 0; i + n <= s.length; i++) out.add(s.slice(i, i + n));
  return out;
}

export function jaccard(a: string, b: string, n = 5): number {
  const A = shingles(a, n), B = shingles(b, n);
  if (!A.size && !B.size) return 0;
  let inter = 0; for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter);
}

export type Field = 'narration' | 'rules' | 'title' | 'hook';
export interface SimilarityHit { field: Field; against: string; score: number }

/** Compare a candidate with every ledger entry. Within the same arc, restated rules are expected, so the rules
 *  field is only compared across arcs; narration, title and hook must always differ. */
export function similarity(c: Pick<LedgerEntry, 'arcTag' | 'narration' | 'rules' | 'title' | 'hook'>, ledger: Ledger): { max: number; hits: SimilarityHit[]; worst?: SimilarityHit } {
  const hits: SimilarityHit[] = [];
  for (const e of ledger.entries) {
    const fields: [Field, string, string][] = [['narration', c.narration, e.narration], ['title', c.title, e.title], ['hook', c.hook, e.hook]];
    if (e.arcTag !== c.arcTag) fields.push(['rules', c.rules.join(' | '), e.rules.join(' | ')]);
    for (const [field, a, b] of fields) hits.push({ field, against: e.episodeId, score: +jaccard(a, b).toFixed(4) });
  }
  const worst = hits.reduce<SimilarityHit | undefined>((m, h) => (!m || h.score > m.score ? h : m), undefined);
  return { max: worst?.score ?? 0, hits: hits.filter(h => h.score >= SIMILARITY_THRESHOLD), worst };
}

export function loadLedger(file: string): Ledger {
  if (!existsSync(file)) return { version: 1, entries: [] };
  return JSON.parse(readFileSync(file, 'utf8')) as Ledger;
}

export function saveLedger(file: string, l: Ledger) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(l, null, 2) + '\n');
}

export function addToLedger(l: Ledger, e: LedgerEntry): Ledger {
  return { version: 1, entries: [e, ...l.entries.filter(x => x.episodeId !== e.episodeId)] };
}

/** Pairwise similarity matrix (max over fields) for the dashboard heatmap. */
export function similarityMatrix(entries: LedgerEntry[]): { ids: string[]; matrix: number[][] } {
  const ids = entries.map(e => e.episodeId);
  const matrix = entries.map((a, i) => entries.map((b, j) => {
    if (i === j) return 1;
    const s = [jaccard(a.narration, b.narration), jaccard(a.title, b.title), jaccard(a.hook, b.hook)];
    if (a.arcTag !== b.arcTag) s.push(jaccard(a.rules.join(' | '), b.rules.join(' | ')));
    return +Math.max(...s).toFixed(3);
  }));
  return { ids, matrix };
}

/** 0-100: how repetitive the recent catalogue is (mean of each episode's highest similarity to an earlier one,
 *  plus a penalty for repeated kit parts), shown in the Originality & Policy Guard. */
export function repetitiveness(entries: LedgerEntry[]): number {
  if (entries.length < 2) return 0;
  const recent = entries.slice(0, 12);
  const { matrix } = similarityMatrix(recent);
  let simSum = 0, kitSum = 0;
  for (let i = 0; i < recent.length - 1; i++) {
    simSum += Math.max(...matrix[i].filter((_, j) => j > i));
    const a = recent[i].kit, b = recent[i + 1].kit;
    const keys = Object.keys(a) as (keyof StyleKit)[];
    kitSum += keys.filter(k => a[k] === b[k]).length / keys.length;
  }
  const n = recent.length - 1;
  return Math.round(Math.min(100, (simSum / n) * 70 + (kitSum / n) * 30));
}
