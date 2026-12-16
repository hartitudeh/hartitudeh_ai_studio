import type {
  AspectRatio,
  CreditPackDefinition,
  PlanTier,
  SubscriptionPlanDefinition,
  VideoResolution,
  VideoStyle,
} from './types.ts';

export const VIDEO_STYLES: Array<{ id: VideoStyle; label: string; description: string }> = [
  { id: 'realistic', label: 'Realistic', description: 'Photorealistic natural lighting and camera physics' },
  { id: 'cinematic', label: 'Cinematic', description: 'Anamorphic film look, dramatic depth and grading' },
  { id: '3d_animation', label: '3D Animation', description: 'High-polish stylized 3D CGI rendering' },
  { id: 'cartoon', label: 'Cartoon', description: 'Expressive 2D illustrated character animation' },
  { id: 'anime', label: 'Anime', description: 'Japanese anime aesthetic with dynamic cel shading' },
  { id: 'motion_graphics', label: 'Motion Graphics', description: 'Crisp vector typography and brand motion' },
  { id: 'documentary', label: 'Documentary', description: 'Authentic editorial framing and pacing' },
  { id: 'commercial_advertising', label: 'Commercial Advertising', description: 'High-impact studio ad production' },
  { id: 'product_showcase', label: 'Product Showcase', description: 'Studio macro lighting focused on product identity' },
  { id: 'educational_animation', label: 'Educational Animation', description: 'Clear visual storytelling for explainers' },
];

export const ASPECT_RATIOS: Array<{ id: AspectRatio; label: string; width: number; height: number }> = [
  { id: '16:9', label: '16:9 Landscape (YouTube / Web)', width: 1920, height: 1080 },
  { id: '9:16', label: '9:16 Vertical (Reels / TikTok / Shorts)', width: 1080, height: 1920 },
  { id: '1:1', label: '1:1 Square (Feed / LinkedIn)', width: 1080, height: 1080 },
  { id: '4:5', label: '4:5 Portrait (Instagram Ad)', width: 1080, height: 1350 },
];

export const SUBSCRIPTION_PLANS: Record<PlanTier, SubscriptionPlanDefinition> = {
  free: {
    tier: 'free',
    name: 'Free',
    monthlyPriceNgn: 0,
    monthlyPriceUsd: 0,
    monthlyCredits: 50,
    maxResolution: '720p',
    watermarkFree: false,
    features: [
      '50 starter credits',
      'AI Script & Storyboard preview',
      '720p video exports',
      'Access to Text-to-Video & Voice previews',
    ],
  },
  starter: {
    tier: 'starter',
    name: 'Starter',
    monthlyPriceNgn: 15000,
    monthlyPriceUsd: 12,
    monthlyCredits: 400,
    maxResolution: '1080p',
    watermarkFree: true,
    features: [
      '400 monthly credits',
      '1080p watermark-free MP4 exports',
      'AI Video Director & Script-to-Video',
      'ElevenLabs studio voiceovers',
    ],
  },
  professional: {
    tier: 'professional',
    name: 'Professional',
    monthlyPriceNgn: 35000,
    monthlyPriceUsd: 29,
    monthlyCredits: 1200,
    maxResolution: '1080p',
    watermarkFree: true,
    features: [
      '1,200 monthly credits',
      'Priority BullMQ render queue',
      'Talking Photo & AI Avatar Studio',
      'Brand Kits & Product Ad Generator',
    ],
  },
  business: {
    tier: 'business',
    name: 'Business',
    monthlyPriceNgn: 85000,
    monthlyPriceUsd: 69,
    monthlyCredits: 3500,
    maxResolution: '4k',
    watermarkFree: true,
    features: [
      '3,500 monthly credits',
      '4K exports & multi-brand kits',
      'Dedicated multi-provider fallback routing',
      'Priority agency support & audit logs',
    ],
  },
};

export const CREDIT_PACKS: CreditPackDefinition[] = [
  { id: 'pack_250', name: 'Creator Pack (250 Credits)', credits: 250, priceNgn: 10000, priceUsd: 8 },
  { id: 'pack_750', name: 'Studio Pack (750 Credits)', credits: 750, priceNgn: 26000, priceUsd: 20, badge: 'Popular' },
  { id: 'pack_2000', name: 'Agency Pack (2,000 Credits)', credits: 2000, priceNgn: 60000, priceUsd: 48, badge: 'Best Value' },
];

export const MAX_VIDEO_DURATION_SECONDS = 300; // 5 minutes

export const VIDEO_DURATION_OPTIONS: Array<{ seconds: number; label: string }> = [
  { seconds: 5, label: '5 seconds' },
  { seconds: 10, label: '10 seconds' },
  { seconds: 15, label: '15 seconds' },
  { seconds: 30, label: '30 seconds' },
  { seconds: 45, label: '45 seconds' },
  { seconds: 60, label: '1 minute (60s)' },
  { seconds: 120, label: '2 minutes (120s)' },
  { seconds: 180, label: '3 minutes (180s)' },
  { seconds: 240, label: '4 minutes (240s)' },
  { seconds: 300, label: '5 minutes (300s)' },
];

export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const ALLOWED_AUDIO_MIME_TYPES = ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/mp4', 'audio/ogg'] as const;
export const ALLOWED_VIDEO_MIME_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'] as const;
export const MAX_IMAGE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_AUDIO_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB
export const MAX_VIDEO_SIZE_BYTES = 250 * 1024 * 1024; // 250 MB
