import { ProviderNotConfiguredError, ProviderRequestError } from '@hartitudeh/shared';
import { fetchWithRetry } from '../http.ts';
import type {
  ImageAdapter,
  ImageGenerationInput,
  ImageGenerationOutput,
  VideoAdapter,
  VideoGenerationInput,
  VideoGenerationOutput,
} from '../types.ts';

interface FalQueueSubmitResponse {
  request_id: string;
  status_url: string;
  response_url: string;
}

interface FalQueueStatusResponse {
  status: 'IN_QUEUE' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';
  error?: string;
}

/**
 * fal.ai Unified Provider Adapter: supports Google Veo 3, Kling 2.1 T2V/I2V, and FLUX.1 Pro.
 */
export class FalAiAdapter implements VideoAdapter, ImageAdapter {
  public readonly slug = 'fal';

  private getApiKey(): string {
    const key = process.env.FAL_API_KEY;
    if (!key) throw new ProviderNotConfiguredError('fal', 'FAL_API_KEY');
    return key;
  }

  private async submitAndPoll<T>(
    endpointId: string,
    payload: Record<string, unknown>,
    onProgress?: (pct: number) => Promise<void> | void
  ): Promise<{ requestId: string; result: T }> {
    const apiKey = this.getApiKey();
    const submitUrl = `https://queue.fal.run/${endpointId}`;

    const submitRes = await fetchWithRetry('fal', submitUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Key ${apiKey}`,
      },
      body: JSON.stringify(payload),
    });

    const queued = (await submitRes.json()) as FalQueueSubmitResponse;
    const maxPolls = 120; // up to ~10 minutes at 5s interval

    for (let i = 0; i < maxPolls; i++) {
      await new Promise((r) => setTimeout(r, 5000));
      const statusRes = await fetchWithRetry('fal', queued.status_url, {
        headers: { Authorization: `Key ${apiKey}` },
      });
      const statusJson = (await statusRes.json()) as FalQueueStatusResponse;

      if (statusJson.status === 'IN_PROGRESS' && onProgress) {
        await onProgress(Math.min(85, 25 + i * 2));
      }

      if (statusJson.status === 'COMPLETED') {
        const resultRes = await fetchWithRetry('fal', queued.response_url, {
          headers: { Authorization: `Key ${apiKey}` },
        });
        const result = (await resultRes.json()) as T;
        return { requestId: queued.request_id, result };
      }

      if (statusJson.status === 'FAILED') {
        throw new ProviderRequestError('fal', statusJson.error || 'fal.ai generation failed', false);
      }
    }

    throw new ProviderRequestError('fal', 'Generation timed out waiting for fal.ai queue.', true);
  }

  async generateVideo(
    input: VideoGenerationInput,
    onProgress?: (pct: number) => Promise<void> | void
  ): Promise<VideoGenerationOutput> {
    const styledPrompt = input.style ? `${input.prompt}, ${input.style.replace(/_/g, ' ')} style` : input.prompt;
    const payload: Record<string, unknown> = {
      prompt: styledPrompt,
      aspect_ratio: input.aspectRatio === '4:5' ? '9:16' : input.aspectRatio,
      duration: String(input.durationSeconds <= 5 ? 5 : 10),
    };

    if (input.negativePrompt) payload.negative_prompt = input.negativePrompt;
    if (input.sourceImageUrl) payload.image_url = input.sourceImageUrl;

    const { requestId, result } = await this.submitAndPoll<{ video?: { url?: string } }>(
      input.modelId,
      payload,
      onProgress
    );

    const videoUrl = result.video?.url;
    if (!videoUrl) {
      throw new ProviderRequestError('fal', 'fal.ai completed without returning a video URL.', false);
    }

    return {
      providerSlug: this.slug,
      externalJobId: requestId,
      videoUrl,
      durationSeconds: input.durationSeconds,
    };
  }

  async generateImage(input: ImageGenerationInput): Promise<ImageGenerationOutput> {
    const sizeMap: Record<string, string> = {
      '16:9': 'landscape_16_9',
      '9:16': 'portrait_16_9',
      '1:1': 'square_hd',
      '4:5': 'portrait_4_3',
    };

    const payload: Record<string, unknown> = {
      prompt: input.prompt,
      image_size: sizeMap[input.aspectRatio] ?? 'square_hd',
      num_images: 1,
    };
    if (input.sourceImageUrl) payload.image_url = input.sourceImageUrl;

    const { result } = await this.submitAndPoll<{ images?: Array<{ url: string; width?: number; height?: number }> }>(
      input.modelId || 'fal-ai/flux-pro/v1.1',
      payload
    );

    const img = result.images?.[0];
    if (!img?.url) {
      throw new ProviderRequestError('fal', 'FLUX image generation returned no image URL.', false);
    }

    return {
      providerSlug: this.slug,
      imageUrl: img.url,
      width: img.width,
      height: img.height,
    };
  }
}
