import React from 'react';

/** Simple geometric 48x48 glyphs, inline SVG (never emoji). */
export const Icon: React.FC<{ name: string; size?: number; color?: string }> = ({ name, size = 44, color = '#fff' }) => {
  const s = { stroke: color, strokeWidth: 4.6, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const f = { fill: color };
  const g: Record<string, React.ReactNode> = {
    phone: <><rect x="14" y="4" width="20" height="40" rx="5" {...s} /><line x1="21" y1="9" x2="27" y2="9" {...s} /></>,
    door: <><rect x="12" y="4" width="24" height="40" rx="2" {...s} /><circle cx="30" cy="25" r="2.5" {...f} /></>,
    person: <><circle cx="24" cy="15" r="8" {...s} /><path d="M8 44 C8 30 40 30 40 44" {...s} /></>,
    fist: <><rect x="10" y="16" width="28" height="24" rx="7" {...s} /><path d="M14 16 v-5 a4 4 0 0 1 8 0 v5 M22 16 v-6 a4 4 0 0 1 8 0 v6 M30 16 v-5 a4 4 0 0 1 8 0 v5" {...s} /></>,
    stairs: <path d="M6 42 H16 V32 H26 V22 H36 V12 H44" {...s} />,
    elevator: <><rect x="8" y="4" width="32" height="40" rx="3" {...s} /><line x1="24" y1="10" x2="24" y2="44" {...s} /><path d="M18 18 l-3 -4 l-3 4 M30 14 l3 4 l3 -4" {...s} /></>,
    key: <><circle cx="15" cy="24" r="8" {...s} /><path d="M23 24 H43 M37 24 v6 M42 24 v5" {...s} /></>,
    light: <><path d="M16 28 a10 10 0 1 1 16 0 c-2 3 -3 5 -3 8 h-10 c0 -3 -1 -5 -3 -8z" {...s} /><line x1="19" y1="42" x2="29" y2="42" {...s} /></>,
    eye: <><path d="M4 24 C12 12 36 12 44 24 C36 36 12 36 4 24Z" {...s} /><circle cx="24" cy="24" r="5" {...f} /></>,
    car: <><path d="M4 32 V26 L10 16 H34 L42 26 V32 Z" {...s} /><circle cx="13" cy="34" r="4" {...f} /><circle cx="35" cy="34" r="4" {...f} /></>,
    mirror: <><ellipse cx="24" cy="20" rx="12" ry="16" {...s} /><line x1="24" y1="36" x2="24" y2="44" {...s} /><line x1="16" y1="44" x2="32" y2="44" {...s} /></>,
    bed: <><path d="M4 38 V14 M4 30 H44 V38 M4 22 H18 V30" {...s} /><rect x="20" y="22" width="24" height="8" rx="2" {...s} /></>,
    moon: <path d="M30 6 A18 18 0 1 0 42 32 A14 14 0 1 1 30 6Z" {...s} />,
    hand: <path d="M14 44 C8 38 8 30 8 24 V18 a3 3 0 0 1 6 0 V24 V10 a3 3 0 0 1 6 0 V22 V7 a3 3 0 0 1 6 0 V22 V10 a3 3 0 0 1 6 0 V30 C32 40 28 44 22 44Z" {...s} />,
    closet: <><rect x="8" y="4" width="32" height="40" rx="2" {...s} /><line x1="24" y1="4" x2="24" y2="44" {...s} /><circle cx="20" cy="24" r="2" {...f} /><circle cx="28" cy="24" r="2" {...f} /></>,
    run: <><circle cx="30" cy="8" r="5" {...f} /><path d="M18 18 L28 16 L32 26 L40 30 M28 16 L22 30 L12 34 M22 30 L28 36 L26 46" {...s} /></>,
    hide: <><circle cx="24" cy="18" r="7" {...s} /><path d="M10 44 C10 30 38 30 38 44" {...s} /><line x1="6" y1="28" x2="42" y2="28" {...s} /></>,
  };
  return <svg width={size} height={size} viewBox="0 0 48 48">{g[name] ?? g.person}</svg>;
};
