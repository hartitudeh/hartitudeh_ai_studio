import {
  ProviderNotConfiguredError,
  type AspectRatio,
  type DirectorPlanResult,
  type StoryboardSceneInput,
  type VideoStyle,
} from '@hartitudeh/shared';
import { extractJsonObject, fetchWithRetry } from '../http.ts';
import type { ImageAdapter, ImageGenerationInput, ImageGenerationOutput, IntelligenceAdapter } from '../types.ts';

export class OpenAIIntelligenceAdapter implements IntelligenceAdapter, ImageAdapter {
  public readonly slug = 'openai' as const;

  private getApiKey(): string {
    const key = process.env.OPENAI_API_KEY;
    if (!key) throw new ProviderNotConfiguredError('openai', 'OPENAI_API_KEY');
    return key;
  }

  private async chatJson<T>(userPrompt: string): Promise<T> {
    const apiKey = this.getApiKey();
    const model = process.env.OPENAI_TEXT_MODEL || 'gpt-4o-mini';

    const res = await fetchWithRetry('openai', 'https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        response_format: { type: 'json_object' },
        temperature: 0.7,
        messages: [
          {
            role: 'system',
            content:
              'You are the Hartitudeh AI Video Director. Always respond with strict valid JSON matching the requested schema.',
          },
          { role: 'user', content: userPrompt },
        ],
      }),
    });

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) throw new Error('OpenAI returned an empty completion.');
    return extractJsonObject<T>(content);
  }

  async planProduction(params: {
    prompt: string;
    durationSeconds: number;
    aspectRatio: AspectRatio;
    style?: VideoStyle;
    brandContext?: string;
  }): Promise<DirectorPlanResult> {
    return this.chatJson<DirectorPlanResult>(`Create a complete video production plan JSON for:
Brief: "${params.prompt}"
Duration: ${params.durationSeconds}s, Aspect Ratio: ${params.aspectRatio}, Style: ${params.style ?? 'cinematic'}
${params.brandContext ? `Brand Context: ${params.brandContext}` : ''}
Keys required: videoType, targetAudience, advertisingConcept, title, style, aspectRatio, totalDurationSeconds, suggestedVoiceGender ("male"|"female"), musicMood, fullScript, scenes (array of {sceneNumber, title, description, visualPrompt, negativePrompt, voiceoverText, durationSeconds, transitionType, cameraMovement}).`);
  }

  async refinePlan(params: {
    currentPlan: DirectorPlanResult;
    instruction: string;
    targetSceneNumber?: number;
  }): Promise<DirectorPlanResult> {
    return this.chatJson<DirectorPlanResult>(`Refine this existing DirectorPlanResult JSON.
${params.targetSceneNumber ? `ONLY modify sceneNumber ${params.targetSceneNumber}; preserve all other scenes.` : ''}
Current Plan: ${JSON.stringify(params.currentPlan)}
Instruction: "${params.instruction}"
Return the full updated JSON.`);
  }

  async generateScript(params: {
    topic: string;
    tone: string;
    durationSeconds: number;
    language: string;
  }): Promise<{ title: string; script: string; estimatedDurationSeconds: number }> {
    return this.chatJson(`Write a marketing video script. Topic: "${params.topic}", Tone: ${params.tone}, Duration: ${params.durationSeconds}s, Language: ${params.language}. Return JSON: {title, script, estimatedDurationSeconds}.`);
  }

  async analyseScriptToScenes(params: {
    scriptText: string;
    style: VideoStyle;
    aspectRatio: AspectRatio;
  }): Promise<{ summary: string; scenes: StoryboardSceneInput[] }> {
    return this.chatJson(`Break this script into storyboard scenes (style=${params.style}, aspectRatio=${params.aspectRatio}):
${params.scriptText}
Return JSON: {summary, scenes: [{sceneNumber, title, description, visualPrompt, negativePrompt, voiceoverText, durationSeconds, transitionType, cameraMovement}]}`);
  }

  async generateImage(input: ImageGenerationInput): Promise<ImageGenerationOutput> {
    const apiKey = this.getApiKey();
    const sizeMap: Record<AspectRatio, string> = {
      '16:9': '1536x1024',
      '9:16': '1024x1536',
      '1:1': '1024x1024',
      '4:5': '1024x1536',
    };

    const res = await fetchWithRetry('openai', 'https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: input.modelId || process.env.OPENAI_IMAGE_MODEL || 'gpt-image-1',
        prompt: input.prompt,
        size: sizeMap[input.aspectRatio] ?? '1024x1024',
        n: 1,
      }),
    });

    const data = (await res.json()) as {
      data?: Array<{ url?: string; b64_json?: string }>;
    };
    const item = data.data?.[0];
    if (!item?.url && !item?.b64_json) {
      throw new Error('OpenAI image generation returned no image URL or base64 payload.');
    }
    const imageUrl = item.url ?? `data:image/png;base64,${item.b64_json}`;
    return {
      providerSlug: this.slug,
      imageUrl,
    };
  }
}
