import type { AspectRatio, DirectorPlanResult, StoryboardSceneInput, VideoStyle } from '@hartitudeh/shared';

export interface IntelligenceAdapter {
  readonly slug: 'gemini' | 'openai';
  planProduction(params: {
    prompt: string;
    durationSeconds: number;
    aspectRatio: AspectRatio;
    style?: VideoStyle;
    brandContext?: string;
  }): Promise<DirectorPlanResult>;
  refinePlan(params: {
    currentPlan: DirectorPlanResult;
    instruction: string;
    targetSceneNumber?: number;
  }): Promise<DirectorPlanResult>;
  generateScript(params: {
    topic: string;
    tone: string;
    durationSeconds: number;
    language: string;
  }): Promise<{ title: string; script: string; estimatedDurationSeconds: number }>;
  analyseScriptToScenes(params: {
    scriptText: string;
    style: VideoStyle;
    aspectRatio: AspectRatio;
  }): Promise<{ summary: string; scenes: StoryboardSceneInput[] }>;
}

export interface VideoGenerationInput {
  modelId: string;
  prompt: string;
  negativePrompt?: string;
  style?: VideoStyle;
  aspectRatio: AspectRatio;
  durationSeconds: number;
  resolution?: '720p' | '1080p' | '4k';
  sourceImageUrl?: string;
  cameraMovement?: string;
}

export interface VideoGenerationOutput {
  providerSlug: string;
  externalJobId: string;
  videoUrl: string;
  durationSeconds: number;
  metadata?: Record<string, unknown>;
}

export interface VideoAdapter {
  readonly slug: string;
  generateVideo(
    input: VideoGenerationInput,
    onProgress?: (pct: number) => Promise<void> | void
  ): Promise<VideoGenerationOutput>;
}

export interface ImageGenerationInput {
  modelId: string;
  prompt: string;
  aspectRatio: AspectRatio;
  sourceImageUrl?: string;
  mode?: 'text_to_image' | 'image_to_image' | 'background_replacement' | 'product_photography';
}

export interface ImageGenerationOutput {
  providerSlug: string;
  imageUrl: string;
  width?: number;
  height?: number;
  metadata?: Record<string, unknown>;
}

export interface ImageAdapter {
  readonly slug: string;
  generateImage(input: ImageGenerationInput): Promise<ImageGenerationOutput>;
}

export interface VoiceSynthesisInput {
  providerVoiceId: string;
  text: string;
  modelId?: string;
  speakingSpeed?: number;
  style?: string;
}

export interface VoiceSynthesisOutput {
  providerSlug: string;
  audioBuffer: Buffer;
  mimeType: string;
  characterCount: number;
}

export interface TalkingPhotoInput {
  photoUrl: string;
  scriptText?: string;
  audioUrl?: string;
  voiceId?: string;
  language?: string;
  speakingStyle?: string;
}

export interface AvatarVideoInput {
  avatarId: string;
  scriptText: string;
  voiceId: string;
  aspectRatio: AspectRatio;
  backgroundColor?: string;
  backgroundImageUrl?: string;
  presenterPosition?: string;
}

export interface AvatarItem {
  avatarId: string;
  name: string;
  gender: 'male' | 'female' | 'neutral';
  previewImageUrl: string;
  providerSlug: 'heygen' | 'd_id';
}
