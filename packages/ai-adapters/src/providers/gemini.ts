import {
  ProviderNotConfiguredError,
  type AspectRatio,
  type DirectorPlanResult,
  type StoryboardSceneInput,
  type VideoStyle,
} from '@hartitudeh/shared';
import { extractJsonObject, fetchWithRetry } from '../http.ts';
import type { IntelligenceAdapter } from '../types.ts';

function buildDirectorSystemInstruction(): string {
  return [
    'You are the Hartitudeh AI Video Director — an expert commercial creative director, scriptwriter, and cinematographer.',
    'Always return valid JSON matching the exact schema requested, with no markdown wrappers.',
    'Write vivid, cohesive visual prompts specifying lighting, subject, lens/camera motion, and mood.',
    'Ensure scene durations sum closely to the requested target duration.',
  ].join(' ');
}

export class GeminiIntelligenceAdapter implements IntelligenceAdapter {
  public readonly slug = 'gemini' as const;

  private getApiKey(): string {
    const key = process.env.GEMINI_API_KEY;
    if (!key) throw new ProviderNotConfiguredError('gemini', 'GEMINI_API_KEY');
    return key;
  }

  private async generateJson<T>(prompt: string): Promise<T> {
    const apiKey = this.getApiKey();
    const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const res = await fetchWithRetry('gemini', url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: buildDirectorSystemInstruction() }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.7,
        },
      }),
    });

    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      throw new Error('Gemini returned an empty response payload.');
    }
    return extractJsonObject<T>(text);
  }

  async planProduction(params: {
    prompt: string;
    durationSeconds: number;
    aspectRatio: AspectRatio;
    style?: VideoStyle;
    brandContext?: string;
  }): Promise<DirectorPlanResult> {
    const prompt = `Create a complete video production plan JSON for this user brief:
Brief: "${params.prompt}"
Target Duration: ${params.durationSeconds} seconds
Aspect Ratio: ${params.aspectRatio}
Preferred Style: ${params.style ?? 'cinematic'}
${params.brandContext ? `Brand Context: ${params.brandContext}` : ''}

Return JSON with exact keys:
{
  "videoType": string,
  "targetAudience": string,
  "advertisingConcept": string,
  "title": string,
  "style": "realistic"|"cinematic"|"3d_animation"|"cartoon"|"anime"|"motion_graphics"|"documentary"|"commercial_advertising"|"product_showcase"|"educational_animation",
  "aspectRatio": "${params.aspectRatio}",
  "totalDurationSeconds": number,
  "suggestedVoiceGender": "male"|"female",
  "musicMood": string,
  "fullScript": string,
  "scenes": [
    {
      "sceneNumber": number,
      "title": string,
      "description": string,
      "visualPrompt": string,
      "negativePrompt": string,
      "voiceoverText": string,
      "durationSeconds": number,
      "transitionType": "fade"|"cut"|"slide"|"zoom"|"dissolve",
      "cameraMovement": "static"|"pan_left"|"pan_right"|"zoom_in"|"zoom_out"|"dolly"|"orbit"
    }
  ]
}`;
    return this.generateJson<DirectorPlanResult>(prompt);
  }

  async refinePlan(params: {
    currentPlan: DirectorPlanResult;
    instruction: string;
    targetSceneNumber?: number;
  }): Promise<DirectorPlanResult> {
    const prompt = `You are refining an existing video production plan. Preserve all unaffected scenes and project context exactly unless the instruction requires changing them.
${params.targetSceneNumber ? `CRITICAL: Only modify Scene #${params.targetSceneNumber}. Keep all other scenes intact.` : ''}

Existing Plan JSON:
${JSON.stringify(params.currentPlan)}

User Refinement Instruction:
"${params.instruction}"

Return the complete updated DirectorPlanResult JSON with the exact same schema.`;
    return this.generateJson<DirectorPlanResult>(prompt);
  }

  async generateScript(params: {
    topic: string;
    tone: string;
    durationSeconds: number;
    language: string;
  }): Promise<{ title: string; script: string; estimatedDurationSeconds: number }> {
    const prompt = `Write a professional marketing/video narration script.
Topic: "${params.topic}"
Tone: ${params.tone}
Target Duration: ${params.durationSeconds} seconds (~${Math.round((params.durationSeconds / 60) * 145)} words)
Language: ${params.language}

Return JSON: { "title": string, "script": string, "estimatedDurationSeconds": number }`;
    return this.generateJson(prompt);
  }

  async analyseScriptToScenes(params: {
    scriptText: string;
    style: VideoStyle;
    aspectRatio: AspectRatio;
  }): Promise<{ summary: string; scenes: StoryboardSceneInput[] }> {
    const prompt = `Break this script into production-ready visual storyboard scenes.
Visual Style: ${params.style}
Aspect Ratio: ${params.aspectRatio}
Script:
"""
${params.scriptText}
"""

Return JSON:
{
  "summary": string,
  "scenes": [
    {
      "sceneNumber": number,
      "title": string,
      "description": string,
      "visualPrompt": string,
      "negativePrompt": string,
      "voiceoverText": string,
      "durationSeconds": number,
      "transitionType": "fade"|"cut"|"slide"|"zoom"|"dissolve",
      "cameraMovement": "static"|"pan_left"|"pan_right"|"zoom_in"|"zoom_out"|"dolly"|"orbit"
    }
  ]
}`;
    return this.generateJson(prompt);
  }
}
