import { z } from 'zod';

export const VideoStyleSchema = z.enum([
  'realistic',
  'cinematic',
  '3d_animation',
  'cartoon',
  'anime',
  'motion_graphics',
  'documentary',
  'commercial_advertising',
  'product_showcase',
  'educational_animation',
]);

export const AspectRatioSchema = z.enum(['16:9', '9:16', '1:1', '4:5']);
export const ResolutionSchema = z.enum(['720p', '1080p', '4k']);

export const RegisterSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  fullName: z.string().min(2).max(120),
  country: z.string().min(2).max(3).default('NG'),
});

export const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const ForgotPasswordSchema = z.object({
  email: z.string().email(),
});

export const CreateProjectSchema = z.object({
  title: z.string().min(2).max(160),
  description: z.string().max(2000).optional().default(''),
  projectType: z.enum([
    'ai_director',
    'text_to_video',
    'script_to_video',
    'image_to_video',
    'talking_photo',
    'ai_avatar',
    'product_ad',
    'video_editor',
  ]),
  aspectRatio: AspectRatioSchema.default('16:9'),
  targetDurationSeconds: z.number().int().min(5).max(300).default(30),
  style: VideoStyleSchema.default('cinematic'),
  brandKitId: z.string().uuid().optional().nullable(),
  templateId: z.string().uuid().optional().nullable(),
});

export const UpdateProjectSchema = z.object({
  title: z.string().min(2).max(160).optional(),
  description: z.string().max(2000).optional(),
  aspectRatio: AspectRatioSchema.optional(),
  targetDurationSeconds: z.number().int().min(5).max(300).optional(),
  style: VideoStyleSchema.optional(),
  brandKitId: z.string().uuid().optional().nullable(),
  editorState: z.record(z.unknown()).optional(),
});

export const DirectorPlanSchema = z.object({
  projectId: z.string().uuid().optional(),
  prompt: z.string().min(10).max(4000),
  durationSeconds: z.number().int().min(5).max(300).default(30),
  aspectRatio: AspectRatioSchema.default('16:9'),
  style: VideoStyleSchema.optional(),
  brandKitId: z.string().uuid().optional(),
  providerSlug: z.enum(['gemini', 'openai']).optional(),
});

export const DirectorRefineSchema = z.object({
  projectId: z.string().uuid(),
  instruction: z.string().min(3).max(2000),
  targetSceneNumber: z.number().int().min(1).max(50).optional(),
});

export const DirectorGenerateSchema = z.object({
  projectId: z.string().uuid(),
  voiceProfileId: z.string().uuid().optional(),
  videoModelSlug: z.string().min(2).max(80).default('hartitudeh-free-studio'),
  resolution: ResolutionSchema.default('1080p'),
  includeCaptions: z.boolean().default(true),
  musicAssetId: z.string().uuid().optional(),
});

export const TextToVideoSchema = z.object({
  projectId: z.string().uuid().optional(),
  title: z.string().min(2).max(160).optional(),
  prompt: z.string().min(5).max(2000),
  negativePrompt: z.string().max(1000).optional(),
  style: VideoStyleSchema.default('cinematic'),
  aspectRatio: AspectRatioSchema.default('16:9'),
  durationSeconds: z.number().int().min(5).max(300).default(15),
  resolution: ResolutionSchema.default('1080p'),
  modelSlug: z.string().min(2).max(80).default('hartitudeh-free-studio'),
  providerVoiceId: z.string().min(2).max(80).optional(),
  presenterVideoUrl: z.string().min(1).max(1000).optional(),
  usePresenterAudio: z.boolean().optional(),
  includeCaptions: z.boolean().optional(),
});

export const ImageToVideoSchema = z.object({
  projectId: z.string().uuid().optional(),
  imageUrl: z.string().url(),
  imageAssetId: z.string().uuid().optional(),
  motionPrompt: z.string().min(3).max(1500),
  cameraMovement: z.enum(['static', 'pan_left', 'pan_right', 'zoom_in', 'zoom_out', 'dolly', 'orbit']).default('dolly'),
  animationStyle: VideoStyleSchema.default('cinematic'),
  durationSeconds: z.number().int().min(5).max(300).default(15),
  aspectRatio: AspectRatioSchema.default('16:9'),
  resolution: ResolutionSchema.default('1080p'),
  modelSlug: z.string().min(2).max(80).default('hartitudeh-free-studio'),
});

export const GenerateScriptSchema = z.object({
  projectId: z.string().uuid().optional(),
  topic: z.string().min(5).max(1500),
  tone: z.string().min(2).max(80).default('persuasive'),
  targetDurationSeconds: z.number().int().min(5).max(300).default(30),
  language: z.string().min(2).max(10).default('en'),
});

export const AnalyseScriptSchema = z.object({
  projectId: z.string().uuid().optional(),
  scriptText: z.string().min(20).max(15000),
  style: VideoStyleSchema.default('commercial_advertising'),
  aspectRatio: AspectRatioSchema.default('16:9'),
});

