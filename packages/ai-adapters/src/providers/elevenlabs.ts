import { ProviderNotConfiguredError } from '@hartitudeh/shared';
import { fetchWithRetry } from '../http.ts';
import type { VoiceSynthesisInput, VoiceSynthesisOutput } from '../types.ts';

export class ElevenLabsAdapter {
  public readonly slug = 'elevenlabs';

  private getApiKey(): string {
    const key = process.env.ELEVENLABS_API_KEY;
    if (!key) throw new ProviderNotConfiguredError('elevenlabs', 'ELEVENLABS_API_KEY');
    return key;
  }

  async listVoices() {
    const apiKey = this.getApiKey();
    const res = await fetchWithRetry('elevenlabs', 'https://api.elevenlabs.io/v1/voices', {
      headers: { 'xi-api-key': apiKey },
    });
    const data = (await res.json()) as {
      voices: Array<{
        voice_id: string;
        name: string;
        preview_url?: string;
        labels?: Record<string, string>;
      }>;
    };
    return data.voices;
  }

  async synthesizeSpeech(input: VoiceSynthesisInput): Promise<VoiceSynthesisOutput> {
    const apiKey = this.getApiKey();
    const voiceId = input.providerVoiceId || '21m00Tcm4TlvDq8ikWAM';
    const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`;

    const res = await fetchWithRetry('elevenlabs', url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
        'xi-api-key': apiKey,
      },
      body: JSON.stringify({
        text: input.text,
        model_id: input.modelId || 'eleven_multilingual_v2',
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.78,
          speed: input.speakingSpeed ?? 1.0,
        },
      }),
    });

    const arrayBuffer = await res.arrayBuffer();
    return {
      providerSlug: this.slug,
      audioBuffer: Buffer.from(arrayBuffer),
      mimeType: 'audio/mpeg',
      characterCount: input.text.length,
    };
  }
}
