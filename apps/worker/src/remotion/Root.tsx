import React from 'react';
import { Composition, registerRoot } from 'remotion';
import { HartitudehVideoComposition, type HartitudehCompositionProps } from './Composition.tsx';

const defaultProps: HartitudehCompositionProps = {
  projectTitle: 'Hartitudeh AI Video',
  scenes: [],
  includeCaptions: true,
};

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="HartitudehVideo"
      component={HartitudehVideoComposition as unknown as React.ComponentType<Record<string, unknown>>}
      durationInFrames={900}
      fps={30}
      width={1920}
      height={1080}
      defaultProps={defaultProps as unknown as Record<string, unknown>}
    />
  );
};

registerRoot(RemotionRoot);