export const GenerateStoryboardSchema = z.object({
  projectId: z.string().uuid(),
  scriptText: z.string().min(20).max(15000).optional(),
  style: VideoStyleSchema.default('cinematic'),
  aspectRatio: AspectRatioSchema.default('16:9'),
});

export const UpdateSceneSchema = z.object({
  title: z.string().min(1).max(160).optional(),
  description: z.string().min(1).max(2000).optional(),
  visualPrompt: z.string().min(3).max(2000).optional(),
  negativePrompt: z.string().max(1000).optional().nullable(),
  voiceoverText: z.string().max(2000).optional(),
  durationSeconds: z.number().min(2).max(30).optional(),
  transitionType: z.enum(['fade', 'cut', 'slide', 'zoom', 'dissolve']).optional(),
  cameraMovement: z.enum(['static', 'pan_left', 'pan_right', 'zoom_in', 'zoom_out', 'dolly', 'orbit']).optional(),
  sceneNumber: z.number().int().min(1).max(100).optional(),
});

export const TalkingPhotoSchema = z.object({
  projectId: z.string().uuid().optional(),
  photoUrl: z.string().url(),
  photoAssetId: z.string().uuid().optional(),
  scriptText: z.string().min(2).max(3000).optional(),
  audioUrl: z.string().url().optional(),
  voiceProfileId: z.string().uuid().optional(),
  language: z.string().min(2).max(10).default('en'),
  speakingStyle: z.string().max(60).optional(),
  providerSlug: z.enum(['d_id', 'heygen']).default('d_id'),
  consentAttested: z.boolean().refine((v) => v === true, {
    message: 'You must confirm authorization and consent to animate this person.',
  }),
});

export const AvatarGenerateSchema = z.object({
  projectId: z.string().uuid().optional(),
  avatarId: z.string().min(1).max(120),
  scriptText: z.string().min(3).max(4000),
  voiceId: z.string().min(1).max(120),
  language: z.string().min(2).max(10).default('en'),
  backgroundColor: z.string().max(30).default('#0F172A'),
  backgroundImageUrl: z.string().url().optional(),
  presenterPosition: z.enum(['center', 'left', 'right', 'circle_overlay']).default('center'),
  aspectRatio: AspectRatioSchema.default('16:9'),
});

export const VoiceGenerateSchema = z.object({
  projectId: z.string().uuid().optional(),
  voiceProfileId: z.string().uuid().optional(),
  providerVoiceId: z.string().min(1).max(120).optional(),
  text: z.string().min(2).max(5000),
  language: z.string().min(2).max(10).default('en'),
  style: z.string().max(60).default('narration'),
  speakingSpeed: z.number().min(0.7).max(1.3).default(1.0),
});

export const ImageGenerateSchema = z.object({
  projectId: z.string().uuid().optional(),
  prompt: z.string().min(3).max(2000),
  mode: z.enum(['text_to_image', 'image_to_image', 'background_replacement', 'product_photography']).default('text_to_image'),
  sourceImageUrl: z.string().url().optional(),
  aspectRatio: AspectRatioSchema.default('1:1'),
  modelSlug: z.enum(['free-flux', 'fal-flux-pro', 'gpt-image-1']).default('free-flux'),
});

export const ProductAdSchema = z.object({
  projectId: z.string().uuid().optional(),
  productImageUrl: z.string().url(),
  productName: z.string().min(2).max(160),
  productDescription: z.string().min(10).max(2500),
  advertisingStyle: VideoStyleSchema.default('product_showcase'),
  targetAudience: z.string().min(2).max(300),
  durationSeconds: z.number().int().min(5).max(300).default(30),
  aspectRatio: AspectRatioSchema.default('9:16'),
  voiceProfileId: z.string().uuid().optional(),
});

export const RenderExportSchema = z.object({
  projectId: z.string().uuid(),
  format: z.enum(['mp4', 'webm', 'mov']).default('mp4'),
  resolution: ResolutionSchema.default('1080p'),
  includeCaptions: z.boolean().default(true),
  backgroundMusicUrl: z.string().url().optional(),
  musicVolume: z.number().min(0).max(1).default(0.25),
  voiceVolume: z.number().min(0).max(1.5).default(1.0),
  logoUrl: z.string().url().optional(),
});

export const InitializePaymentSchema = z.object({
  paymentType: z.enum(['subscription', 'credit_pack']),
  planTier: z.enum(['starter', 'professional', 'business']).optional(),
  creditPackId: z.string().optional(),
  provider: z.enum(['paystack', 'flutterwave']).default('paystack'),
  currency: z.enum(['NGN', 'USD']).default('NGN'),
  callbackUrl: z.string().url().optional(),
});

export const AdminProviderPatchSchema = z.object({
  isEnabled: z.boolean().optional(),
  priority: z.number().int().min(1).max(1000).optional(),
  fallbackProviderSlug: z.string().nullable().optional(),
  rateLimitRpm: z.number().int().min(1).max(10000).optional(),
});
