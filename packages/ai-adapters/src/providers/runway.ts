import { ProviderNotConfiguredError, ProviderRequestError } from '@hartitudeh/shared';
import { fetchWithRetry } from '../http.ts';
import type { VideoAdapter, VideoGenerationInput, VideoGenerationOutput } from '../types.ts';

export class RunwayAdapter implements VideoAdapter {
  public readonly slug = 'runway';

  private getApiKey(): string {
    const key = process.env.RUNWAY_API_KEY;
    if (!key) throw new ProviderNotConfiguredError('runway', 'RUNWAY_API_KEY');
    return key;
  }

  async generateVideo(
    input: VideoGenerationInput,
    onProgress?: (pct: number) => Promise<void> | void
  ): Promise<VideoGenerationOutput> {
    const apiKey = this.getApiKey();
    const ratioMap: Record<string, string> = {
      '16:9': '1280:720',
      '9:16': '720:1280',
      '1:1': '960:960',
      '4:5': '832:1104',
    };

    const endpoint = input.sourceImageUrl
      ? 'https://api.dev.runwayml.com/v1/image_to_video'
      : 'https://api.dev.runwayml.com/v1/text_to_video';

    const body: Record<string, unknown> = {
      model: input.modelId || 'gen4_turbo',
      promptText: input.prompt,
      ratio: ratioMap[input.aspectRatio] ?? '1280:720',
      duration: input.durationSeconds <= 5 ? 5 : 10,
    };
    if (input.sourceImageUrl) {
      body.promptImage = input.sourceImageUrl;
    }

    const createRes = await fetchWithRetry('runway', endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'X-Runway-Version': '2024-11-06',
      },
      body: JSON.stringify(body),
    });

    const { id: taskId } = (await createRes.json()) as { id: string };

    for (let i = 0; i < 90; i++) {
      await new Promise((r) => setTimeout(r, 5000));
      const pollRes = await fetchWithRetry('runway', `https://api.dev.runwayml.com/v1/tasks/${taskId}`, {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'X-Runway-Version': '2024-11-06',
        },
      });
      const task = (await pollRes.json()) as {
        status: 'PENDING' | 'RUNNING' | 'SUCCEEDED' | 'FAILED';
        output?: string[];
        failure?: string;
      };

      if (task.status === 'RUNNING' && onProgress) {
        await onProgress(Math.min(85, 25 + i * 2));
      }
      if (task.status === 'SUCCEEDED') {
        const videoUrl = task.output?.[0];
        if (!videoUrl) {
          throw new ProviderRequestError('runway', 'Runway task succeeded without output URL.', false);
        }
        return {
          providerSlug: this.slug,
          externalJobId: taskId,
          videoUrl,
          durationSeconds: input.durationSeconds,
        };
      }
      if (task.status === 'FAILED') {
        throw new ProviderRequestError('runway', task.failure || 'Runway task failed.', false);
      }
    }

    throw new ProviderRequestError('runway', 'Runway generation timed out.', true);
  }
}
