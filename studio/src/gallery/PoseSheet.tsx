import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { Stickman, TallFigure, type Face } from '../rig/Stickman.tsx';
import { POSES, walkPose } from '../rig/rig.ts';
import { FontGate } from '../design/fonts.tsx';
import { FONT } from '../design/tokens.ts';

const FACES: Face[] = ['neutral', 'worried', 'shock', 'asleep', 'scream', 'smile', 'doppel', 'blank'];

/** Every pose and every face, for eyeballing the rig (gallery + golden tests). */
export const PoseSheet: React.FC = () => {
  const frame = useCurrentFrame();
  const names = [...Object.keys(POSES), 'walk', 'run'];
  return (
    <FontGate>
      <AbsoluteFill style={{ background: '#141B3A' }}>
        <svg width={1080} height={1920}>
          {names.map((n, i) => {
            const col = i % 4, row = Math.floor(i / 4);
            const cx = 135 + col * 270, cy = 200 + row * 330;
            const pose = n === 'walk' ? walkPose((frame / 28) % 1) : n === 'run' ? walkPose((frame / 16) % 1, true) : POSES[n];
            return (
              <g key={n}>
                <line x1={cx - 110} y1={cy + 0.46 * 260 + 6} x2={cx + 110} y2={cy + 0.46 * 260 + 6} stroke="#2B3466" strokeWidth={3} />
                <Stickman pose={pose} size={260} cx={cx} cy={cy} face="neutral" prop={n === 'standHoldPhone' ? 'phone' : 'none'} phoneGlow={1} />
                <text x={cx} y={cy + 170} textAnchor="middle" fill="#B9C1E8" fontFamily={FONT.mono} fontSize={22}>{n}</text>
              </g>
            );
          })}
          {FACES.map((f, i) => (
            <g key={f}>
              <Stickman pose={POSES.stand} size={420} cx={90 + i * 128} cy={1700} face={f} tint={f === 'doppel' ? 'red' : 'grey'} />
              <text x={90 + i * 128} y={1900} textAnchor="middle" fill="#B9C1E8" fontFamily={FONT.mono} fontSize={18}>{f}</text>
            </g>
          ))}
          <TallFigure cx={1010} cy={1500} size={600} headTurn={30} />
        </svg>
      </AbsoluteFill>
    </FontGate>
  );
};
