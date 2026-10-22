import type { Metadata } from 'next';
import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { Card, Empty } from '@/components/ui';
import { loadAll } from '@/lib/db';
import { logEntries } from '@/lib/derive';
import { dayKey, dayLabel, relative, time } from '@/lib/time';

export const metadata: Metadata = { title: 'Activity' };

const LEVELS = ['all', 'info', 'warn', 'error'] as const;
type Level = (typeof LEVELS)[number];
const LABEL: Record<Level, string> = { all: 'All', info: 'Info', warn: 'Warnings', error: 'Errors' };

export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ level?: string }> }) {
  const { level: raw } = await searchParams;
  const level: Level = (LEVELS as readonly string[]).includes(raw ?? '') ? (raw as Level) : 'all';
  const { data, fetchedAt: now } = await loadAll();
  const all = logEntries(data);
  const counts = { all: all.length, info: 0, warn: 0, error: 0 } as Record<Level, number>;
  for (const e of all) counts[(e.level ?? 'info') as Level] = (counts[(e.level ?? 'info') as Level] ?? 0) + 1;
  const list = level === 'all' ? all : all.filter((e) => (e.level ?? 'info') === level);

  const groups: { key: string; label: string; items: typeof list }[] = [];
  for (const e of list) {
    const k = e.ts ? dayKey(e.ts) : 'unknown';
    let g = groups.at(-1);
    if (!g || g.key !== k) {
      g = { key: k, label: e.ts ? dayLabel(e.ts, now) : 'Undated', items: [] };
      groups.push(g);
    }
    g.items.push(e);
  }

  return (
    <Card
      title="Studio log"
      meta={
        <nav className="seg" aria-label="Filter by level">
          {LEVELS.map((l) => (
            <Link key={l} href={l === 'all' ? '/activity' : `/activity?level=${l}`} aria-current={level === l ? 'true' : undefined} scroll={false}>
              {l === 'warn' && <span className="dot warn" style={{ width: 6, height: 6 }} aria-hidden="true" />}
              {l === 'error' && <span className="dot bad" style={{ width: 6, height: 6 }} aria-hidden="true" />}
              {LABEL[l]}
              <span className="mono faint" style={{ fontSize: 11 }}>{counts[l] ?? 0}</span>
            </Link>
          ))}
        </nav>
      }
      bodyClass="flush"
    >
      {!list.length ? (
        <Empty title={all.length ? 'Nothing at this level' : 'Nothing logged yet'}>
          {all.length ? 'Good news: try another filter.' : 'Each run writes what it did here: rendering, posting, syncs and anything that went wrong.'}
        </Empty>
      ) : (
        groups.map((g) => (
          <section key={g.key} aria-label={g.label}>
            <h3 className="log-day">{g.label}</h3>
            <ol>
              {g.items.map((e) => {
                const lv = e.level === 'error' || e.level === 'warn' ? e.level : 'info';
                return (
                  <li key={e.id} className={`log-row ${lv}`}>
                    <span className="t">{time(e.ts)}</span>
                    <span className="lv" title={lv}>
                      <Icon name={lv === 'error' ? 'error' : lv === 'warn' ? 'alert' : 'info'} />
                      <span className="sr-only">{lv}</span>
                    </span>
                    <span className="m">{e.msg}</span>
                    <span className="rel">{relative(e.ts, now)}</span>
                  </li>
                );
              })}
            </ol>
          </section>
        ))
      )}
    </Card>
  );
}
