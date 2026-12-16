import type {
  AspectRatio,
  DirectorPlanResult,
  StoryboardSceneInput,
  VideoStyle,
} from '@hartitudeh/shared';
import { extractJsonObject } from '../http.ts';
import type {
  ImageAdapter,
  ImageGenerationInput,
  ImageGenerationOutput,
  IntelligenceAdapter,
} from '../types.ts';

const CAMERA_CYCLE: StoryboardSceneInput['cameraMovement'][] = [
  'zoom_in',
  'pan_left',
  'zoom_out',
  'pan_right',
];

function extractBrandName(prompt: string): string {
  const forMatch = prompt.match(/\b(?:for|about|promoting|launch(?:ing)?|brand(?:ed)?)\s+([A-Z][A-Za-z0-9&'.-]*(?:\s+[A-Z][A-Za-z0-9&'.-]*){0,2})/);
  if (forMatch?.[1]) {
    return forMatch[1].replace(/[.,!?;:]+$/, '').trim();
  }
  const titleWords = prompt.match(/\b([A-Z][a-z]{2,}(?:\s+[A-Z][a-z]{2,}){0,2})\b/g);
  const candidate = titleWords?.find(
    (w) => !/^(Create|Make|Build|Target|Our|Like|Video|Videos|Start|Show|Focus)$/.test(w.split(' ')[0])
  );
  return candidate?.trim() || 'Our Brand';
}

