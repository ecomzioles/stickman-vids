// Inline 16px icons, 1.5px stroke. No icon font, no library.
import type { SVGProps } from 'react';

const PATHS = {
  overview: <><path d="M2.75 13.25h10.5" /><path d="M4.5 10.5V7.25M8 10.5V3.75M11.5 10.5V8.75" /></>,
  posts: <><rect x="3.75" y="2.25" width="8.5" height="11.5" rx="1.25" /><path d="m7 6.25 2.75 1.75L7 9.75z" /></>,
  stories: <><path d="M2.75 3.25h3.5c1 0 1.75.75 1.75 1.75v8.25c0-.8-.7-1.5-1.5-1.5H2.75z" /><path d="M13.25 3.25h-3.5C8.75 3.25 8 4 8 5v8.25c0-.8.7-1.5 1.5-1.5h3.75z" /></>,
  schedule: <><rect x="2.25" y="3.25" width="11.5" height="10.5" rx="1.5" /><path d="M2.25 6.75h11.5M5.25 1.75v3M10.75 1.75v3" /></>,
  activity: <path d="M1.75 8h2.5l1.75-4.5 3.5 9 1.75-4.5h3" />,
  connections: <><path d="M6.5 9.5 9.5 6.5" /><path d="M7.25 4.25 8.5 3a2.47 2.47 0 0 1 3.5 3.5l-1.25 1.25M8.75 11.75 7.5 13A2.47 2.47 0 0 1 4 9.5l1.25-1.25" /></>,
  send: <><path d="M13.75 2.25 7 9" /><path d="m13.75 2.25-4.5 11.5L7 9 2.25 6.75z" /></>,
  pause: <><path d="M5.75 3.5v9M10.25 3.5v9" /></>,
  play: <path d="M5 3.25v9.5L12.5 8z" />,
  refresh: <><path d="M13.25 8A5.25 5.25 0 1 1 11.7 4.3" /><path d="M13.25 2.5v3h-3" /></>,
  external: <><path d="M9.25 2.75h4v4" /><path d="m13.25 2.75-6 6" /><path d="M11.25 9.5v3a.75.75 0 0 1-.75.75h-7a.75.75 0 0 1-.75-.75v-7a.75.75 0 0 1 .75-.75h3" /></>,
  close: <path d="m4 4 8 8M12 4l-8 8" />,
  plus: <path d="M8 3v10M3 8h10" />,
  trash: <><path d="M2.75 4.25h10.5M6.25 4.25V2.75h3.5v1.5" /><path d="M4 4.25 4.75 13.25h6.5L12 4.25" /></>,
  sun: <><circle cx="8" cy="8" r="2.75" /><path d="M8 1.75v1.25M8 13v1.25M1.75 8H3M13 8h1.25M3.6 3.6l.9.9M11.5 11.5l.9.9M3.6 12.4l.9-.9M11.5 4.5l.9-.9" /></>,
  moon: <path d="M13.25 9.5A5.5 5.5 0 0 1 6.5 2.75a5.5 5.5 0 1 0 6.75 6.75z" />,
  system: <><rect x="2" y="2.75" width="12" height="8.5" rx="1.25" /><path d="M5.5 13.75h5M8 11.25v2.5" /></>,
  logout: <><path d="M6.25 13.25h-3a.5.5 0 0 1-.5-.5v-9.5a.5.5 0 0 1 .5-.5h3" /><path d="M10.25 11 13.25 8l-3-3M13.25 8H6.5" /></>,
  check: <path d="m3.25 8.25 3 3 6.5-6.5" />,
  alert: <><path d="M8 2.25 14.25 13H1.75z" /><path d="M8 6.5v3M8 11.25v.01" /></>,
  info: <><circle cx="8" cy="8" r="5.75" /><path d="M8 7.25v3.75M8 5v.01" /></>,
  error: <><circle cx="8" cy="8" r="5.75" /><path d="M8 5v3.5M8 10.75v.01" /></>,
  clock: <><circle cx="8" cy="8" r="5.75" /><path d="M8 4.75V8l2 1.5" /></>,
  chevronRight: <path d="m6.25 3.75 4.25 4.25-4.25 4.25" />,
  chevronDown: <path d="m4 6.25 4 4 4-4" />,
  eye: <><path d="M1.75 8S4 3.75 8 3.75 14.25 8 14.25 8 12 12.25 8 12.25 1.75 8 1.75 8z" /><circle cx="8" cy="8" r="1.75" /></>,
  heart: <path d="M8 13.25S2.25 10 2.25 6a2.95 2.95 0 0 1 5.75-1 2.95 2.95 0 0 1 5.75 1c0 4-5.75 7.25-5.75 7.25z" />,
  comment: <path d="M2.75 3.25h10.5v7.5H7l-3 2.5v-2.5H2.75z" />,
  users: <><circle cx="6" cy="5.75" r="2.25" /><path d="M2 13c.4-2.2 2-3.5 4-3.5s3.6 1.3 4 3.5" /><path d="M10.5 3.75a2.25 2.25 0 0 1 0 4.25M12 9.75c1 .5 1.75 1.6 2 3.25" /></>,
  queue: <><path d="M2.75 4h10.5M2.75 8h10.5M2.75 12h6" /></>,
  inbox: <><path d="M2.25 9.25 4 3.25h8l1.75 6v3.5a.5.5 0 0 1-.5.5H2.75a.5.5 0 0 1-.5-.5z" /><path d="M2.25 9.25H5.5l.75 1.5h3.5l.75-1.5h3.25" /></>,
  bolt: <path d="M9 1.75 3.75 9h4l-1 5.25L12.25 7h-4z" />,
  camera: <><rect x="2.25" y="2.25" width="11.5" height="11.5" rx="3" /><circle cx="8" cy="8" r="2.5" /><path d="M11.25 4.75v.01" /></>,
  video: <><rect x="1.75" y="3.75" width="12.5" height="8.5" rx="2" /><path d="m6.75 6 3 2-3 2z" /></>,
  note: <><path d="M3 2.75h7.5l2.5 2.5v8a.5.5 0 0 1-.5.5H3a.5.5 0 0 1-.5-.5V3.25a.5.5 0 0 1 .5-.5z" /><path d="M5.25 7h5.5M5.25 9.75h5.5" /></>,
  music: <><path d="M6 12V3.25l7-1.25v8.5" /><circle cx="4.5" cy="12" r="1.5" /><circle cx="11.5" cy="10.5" r="1.5" /></>,
  spark: <path d="M8 2v3M8 11v3M2 8h3M11 8h3M4.25 4.25l1.75 1.75M10 10l1.75 1.75M4.25 11.75 6 10M10 6l1.75-1.75" />,
  lock: <><rect x="3.25" y="7" width="9.5" height="6.75" rx="1.25" /><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" /></>,
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, ...rest }: { name: IconName } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 16 16"
      width={16}
      height={16}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {PATHS[name]}
    </svg>
  );
}

/** The studio mark: a door left ajar, with amber light in the gap. */
export function BrandMark({ className = 'brand-mark' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <rect x="0.5" y="0.5" width="23" height="23" rx="5.5" fill="var(--raised)" stroke="var(--line-strong)" />
      <path d="M7 19V5h10v14" fill="none" stroke="var(--text-3)" strokeWidth="1.5" strokeLinejoin="round" />
      <rect x="11.25" y="6.5" width="2" height="12.5" rx="0.6" fill="var(--accent)" />
    </svg>
  );
}
