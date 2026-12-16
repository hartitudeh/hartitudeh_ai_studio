import type { JobType, VideoResolution } from './types.ts';

export interface PricingInput {
  jobType: JobType;
  modelSlug?: string;
  durationSeconds?: number;
  resolution?: VideoResolution;
  sceneCount?: number;
  characterCount?: number;
  baseProviderCostUsd?: number;
}

export interface PricingBreakdown {
  estimatedCredits: number;
  estimatedProviderCostUsd: number;
  breakdown: {
    baseCredits: number;
    durationMultiplier: number;
    resolutionMultiplier: number;
    sceneCount: number;
  };
}

const MODEL_BASE_CREDITS: Record<string, { credits: number; costUsd: number }> = {
  'gemini-2.5-flash': { credits: 2, costUsd: 0.002 },
  'gpt-4o-mini': { credits: 2, costUsd: 0.003 },
  'fal-veo-3': { credits: 25, costUsd: 0.40 },
  'fal-kling-v2-t2v': { credits: 18, costUsd: 0.28 },
  'fal-kling-v2-i2v': { credits: 18, costUsd: 0.28 },
  'runway-gen4-turbo': { credits: 16, costUsd: 0.25 },
  'fal-flux-pro': { credits: 4, costUsd: 0.04 },
  'gpt-image-1': { credits: 4, costUsd: 0.04 },
  'eleven-multilingual-v2': { credits: 3, costUsd: 0.03 },
  'heygen-avatar-v2': { credits: 30, costUsd: 0.50 },
  'd-id-talks': { credits: 15, costUsd: 0.20 },
};

const JOB_DEFAULT_MODEL: Record<JobType, string> = {
  director_orchestration: 'gemini-2.5-flash',
  text_to_video: 'fal-kling-v2-t2v',
  image_to_video: 'fal-kling-v2-i2v',
  script_to_video: 'fal-kling-v2-t2v',
  talking_photo: 'd-id-talks',
  avatar_video: 'heygen-avatar-v2',
  voice_generation: 'eleven-multilingual-v2',
  image_generation: 'fal-flux-pro',
  product_ad: 'fal-kling-v2-i2v',
  render_export: 'render',
};

const RESOLUTION_MULTIPLIER: Record<VideoResolution, number> = {
  '720p': 1.0,
  '1080p': 1.25,
  '4k': 2.0,
};

/**
 * Internal Pricing Engine (SRS Section 10).
 * Computes deterministic credit reservation & actual cost using model, duration, resolution, and scene count.
 */
export function calculateCreditCost(input: PricingInput): PricingBreakdown {
  if (input.jobType === 'render_export') {
    const resMult = RESOLUTION_MULTIPLIER[input.resolution ?? '1080p'];
    const base = Math.ceil(4 * resMult);
    return {
      estimatedCredits: base,
      estimatedProviderCostUsd: 0.01 * resMult,
      breakdown: {
        baseCredits: 4,
        durationMultiplier: 1,
        resolutionMultiplier: resMult,
        sceneCount: 1,
      },
    };
  }

  const resolvedModel = input.modelSlug ?? JOB_DEFAULT_MODEL[input.jobType];
  const modelRate = MODEL_BASE_CREDITS[resolvedModel] ?? { credits: 15, costUsd: 0.20 };
  const resolutionMultiplier = RESOLUTION_MULTIPLIER[input.resolution ?? '1080p'];

  if (input.jobType === 'voice_generation') {
    const chars = Math.max(100, input.characterCount ?? 500);
    const units = Math.ceil(chars / 1000);
    const credits = Math.max(2, units * modelRate.credits);
    return {
      estimatedCredits: credits,
      estimatedProviderCostUsd: Number((units * (input.baseProviderCostUsd ?? modelRate.costUsd)).toFixed(5)),
      breakdown: {
        baseCredits: modelRate.credits,
        durationMultiplier: units,
        resolutionMultiplier: 1,
        sceneCount: 1,
      },
    };
  }

  if (input.jobType === 'image_generation') {
    return {
      estimatedCredits: modelRate.credits,
      estimatedProviderCostUsd: input.baseProviderCostUsd ?? modelRate.costUsd,
      breakdown: {
        baseCredits: modelRate.credits,
        durationMultiplier: 1,
        resolutionMultiplier: 1,
        sceneCount: 1,
      },
    };
  }

  const duration = Math.max(5, input.durationSeconds ?? 5);
  const durationMultiplier = Math.max(1, Number((duration / 5).toFixed(2)));
  const sceneCount = Math.max(1, input.sceneCount ?? 1);

  if (input.jobType === 'director_orchestration' || input.jobType === 'script_to_video' || input.jobType === 'product_ad') {
    // Multi-scene production: planning + per-scene video generation + voiceover + final render
    const perSceneVideo = Math.ceil(modelRate.credits * resolutionMultiplier);
    const voiceCredits = Math.max(3, Math.ceil(sceneCount * 1.5));
    const renderCredits = Math.ceil(4 * resolutionMultiplier);
    const planningCredits = 2;
    const total = planningCredits + sceneCount * perSceneVideo + voiceCredits + renderCredits;
    const estUsd = Number(
      (
        0.005 +
        sceneCount * (input.baseProviderCostUsd ?? modelRate.costUsd) * resolutionMultiplier +
        0.03 +
        0.01
      ).toFixed(5)
    );
    return {
      estimatedCredits: total,
      estimatedProviderCostUsd: estUsd,
      breakdown: {
        baseCredits: modelRate.credits,
        durationMultiplier,
        resolutionMultiplier,
        sceneCount,
      },
    };
  }

  const estimatedCredits = Math.max(1, Math.ceil(modelRate.credits * durationMultiplier * resolutionMultiplier * sceneCount));
  const estimatedProviderCostUsd = Number(
    ((input.baseProviderCostUsd ?? modelRate.costUsd) * durationMultiplier * resolutionMultiplier * sceneCount).toFixed(5)
  );

  return {
    estimatedCredits,
    estimatedProviderCostUsd,
    breakdown: {
      baseCredits: modelRate.credits,
      durationMultiplier,
      resolutionMultiplier,
      sceneCount,
    },
  };
}