function stripDirectorMeta(text: string): string {
  return text
    .replace(/\bcreate\s+\d+\s+(?:good\s+)?videos?\s+(?:for\s+)?/gi, '')
    .replace(/\bnot\s+software\s+videos?\b,?/gi, '')
    .replace(/\blike\s+a\s+proper\s+\d+:\d+\s+video\s+with\s+b-?rolls?\b,?/gi, '')
    .replace(/\btarget\s+length\s+is\s+(?:about\s+)?\d+\s*[-–to]*\s*\d*\s*(?:seconds?|s|minutes?|m)\b\.?/gi, '')
    .replace(/\blike\s+i\s+said,?\s*hype\s+everything\.?/gi, '')
    .replace(/\bhype\s+(?:everything|it\s+up)\b\.?/gi, '')
    .replace(/\bstarts?\s+with\s+the\s+problem\s+and\s+flows?\s+well\s+until\s+the\s+solution\s+is\s+revealed\.?/gi, '')
    .replace(/\bfocus\s+on\s+(?:the\s+)?most\s+important\s+benefits,?\s*not\s+just\s+features\.?/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function deriveSubjectContext(prompt: string): {
  brand: string;
  hasMultiCurrency: boolean;
  hasOutdatedSite: boolean;
  hasPayments: boolean;
  hasGrowth: boolean;
  cleanTopic: string;
} {
  const lower = prompt.toLowerCase();
  const brand = extractBrandName(prompt);
  const cleaned = stripDirectorMeta(prompt);
  return {
    brand,
    hasMultiCurrency: /multi[\s-]?currenc|currencies|global pay|cross[\s-]?border|fx|usd|eur|gbp|ngn/i.test(lower),
    hasOutdatedSite: /outdated|website|main page|way more features|more benefits than/i.test(lower),
    hasPayments: /pay|payment|checkout|invoice|billing|collect/i.test(lower),
    hasGrowth: /growth|scale|fast|speed|revenue|result|benefit|hype|energy|boost/i.test(lower),
    cleanTopic: cleaned.length >= 12 ? cleaned : prompt.trim(),
  };
}

interface MarketingBeat {
  title: string;
  description: string;
  visualPrompt: string;
  voiceoverText: string;
}

function buildDynamicMarketingBeats(prompt: string, style?: VideoStyle): MarketingBeat[] {
  const ctx = deriveSubjectContext(prompt);
  const upperBrand = ctx.brand.toUpperCase();
  const styleTag = style ? `${style.replace(/_/g, ' ')}` : 'commercial';

  const beats: MarketingBeat[] = [
    {
      title: 'Stop Touching Old Tools',
      description: 'Fast opening hook exposing daily workflow friction.',
      visualPrompt: `stressed business founder working late laptop office, ${styleTag}`,
      voiceoverText: `Still losing hours and sales to disconnected, outdated tools?`,
    },
    {
      title: 'Why Settle For Less?',
      description: 'Agitation exposing hidden limits on legacy sites.',
      visualPrompt: `busy entrepreneur clock office deadline laptop, ${styleTag}`,
      voiceoverText: ctx.hasOutdatedSite
        ? `What is on the surface barely scratches what your brand needs today.`
        : `Every slow manual step quietly costs your business momentum.`,
    },
    {
      title: `Meet ${ctx.brand}`,
      description: 'Energetic solution reveal introducing upgraded platform.',
      visualPrompt: `modern creative business team smiling office technology, ${styleTag}`,
      voiceoverText: ctx.hasOutdatedSite
        ? `Meet ${ctx.brand}—packed with breakthrough tools far beyond our front page.`
        : `Meet ${ctx.brand}—built to turn complex work into instant growth.`,
    },
    {
      title: '01 Smarter Fast Execution',
      description: 'Step 01 benefit: speed and effortless workflow.',
      visualPrompt: `person typing laptop software analytics modern workspace, ${styleTag}`,
      voiceoverText: `Zero steep learning curves. Just smarter automation and faster launches.`,
    },
    {
      title: ctx.hasMultiCurrency || ctx.hasPayments ? '02 Multi Currency Payments' : '02 Built For Real Scale',
      description: 'Step 02 benefit spotlight: multi-currency global payments.',
      visualPrompt:
        ctx.hasMultiCurrency || ctx.hasPayments
          ? `smartphone payment credit card online checkout ecommerce, ${styleTag}`
          : `global connected city network business skyline, ${styleTag}`,
      voiceoverText:
        ctx.hasMultiCurrency || ctx.hasPayments
          ? `Collect payments from customers worldwide in multiple currencies effortlessly.`
          : `Serve customers everywhere without borders or technical bottlenecks.`,
    },
    {
      title: '03 Built Beyond Features',
      description: 'Step 03 focusing on measurable business outcomes.',
      visualPrompt: `diverse startup team celebrating laptop office success, ${styleTag}`,
      voiceoverText: `It is not just features—it is higher conversions and happier clients.`,
    },
    {
      title: '04 Delivered In Days',
      description: 'Step 04 showing speed to real-world results.',
      visualPrompt: `package delivery ecommerce entrepreneur store smartphone, ${styleTag}`,
      voiceoverText: `Launch campaigns, onboard customers, and ship results in days, not weeks.`,
    },
    {
      title: `${ctx.brand} Growth Engine`,
      description: 'High-impact crimson centerpiece card before CTA.',
      visualPrompt: `futuristic business city skyline sunset, ${styleTag}`,
      voiceoverText: `Inside ${ctx.brand}, everything works together to grow your brand fast.`,
    },
    {
      title: `Start With ${upperBrand}`,
      description: 'Final urgent call-to-action beat.',
      visualPrompt: `confident founder smiling modern studio camera, ${styleTag}`,
      voiceoverText: `Stop waiting on yesterday. Upgrade to ${ctx.brand} and start winning today.`,
    },
  ];

  return beats;
}

/**
 * Expands any marketing prompt or campaign brief into a structured multi-scene commercial storyboard
 * with crisp editorial headlines, punchy 3.5-5s voiceover beats, and visual B-roll queries.
 */
export function buildStructuredFallbackPlan(params: {
  prompt: string;
  durationSeconds: number;
  aspectRatio: AspectRatio;
  style?: VideoStyle;
}): DirectorPlanResult {
  const cleanPrompt = params.prompt.trim();
  const ctx = deriveSubjectContext(cleanPrompt);
  const allBeats = buildDynamicMarketingBeats(cleanPrompt, params.style);

  // Fast commercial pacing (~4-5s per cut, 4..16 scenes)
  const targetCount = Math.min(16, Math.max(4, Math.round(params.durationSeconds / 4.5)));
  let selectedBeats: MarketingBeat[];

  if (targetCount <= 4) {
    selectedBeats = [allBeats[0], allBeats[2], allBeats[4], allBeats[allBeats.length - 1]];
  } else if (targetCount <= allBeats.length) {
    selectedBeats = [
      ...allBeats.slice(0, targetCount - 1),
      allBeats[allBeats.length - 1],
    ];
  } else {
    selectedBeats = Array.from({ length: targetCount }, (_, i) => allBeats[i % allBeats.length]);
  }

  const baseDuration = Math.max(4, Math.floor(params.durationSeconds / selectedBeats.length));
  let remainder = Math.max(0, params.durationSeconds - baseDuration * selectedBeats.length);

  const scenes: StoryboardSceneInput[] = selectedBeats.map((beat, idx) => {
    const extra = remainder > 0 ? 1 : 0;
    if (remainder > 0) remainder--;
    const segDuration = Math.min(20, baseDuration + extra);
    return {
      sceneNumber: idx + 1,
      title: beat.title,
      description: beat.description,
      visualPrompt: beat.visualPrompt,
      voiceoverText: beat.voiceoverText,
      durationSeconds: segDuration,
      transitionType: idx === 0 ? 'fade' : 'dissolve',
      cameraMovement: CAMERA_CYCLE[idx % CAMERA_CYCLE.length],
    };
  });

  return {
    videoType: 'Commercial & B-Roll Brand Campaign',
    targetAudience: 'Modern Founders, Creators & Global Customers',
    advertisingConcept: `Fast-cut Problem -> Solution -> Step-by-Step Benefits commercial for ${ctx.brand}`,
    title: `${ctx.brand} Campaign`,
    style: params.style ?? 'commercial_advertising',
    aspectRatio: params.aspectRatio,
    totalDurationSeconds: scenes.reduce((a, s) => a + s.durationSeconds, 0),
    suggestedVoiceGender: 'female',
    musicMood: 'Upbeat Commercial Hip-Hop / Electronic Groove',
    fullScript: scenes.map((s) => s.voiceoverText).join(' '),
    scenes,
  };
}

export class FreeIntelligenceAdapter implements IntelligenceAdapter {
  public readonly slug = 'gemini' as const;

  private async tryFreeLlmJson<T>(prompt: string): Promise<T | null> {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const fullPrompt = `You are an expert commercial video director. Reply ONLY with valid JSON, zero markdown.\n${prompt}`;
        const url = `https://text.pollinations.ai/${encodeURIComponent(fullPrompt)}?model=openai-fast&json=true`;
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) return null;
        const text = await res.text();
        return extractJsonObject<T>(text);
      } finally {
        clearTimeout(timer);
      }
    } catch {
      return null;
    }
  }

  async planProduction(params: {
    prompt: string;
    durationSeconds: number;
    aspectRatio: AspectRatio;
    style?: VideoStyle;
    brandContext?: string;
  }): Promise<DirectorPlanResult> {
    const llmPrompt = `Create a hyped multi-scene commercial video JSON plan for: "${params.prompt}". Target duration: ${params.durationSeconds}s. AspectRatio: ${params.aspectRatio}. Style: ${params.style ?? 'commercial_advertising'}. ${params.brandContext ?? ''}
Rules: Start with problem hook -> agitation -> solution reveal -> core benefits -> CTA. Every scene needs a short 2-5 word uppercase "title" (no raw instructions!), concrete stock video "visualPrompt" keywords, and natural spoken "voiceoverText".
Return JSON with keys: videoType, targetAudience, advertisingConcept, title, style, aspectRatio, totalDurationSeconds, suggestedVoiceGender ("male"|"female"), musicMood, fullScript, scenes ([{sceneNumber, title, description, visualPrompt, voiceoverText, durationSeconds, transitionType, cameraMovement}]).`;

    const aiResult = await this.tryFreeLlmJson<DirectorPlanResult>(llmPrompt);
    if (aiResult?.scenes?.length) return aiResult;
    return buildStructuredFallbackPlan(params);
  }

  async refinePlan(params: {
    currentPlan: DirectorPlanResult;
    instruction: string;
    targetSceneNumber?: number;
  }): Promise<DirectorPlanResult> {
    const llmPrompt = `Update this DirectorPlanResult JSON based on instruction: "${params.instruction}". ${params.targetSceneNumber ? `Only update sceneNumber ${params.targetSceneNumber}.` : ''} Plan: ${JSON.stringify(params.currentPlan)}`;
    const aiResult = await this.tryFreeLlmJson<DirectorPlanResult>(llmPrompt);
    if (aiResult?.scenes?.length) return aiResult;

    const updatedScenes = params.currentPlan.scenes.map((s) => {
      if (params.targetSceneNumber && s.sceneNumber !== params.targetSceneNumber) return s;
      return {
        ...s,
        visualPrompt: `${s.visualPrompt}, ${params.instruction}`,
      };
    });
    return { ...params.currentPlan, scenes: updatedScenes };
  }

  async generateScript(params: {
    topic: string;
    tone: string;
    durationSeconds: number;
    language: string;
  }): Promise<{ title: string; script: string; estimatedDurationSeconds: number }> {
    const aiResult = await this.tryFreeLlmJson<{ title: string; script: string; estimatedDurationSeconds: number }>(
      `Write a hyped ${params.durationSeconds}s marketing commercial voiceover script in ${params.language} (${params.tone} tone) about: "${params.topic}". Return JSON {title, script, estimatedDurationSeconds}.`
    );
    if (aiResult?.script) return aiResult;
    const plan = buildStructuredFallbackPlan({
      prompt: params.topic,
      durationSeconds: params.durationSeconds,
      aspectRatio: '16:9',
    });
    return {
      title: plan.title,
      script: plan.fullScript,
      estimatedDurationSeconds: params.durationSeconds,
    };
  }

  async analyseScriptToScenes(params: {
    scriptText: string;
    style: VideoStyle;
    aspectRatio: AspectRatio;
  }): Promise<{ summary: string; scenes: StoryboardSceneInput[] }> {
    const aiResult = await this.tryFreeLlmJson<{ summary: string; scenes: StoryboardSceneInput[] }>(
      `Break this marketing script into B-roll storyboard scenes (style=${params.style}): """${params.scriptText}""". Each scene needs a crisp 2-5 word title, visualPrompt for stock B-roll footage, voiceoverText, durationSeconds. Return JSON {summary, scenes: [{sceneNumber, title, description, visualPrompt, voiceoverText, durationSeconds, transitionType, cameraMovement}]}.`
    );
    if (aiResult?.scenes?.length) return aiResult;

    const sentences = params.scriptText
      .split(/(?<=[.!?])\s+|\n+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 3);
    const chunks = sentences.length > 0 ? sentences : [params.scriptText.trim()];
    const scenes: StoryboardSceneInput[] = chunks.map((line, idx) => {
      const shortHeading = line
        .replace(/[^\w\s]/g, '')
        .split(/\s+/)
        .slice(0, 4)
        .join(' ')
        .toUpperCase();
      return {
        sceneNumber: idx + 1,
        title: shortHeading || `SCENE ${idx + 1}`,
        description: line,
        visualPrompt: `${line}, ${params.style} commercial B-roll`,
        voiceoverText: line,
        durationSeconds: Math.max(5, Math.min(12, Math.round(line.split(/\s+/).length / 2.1))),
        transitionType: 'dissolve',
        cameraMovement: CAMERA_CYCLE[idx % CAMERA_CYCLE.length],
      };
    });

    return {
      summary: chunks[0]?.slice(0, 120) || 'Marketing Storyboard',
      scenes,
    };
  }
}

export class FreeImageAdapter implements ImageAdapter {
  public readonly slug = 'free-flux';

  async generateImage(input: ImageGenerationInput): Promise<ImageGenerationOutput> {
    const sizeMap: Record<AspectRatio, { width: number; height: number }> = {
      '16:9': { width: 1280, height: 720 },
      '9:16': { width: 720, height: 1280 },
      '1:1': { width: 1024, height: 1024 },
      '4:5': { width: 896, height: 1120 },
    };
    const { width, height } = sizeMap[input.aspectRatio] ?? { width: 1024, height: 1024 };
    const seed = Math.floor(Math.random() * 1_000_000);
    const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(input.prompt)}?width=${width}&height=${height}&seed=${seed}&nologo=true`;

    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Free AI Image service returned HTTP ${res.status}.`);
    }

    return {
      providerSlug: this.slug,
      imageUrl: url,
      width,
      height,
    };
  }
}
