import React from 'react';
import { AbsoluteFill, Audio, OffthreadVideo, Sequence } from 'remotion';

export interface RemotionSceneClip {
  sceneNumber: number;
  videoUrl: string;
  audioUrl?: string;
  voiceoverText?: string;
  durationInFrames: number;
}

export interface HartitudehCompositionProps {
  projectTitle: string;
  scenes: RemotionSceneClip[];
  backgroundMusicUrl?: string;
  musicVolume?: number;
  logoUrl?: string;
  includeCaptions?: boolean;
}

export const HartitudehVideoComposition: React.FC<HartitudehCompositionProps> = ({
  scenes,
  backgroundMusicUrl,
  musicVolume = 0.25,
  logoUrl,
  includeCaptions = true,
}) => {
  let startFrame = 0;

  return (
    <AbsoluteFill style={{ backgroundColor: '#050816' }}>
      {backgroundMusicUrl ? <Audio src={backgroundMusicUrl} volume={musicVolume} /> : null}

      {scenes.map((scene) => {
        const from = startFrame;
        startFrame += scene.durationInFrames;

        return (
          <Sequence key={scene.sceneNumber} from={from} durationInFrames={scene.durationInFrames}>
            <AbsoluteFill>
              <OffthreadVideo
                src={scene.videoUrl}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
              {scene.audioUrl ? <Audio src={scene.audioUrl} volume={1.0} /> : null}

              {includeCaptions && scene.voiceoverText ? (
                <div
                  style={{
                    position: 'absolute',
                    bottom: 64,
                    left: '8%',
                    right: '8%',
                    textAlign: 'center',
                    color: '#FFFFFF',
                    fontSize: 34,
                    fontWeight: 600,
                    textShadow: '0 2px 10px rgba(0,0,0,0.9)',
                    backgroundColor: 'rgba(5, 8, 22, 0.55)',
                    padding: '12px 24px',
                    borderRadius: 12,
                  }}
                >
                  {scene.voiceoverText}
                </div>
              ) : null}
            </AbsoluteFill>
          </Sequence>
        );
      })}

      {logoUrl ? (
        <img
          src={logoUrl}
          alt="Brand Logo"
          style={{
            position: 'absolute',
            top: 32,
            right: 32,
            maxWidth: 140,
            maxHeight: 60,
            objectFit: 'contain',
          }}
        />
      ) : null}
    </AbsoluteFill>
  );
};
