import React from 'react';
import { Composition, type CalculateMetadataFunction } from 'remotion';
import { Episode, type EpisodeProps } from './Episode.tsx';
import { DoctorProbe } from './DoctorProbe.tsx';
import { PoseSheet } from './gallery/PoseSheet.tsx';
import { GALLERY_EPISODE, placeholderTimeline } from './gallery/galleryEpisode.ts';
import { AutoVid, calculateAutoVidMetadata, DEMO_EPISODE } from './autovid/index.ts';

const calc: CalculateMetadataFunction<EpisodeProps> = ({ props }) => ({ durationInFrames: Math.max(1, props.timeline.totalFrames), fps: props.timeline.fps, width: props.timeline.width, height: props.timeline.height });

export const Root: React.FC = () => {
  const gallery = placeholderTimeline(GALLERY_EPISODE);
  return (
    <>
      <Composition id="Episode" component={Episode} width={1080} height={1920} fps={30} durationInFrames={gallery.totalFrames}
        defaultProps={{ timeline: gallery, debug: false, placeholderVoice: false } as EpisodeProps} calculateMetadata={calc} />
      <Composition id="Gallery" component={Episode} width={1080} height={1920} fps={30} durationInFrames={gallery.totalFrames}
        defaultProps={{ timeline: gallery, debug: false, placeholderVoice: false } as EpisodeProps} calculateMetadata={calc} />
      <Composition id="PoseSheet" component={PoseSheet} width={1080} height={1920} fps={30} durationInFrames={60} />
      <Composition id="AutoVid" component={AutoVid} width={1080} height={1920} fps={30} durationInFrames={120}
        defaultProps={{ episode: DEMO_EPISODE }} calculateMetadata={calculateAutoVidMetadata} />
      <Composition id="DoctorProbe" component={DoctorProbe} width={1080} height={1080} fps={30} durationInFrames={1} />
    </>
  );
};
