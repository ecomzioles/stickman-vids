// Small presentational pieces shared by server and client components (no hooks here).
import type { CSSProperties, ReactNode } from 'react';
import { compact, isNum, pct } from '@/lib/format';
import { styleOf } from '@/lib/styles';
import type { Platform, PlatformPost, StyleId } from '@/lib/types';
import { Icon, type IconName } from './Icon';

export const PLATFORM_NAME: Record<Platform, string> = { instagram: 'Instagram', youtube: 'YouTube', tiktok: 'TikTok' };
export const PLATFORM_SHORT: Record<Platform, string> = { instagram: 'IG', youtube: 'YT', tiktok: 'TT' };

export function Card({
  title,
  meta,
  children,
  className = '',
  bodyClass = 'card-b',
  footer,
  id,
}: {
  title?: ReactNode;
  meta?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClass?: string;
  footer?: ReactNode;
  id?: string;
}) {
  const headingId = id ? `${id}-h` : undefined;
  return (
    <section className={`card ${className}`} aria-labelledby={headingId} id={id}>
      {title !== undefined && (
        <header className="card-h">
          <h2 id={headingId}>{title}</h2>
          {meta !== undefined && <div className="meta">{meta}</div>}
        </header>
      )}
      <div className={bodyClass}>{children}</div>
      {footer && <footer className="card-f">{footer}</footer>}
    </section>
  );
}

export function Empty({ title, children, center }: { title: string; children?: ReactNode; center?: boolean }) {
  return (
    <div className={`empty${center ? ' center' : ''}`}>
      <strong>{title}</strong>
      {children && <div>{children}</div>}
    </div>
  );
}

export function StyleChip({ style, label }: { style: StyleId | string | null | undefined; label?: string }) {
  const s = styleOf(style);
  if (!s) return label ? <span className="style-chip" style={{ paddingLeft: 8 }}>{label}</span> : null;
  return (
    <span className="style-chip" title={`${s.name} style`}>
      <i style={{ background: s.bg, ['--sw-fg' as string]: s.fg } as CSSProperties} aria-hidden="true" />
      {label ?? s.name}
    </span>
  );
}

const STATUS_TEXT: Record<string, string> = {
  published: 'Live',
  scheduled: 'Scheduled',
  queued: 'Queued',
  failed: 'Failed',
  skipped: 'Skipped',
};

/** Per-platform status pill: dot + status or view count, optionally linking out. */
export function PlatformPill({ platform, info, views }: { platform: Platform; info: PlatformPost | undefined; views: number | null }) {
  const status = info?.status;
  if (!status) return null;
  const showViews = status === 'published';
  const content = (
    <>
      <span className={`dot ${platform}`} aria-hidden="true" />
      <span className="sr-only">{PLATFORM_NAME[platform]}:</span>
      <span aria-hidden="true">{PLATFORM_SHORT[platform]}</span>
      {showViews ? <span className="num">{compact(views)}</span> : <span>{STATUS_TEXT[status] ?? status}</span>}
      {showViews && <span className="sr-only"> views</span>}
      {info?.url && <Icon name="external" />}
    </>
  );
  const title = `${PLATFORM_NAME[platform]}: ${STATUS_TEXT[status] ?? status}${info?.error ? ` — ${info.error}` : ''}`;
  if (info?.url) {
    return (
      <a className={`pill ${status}`} href={info.url} target="_blank" rel="noopener noreferrer" title={title}>
        {content}
      </a>
    );
  }
  return (
    <span className={`pill ${status}`} title={title}>
      {content}
    </span>
  );
}

export function Delta({ value, suffix }: { value: number | null; suffix?: string }) {
  if (!isNum(value)) return null;
  const cls = Math.abs(value) < 0.005 ? 'flat' : value > 0 ? 'up' : 'down';
  const arrow = cls === 'up' ? '↑' : cls === 'down' ? '↓' : '';
  return (
    <span className={`delta ${cls}`}>
      {arrow}
      {pct(Math.abs(value))}
      {suffix && <span className="faint"> {suffix}</span>}
    </span>
  );
}

export function Badge({ tone, children, icon, live }: { tone?: 'good' | 'warn' | 'bad' | 'accent' | 'outline'; children: ReactNode; icon?: IconName; live?: boolean }) {
  return (
    <span className={`badge ${tone ?? ''}`}>
      {live ? <span className="dot live" aria-hidden="true" /> : icon ? <Icon name={icon} width={12} height={12} /> : null}
      {children}
    </span>
  );
}

export function ExtLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="ext" href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <Icon name="external" />
    </a>
  );
}

export function StatusDot({ tone }: { tone: 'good' | 'warn' | 'bad' | 'off' | 'live' }) {
  return <span className={`dot ${tone}`} aria-hidden="true" />;
}

/** Critic scores (0-10). Anything under the gate of 7 is flagged. */
export function Scores({ scores, gate = 7 }: { scores?: { hook?: number; clarity?: number; payoff?: number; pacing?: number } | null; gate?: number }) {
  const keys: ['hook' | 'clarity' | 'payoff' | 'pacing', string][] = [
    ['hook', 'H'],
    ['clarity', 'C'],
    ['payoff', 'P'],
    ['pacing', 'T'],
  ];
  if (!scores || keys.every(([k]) => !isNum(scores[k]))) return <span className="faint small">Not scored</span>;
  return (
    <span className="scores" aria-label={keys.map(([k]) => `${k} ${isNum(scores[k]) ? scores[k]!.toFixed(1) : 'none'}`).join(', ')}>
      {keys.map(([k, l]) => {
        const v = scores[k];
        return (
          <span key={k} className={isNum(v) && v < gate ? 'low' : undefined} title={`${k[0].toUpperCase()}${k.slice(1)}: ${isNum(v) ? v.toFixed(1) : 'none'}`} aria-hidden="true">
            <i>{l}</i>
            {isNum(v) ? v.toFixed(1) : '—'}
          </span>
        );
      })}
    </span>
  );
}

export function Meter({ value, max = 1, tone, label }: { value: number | null | undefined; max?: number; tone?: 'good' | 'warn' | 'bad' | 'accent'; label?: string }) {
  const pctv = isNum(value) && max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return (
    <span className={`meter ${tone ?? ''}`} role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={isNum(value) ? value : undefined} aria-label={label}>
      <span style={{ width: `${pctv * 100}%` }} />
    </span>
  );
}
