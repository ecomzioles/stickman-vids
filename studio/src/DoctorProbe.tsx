import React from 'react';
import { AbsoluteFill } from 'remotion';
import { FontGate } from './design/fonts.tsx';

export const DoctorProbe: React.FC = () => (
  <FontGate>
    <AbsoluteFill style={{ background: '#0B1026', color: '#fff', padding: 60, gap: 30, display: 'flex', flexDirection: 'column' }}>
      <div id="m" style={{ fontFamily: 'Montserrat', fontWeight: 900, fontSize: 80 }}>MONTSERRAT</div>
      <div id="b" style={{ fontFamily: 'Bebas Neue', fontSize: 80 }}>BEBAS NEUE</div>
      <div id="p" style={{ fontFamily: 'IBM Plex Mono', fontWeight: 600, fontSize: 60 }}>2:14 AM</div>
      <svg width="400" height="200"><filter id="bl"><feGaussianBlur stdDeviation="8" /></filter><circle cx="100" cy="100" r="60" fill="#F2A33C" filter="url(#bl)" /><rect x="220" y="40" width="120" height="120" fill="#E0463C" /></svg>
    </AbsoluteFill>
  </FontGate>
);
