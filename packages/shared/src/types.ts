export type UserRole = 'user' | 'creator' | 'admin' | 'super_admin';
export type UserStatus = 'active' | 'suspended' | 'deleted';

export type PlanTier = 'free' | 'starter' | 'professional' | 'business';

export type GenerationStatus =
  | 'queued'
  | 'planning'
  | 'storyboard_ready'
  | 'generating_assets'
  | 'generating_audio'
  | 'rendering'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type ProjectStatus = 'draft' | GenerationStatus;

export type ProjectType =
  | 'ai_director'
  | 'text_to_video'
  | 'script_to_video'
  | 'image_to_video'
  | 'talking_photo'
  | 'ai_avatar'
  | 'product_ad'
  | 'video_editor';

export type VideoStyle =
  | 'realistic'
  | 'cinematic'
  | '3d_animation'
  | 'cartoon'
  | 'anime'
  | 'motion_graphics'
  | 'documentary'
  | 'commercial_advertising'
  | 'product_showcase'
  | 'educational_animation';

export type AspectRatio = '16:9' | '9:16' | '1:1' | '4:5';
export type VideoResolution = '720p' | '1080p' | '4k';

export type JobType =
  | 'director_orchestration'
  | 'text_to_video'
  | 'image_to_video'
  | 'script_to_video'
  | 'talking_photo'
  | 'avatar_video'
  | 'voice_generation'
  | 'image_generation'
  | 'product_ad'
  | 'render_export';

export type CreditTransactionType =
  | 'subscription_allocation'
  | 'credit_purchase'
  | 'promotional'
  | 'reserve'
  | 'deduct'
  | 'refund'
  | 'admin_adjustment';

export type ProviderCategory = 'intelligence' | 'video' | 'image' | 'voice' | 'avatar';

export interface SubscriptionPlanDefinition {
  tier: PlanTier;
  name: string;
  monthlyPriceNgn: number;
  monthlyPriceUsd: number;
  monthlyCredits: number;
  maxResolution: VideoResolution;
  watermarkFree: boolean;
  features: string[];
}

export interface CreditPackDefinition {
  id: string;
  name: string;
  credits: number;
  priceNgn: number;
  priceUsd: number;
  badge?: string;
}

export interface StoryboardSceneInput {
  sceneNumber: number;
  title: string;
  description: string;
  visualPrompt: string;
  negativePrompt?: string;
  voiceoverText: string;
  durationSeconds: number;
  transitionType: 'fade' | 'cut' | 'slide' | 'zoom' | 'dissolve';
  cameraMovement: 'static' | 'pan_left' | 'pan_right' | 'zoom_in' | 'zoom_out' | 'dolly' | 'orbit';
}

export interface DirectorPlanResult {
  videoType: string;
  targetAudience: string;
  advertisingConcept: string;
  title: string;
  style: VideoStyle;
  aspectRatio: AspectRatio;
  totalDurationSeconds: number;
  suggestedVoiceGender: 'male' | 'female';
  musicMood: string;
  fullScript: string;
  scenes: StoryboardSceneInput[];
}
