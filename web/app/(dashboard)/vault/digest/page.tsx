import type { Metadata } from 'next';
import Link from 'next/link';
import { PrintButton } from '@/components/PrintButton';
import { Empty, StyleChip } from '@/components/ui';
import { loadAll } from '@/lib/db';
import { settingsOf, slotsOf } from '@/lib/derive';
import { styleOf } from '@/lib/styles';
import { DURATION, date, dayKey, londonParts, londonToUtc, shortDate, time } from '@/lib/time';
import { statusOf, vaultRows } from '@/lib/vault';

export const metadata: Metadata = { title: 'Two-week arc map' };

export default async function DigestPage() {
  const { data, fetchedAt: now } = await loadAll();
  const slots = slotsOf(settingsOf(data));
  const today = londonParts(now);
  const days = Array.from({ length: 14 }, (_, i) => {
    const noon = londonToUtc(today.year, today.month, today.day, 12, 0) + i * DURATION.DAY;
    return { key: dayKey(noon), noon };
  });
  const end = days[13].noon + DURATION.DAY;
  const rows = vaultRows(data).filter((r) => r.at && r.at >= days[0].noon - 12 * DURATION.HOUR && r.at < end && r.v.status !== 'failed');
  const byDay = new Map<string, typeof rows>();
  for (const r of rows) byDay.set(dayKey(r.at!), [...(byDay.get(dayKey(r.at!)) ?? []), r].sort((a, b) => a.at! - b.at!));
  const arcs = Array.from(new Set(rows.map((r) => r.v.arcTag ?? 'Untitled')));
  const totalSlots = 14 * slots.length;

  return (
    <div className="stack digest">
      <div className="page-head">
        <div className="stack-sm" style={{ gap: 4 }}>
          <span className="brand-word print-only">HUSHFLOOR</span>
          <h2 style={{ fontSize: 'var(--fs-xl)' }}>
            Two-week arc map, {date(days[0].noon)} to {date(days[13].noon)}
          </h2>
          <p>
            {rows.length} of {totalSlots} slots have a story. Printed {date(now)} {time(now)} UK. Spoiler-free: titles and arcs only.
          </p>
        </div>
        <div className="right no-print">
          <Link href="/vault" className="btn btn-ghost">
            Back to the vault
          </Link>
          <PrintButton />
        </div>
      </div>

      {!rows.length ? (
        <Empty title="Nothing scheduled in the next two weeks">Stories appear here as the studio writes them.</Empty>
      ) : (
        <>
          <section className="card arc-map-card" aria-label="Arc map">
            <div className="arc-map" style={{ gridTemplateColumns: `minmax(120px, 160px) repeat(14, minmax(0, 1fr))` }}>
              <span />
              {days.map((d) => {
                const p = londonParts(d.noon);
                return (
                  <span key={d.key} className={`am-day${p.weekday === 0 || p.weekday === 6 ? ' we' : ''}`}>
                    <b>{['S', 'M', 'T', 'W', 'T', 'F', 'S'][p.weekday]}</b>
                    <span>{p.day}</span>
                  </span>
                );
              })}
              {arcs.map((a) => (
                <div key={a} style={{ display: 'contents' }}>
                  <span className="am-arc tag">{a}</span>
                  {days.map((d) => {
                    const items = (byDay.get(d.key) ?? []).filter((r) => (r.v.arcTag ?? 'Untitled') === a);
                    return (
                      <span key={d.key} className="am-cell">
                        {items.map((r) => {
                          const s = styleOf(r.v.style);
                          return (
                            <span key={r.id} className="am-ep" style={{ background: s?.bg ?? 'var(--active)', color: s?.fg ?? 'var(--text)' }} title={`${a} part ${r.v.part ?? ''} at ${time(r.at)}`}>
                              {r.v.part ?? '•'}
                            </span>
                          );
                        })}
                      </span>
                    );
                  })}
                </div>
              ))}
            </div>
          </section>

          <section className="digest-days" aria-label="Day by day">
            {days.map((d) => {
              const items = byDay.get(d.key) ?? [];
              return (
                <div key={d.key} className="dd">
                  <div className="dd-h">
                    <b>{date(d.noon)}</b>
                    <span className="faint small">{shortDate(d.noon)}</span>
                  </div>
                  {slots.map((s) => {
                    const r = items.find((x) => time(x.at) === s);
                    return (
                      <div key={s} className="dd-slot">
                        <span className="mono">{s}</span>
                        {r ? (
                          <span className="stack-sm" style={{ gap: 2, minWidth: 0 }}>
                            <span className="row-wrap" style={{ gap: 6 }}>
                              <span className="tag">
                                {r.v.arcTag}
                                {r.v.part ? ` · ${r.v.part}` : ''}
                              </span>
                              <StyleChip style={r.v.style} />
                              <span className="faint small">{statusOf(r.v).label}</span>
                            </span>
                            <span className="small">{r.v.title}</span>
                          </span>
                        ) : (
                          <span className="faint small">Not written yet</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </section>
        </>
      )}
    </div>
  );
}
