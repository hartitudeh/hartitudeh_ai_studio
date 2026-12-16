import { ProviderNotConfiguredError } from '@hartitudeh/shared';
import { GeminiIntelligenceAdapter } from './providers/gemini.ts';
import { OpenAIIntelligenceAdapter } from './providers/openai.ts';
import { FalAiAdapter } from './providers/fal.ts';
import { RunwayAdapter } from './providers/runway.ts';
import { ElevenLabsAdapter } from './providers/elevenlabs.ts';
import { DidTalkingPhotoAdapter, HeyGenAdapter } from './providers/avatar.ts';
import { FreeImageAdapter, FreeIntelligenceAdapter } from './providers/free.ts';
import type { ImageAdapter, IntelligenceAdapter, VideoAdapter } from './types.ts';

export class AIProviderRegistry {
  public readonly gemini = new GeminiIntelligenceAdapter();
  public readonly openai = new OpenAIIntelligenceAdapter();
  public readonly freeIntelligence = new FreeIntelligenceAdapter();
  public readonly freeImage = new FreeImageAdapter();
  public readonly fal = new FalAiAdapter();
  public readonly runway = new RunwayAdapter();
  public readonly elevenlabs = new ElevenLabsAdapter();
  public readonly heygen = new HeyGenAdapter();
  public readonly did = new DidTalkingPhotoAdapter();

  /**
   * Selects an Intelligence Adapter. Uses Gemini/OpenAI if configured, or FreeIntelligenceAdapter when no paid key is set.
   */
  getIntelligenceAdapter(preferred?: 'gemini' | 'openai' | 'free'): IntelligenceAdapter {
    if (preferred === 'openai') {
      if (process.env.OPENAI_API_KEY) return this.openai;
      throw new ProviderNotConfiguredError('openai', 'OPENAI_API_KEY');
    }
    if (preferred === 'gemini') {
      if (process.env.GEMINI_API_KEY) return this.gemini;
      throw new ProviderNotConfiguredError('gemini', 'GEMINI_API_KEY');
    }
    if (process.env.GEMINI_API_KEY) return this.gemini;
    if (process.env.OPENAI_API_KEY) return this.openai;
    return this.freeIntelligence;
  }

  getVideoAdapter(modelSlug: string): { adapter: VideoAdapter; providerModelId: string } {
    switch (modelSlug) {
      case 'fal-veo-3':
        return { adapter: this.fal, providerModelId: 'fal-ai/veo3' };
      case 'fal-kling-v2-t2v':
        return { adapter: this.fal, providerModelId: 'fal-ai/kling-video/v2.1/master/text-to-video' };
      case 'fal-kling-v2-i2v':
        return { adapter: this.fal, providerModelId: 'fal-ai/kling-video/v2.1/master/image-to-video' };
      case 'runway-gen4-turbo':
        return { adapter: this.runway, providerModelId: 'gen4_turbo' };
      default:
        return { adapter: this.fal, providerModelId: 'fal-ai/kling-video/v2.1/master/text-to-video' };
    }
  }

  getImageAdapter(modelSlug: string): { adapter: ImageAdapter; providerModelId: string } {
    if (modelSlug === 'gpt-image-1') {
      return { adapter: this.openai, providerModelId: 'gpt-image-1' };
    }
    if (modelSlug === 'fal-flux-pro') {
      return { adapter: this.fal, providerModelId: 'fal-ai/flux-pro/v1.1' };
    }
    return { adapter: this.freeImage, providerModelId: 'flux-free' };
  }

  getProviderConfigurationStatus() {
    return {
      freeStudio: true,
      gemini: Boolean(process.env.GEMINI_API_KEY),
      openai: Boolean(process.env.OPENAI_API_KEY),
      fal: Boolean(process.env.FAL_API_KEY),
      runway: Boolean(process.env.RUNWAY_API_KEY),
      elevenlabs: Boolean(process.env.ELEVENLABS_API_KEY),
      heygen: Boolean(process.env.HEYGEN_API_KEY),
      d_id: Boolean(process.env.DID_API_KEY),
    };
  }
}

export const providerRegistry = new AIProviderRegistry();
