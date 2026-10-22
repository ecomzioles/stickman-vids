import React from 'react';
import { C, FONT } from '../design/tokens.ts';

/** Original top-down night-vision photo of a sleeper in bed. `cold` = same framing, blue-grey, sleeper gone. */
export const PhotoArt: React.FC<{ w: number; h: number; cold?: boolean; tag?: string; id: string; tagSize?: number; portrait?: boolean }> = ({ w, h, cold, tag, id, tagSize = 28, portrait }) => {
  const bg = cold ? C.coldInk : C.nvGreenDark;
  const fg = cold ? C.coldBlue : C.nvGreen;
  const line = cold ? '#46506C' : '#1F6B40';
  return (
    <svg width={w} height={h} viewBox={portrait ? '0 -80 300 533' : '0 0 300 360'} preserveAspectRatio="xMidYMid slice" style={{ display: 'block' }}>
      <defs>
        <radialGradient id={`${id}-v`} cx="0.5" cy="0.5" r="0.7"><stop offset="0.55" stopColor="#000" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity="0.7" /></radialGradient>
        <pattern id={`${id}-sl`} width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="1" fill="#000" opacity="0.08" /></pattern>
      </defs>
      <rect x="-50" y="-120" width="400" height="640" fill={bg} />
      <rect x="226" y="24" width="56" height="56" rx="6" fill={fg} opacity="0.35" />
      <rect x="40" y="40" width="200" height="290" rx="22" fill={fg} opacity={cold ? 0.45 : 0.6} />
      <rect x="62" y="54" width="156" height="54" rx="18" fill={fg} opacity={cold ? 0.55 : 0.85} />
      {!cold && <>
        <circle cx="140" cy="90" r="26" fill={fg} />
        <path d="M128 90 q5 4 10 0 M146 90 q5 4 10 0" stroke={line} strokeWidth="2.4" fill="none" strokeLinecap="round" />
        <line x1="210" y1="150" x2="250" y2="210" stroke={fg} strokeWidth="12" strokeLinecap="round" />
      </>}
      {cold && <ellipse cx="140" cy="92" rx="24" ry="19" fill="#0E1322" opacity="0.8" />}
      <path d="M50 160 Q140 140 230 170 M50 210 Q140 190 230 220 M50 260 Q140 240 230 270" stroke={line} strokeWidth="4" fill="none" />
      <rect x="-50" y="-120" width="400" height="640" fill={`url(#${id}-sl)`} />
      <rect x="-50" y="-120" width="400" height="640" fill={`url(#${id}-v)`} />
      {tag && <text x="288" y="20" textAnchor="end" fontFamily={FONT.mono} fontWeight={500} fontSize={tagSize / 3.6} fill={cold ? '#C3CBE0' : C.nvText}>{tag}</text>}
    </svg>
  );
};
