import React from 'react';
import { Composition, registerRoot } from 'remotion';
import { NightViz } from './NightViz.tsx';
import { vizDefaults, type VizProps } from './types.ts';

const FPS = 24;

const Viz: React.FC<Record<string, unknown>> = (props) => <NightViz {...(props as unknown as VizProps)} />;

const Root: React.FC = () => (
  <Composition
    id="NightViz"
    component={Viz}
    fps={FPS}
    width={1080}
    height={1920}
    durationInFrames={FPS * 8}
    defaultProps={vizDefaults}
    calculateMetadata={({ props }) => {
      const p = props as unknown as VizProps;
      const duration = Math.max(2, Number(p.duration) || 8);
      return { durationInFrames: Math.max(FPS * 2, Math.round(duration * FPS)), fps: FPS, width: 1080, height: 1920 };
    }}
  />
);

registerRoot(Root);
