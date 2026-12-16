import { ProviderNotConfiguredError, ProviderRequestError } from '@hartitudeh/shared';
import { fetchWithRetry } from '../http.ts';
import type { AvatarItem, AvatarVideoInput, TalkingPhotoInput, VideoGenerationOutput } from '../types.ts';

export class HeyGenAdapter {
  public readonly slug = 'heygen';

  private getApiKey(): string {
    const key = process.env.HEYGEN_API_KEY;
    if (!key) throw new ProviderNotConfiguredError('heygen', 'HEYGEN_API_KEY');
    return key;
  }

  async listAvatars(): Promise<AvatarItem[]> {
    const apiKey = this.getApiKey();
    const res = await fetchWithRetry('heygen', 'https://api.heygen.com/v2/avatars', {
      headers: { 'X-Api-Key': apiKey },
    });
    const json = (await res.json()) as {
      data?: {
        avatars?: Array<{
          avatar_id: string;
          avatar_name: string;
          gender?: string;
          preview_image_url?: string;
        }>;
      };
    };
    return (json.data?.avatars ?? []).slice(0, 40).map((a) => ({
      avatarId: a.avatar_id,
      name: a.avatar_name,
      gender: a.gender === 'female' ? 'female' : a.gender === 'male' ? 'male' : 'neutral',
      previewImageUrl: a.preview_image_url ?? '',
      providerSlug: 'heygen' as const,
    }));
  }

  async generateAvatarVideo(
    input: AvatarVideoInput,
    onProgress?: (pct: number) => Promise<void> | void
  ): Promise<VideoGenerationOutput> {
    const apiKey = this.getApiKey();
    const dimensions =
      input.aspectRatio === '9:16'
        ? { width: 1080, height: 1920 }
        : input.aspectRatio === '1:1'
        ? { width: 1080, height: 1080 }
        : { width: 1920, height: 1080 };

    const createRes = await fetchWithRetry('heygen', 'https://api.heygen.com/v2/video/generate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Api-Key': apiKey,
      },
      body: JSON.stringify({
        dimension: dimensions,
        video_inputs: [
          {
            character: {
              type: 'avatar',
              avatar_id: input.avatarId,
              avatar_style: 'normal',
            },
            voice: {
              type: 'text',
              input_text: input.scriptText,
              voice_id: input.voiceId,
            },
            background: input.backgroundImageUrl
              ? { type: 'image', url: input.backgroundImageUrl }
              : { type: 'color', value: input.backgroundColor ?? '#0F172A' },
          },
        ],
      }),
    });

    const createJson = (await createRes.json()) as { data?: { video_id?: string } };
    const videoId = createJson.data?.video_id;
    if (!videoId) {
      throw new ProviderRequestError('heygen', 'HeyGen did not return a video_id.', false);
    }

    for (let i = 0; i < 90; i++) {
      await new Promise((r) => setTimeout(r, 5000));
      const statusRes = await fetchWithRetry(
        'heygen',
        `https://api.heygen.com/v1/video_status.get?video_id=${encodeURIComponent(videoId)}`,
        { headers: { 'X-Api-Key': apiKey } }
      );
      const statusJson = (await statusRes.json()) as {
        data?: { status?: string; video_url?: string; duration?: number; error?: string };
      };
      const status = statusJson.data?.status;
      if (status === 'processing' && onProgress) {
        await onProgress(Math.min(85, 25 + i * 2));
      }
      if (status === 'completed' && statusJson.data?.video_url) {
        return {
          providerSlug: this.slug,
          externalJobId: videoId,
          videoUrl: statusJson.data.video_url,
          durationSeconds: statusJson.data.duration ?? 15,
        };
      }
      if (status === 'failed') {
        throw new ProviderRequestError('heygen', statusJson.data?.error || 'HeyGen render failed.', false);
      }
    }

    throw new ProviderRequestError('heygen', 'HeyGen avatar generation timed out.', true);
  }
}

export class DidTalkingPhotoAdapter {
  public readonly slug = 'd_id';

  private getApiKey(): string {
    const key = process.env.DID_API_KEY;
    if (!key) throw new ProviderNotConfiguredError('d_id', 'DID_API_KEY');
    return key;
  }

  async generateTalkingPhoto(
    input: TalkingPhotoInput,
    onProgress?: (pct: number) => Promise<void> | void
  ): Promise<VideoGenerationOutput> {
    const apiKey = this.getApiKey();
    const authHeader = apiKey.startsWith('Basic ') ? apiKey : `Basic ${apiKey}`;

    const scriptBlock = input.audioUrl
      ? { type: 'audio', audio_url: input.audioUrl }
      : {
          type: 'text',
          input: input.scriptText ?? '',
          provider: {
            type: 'microsoft',
            voice_id: input.voiceId || 'en-US-JennyNeural',
          },
        };

    const createRes = await fetchWithRetry('d_id', 'https://api.d-id.com/talks', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeader,
      },
      body: JSON.stringify({
        source_url: input.photoUrl,
        script: scriptBlock,
        config: { fluent: true, pad_audio: 0.2 },
      }),
    });

    const { id: talkId } = (await createRes.json()) as { id: string };

    for (let i = 0; i < 60; i++) {
      await new Promise((r) => setTimeout(r, 3000));
      const pollRes = await fetchWithRetry('d_id', `https://api.d-id.com/talks/${encodeURIComponent(talkId)}`, {
        headers: { Authorization: authHeader },
      });
      const talk = (await pollRes.json()) as {
        status: 'created' | 'started' | 'done' | 'error';
        result_url?: string;
        duration?: number;
        error?: { description?: string };
      };

      if (talk.status === 'started' && onProgress) {
        await onProgress(Math.min(85, 30 + i * 3));
      }
      if (talk.status === 'done' && talk.result_url) {
        return {
          providerSlug: this.slug,
          externalJobId: talkId,
          videoUrl: talk.result_url,
          durationSeconds: talk.duration ?? 10,
        };
      }
      if (talk.status === 'error') {
        throw new ProviderRequestError('d_id', talk.error?.description || 'D-ID generation error.', false);
      }
    }

    throw new ProviderRequestError('d_id', 'D-ID talking photo timed out.', true);
  }
}
