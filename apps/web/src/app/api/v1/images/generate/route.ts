import { NextRequest } from 'next/server';
import { ImageGenerateSchema } from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';
import { dispatchPaidGenerationJob } from '@/lib/job-orchestrator';

export const maxDuration = 300;

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    const body = ImageGenerateSchema.parse(await req.json());

    const providerSlug =
      body.modelSlug === 'free-flux'
        ? 'free_neural'
        : body.modelSlug === 'gpt-image-1'
        ? 'openai'
        : 'fal';

    const { job, pricing } = await dispatchPaidGenerationJob({
      userId: user.id,
      projectId: body.projectId ?? null,
      jobType: 'image_generation',
      providerSlug,
      modelSlug: body.modelSlug,
      moderationText: body.prompt,
      inputPayload: {
        prompt: body.prompt,
        mode: body.mode,
        sourceImageUrl: body.sourceImageUrl,
        aspectRatio: body.aspectRatio,
      },
    });

    return jsonOk({ job, pricing }, 202);
  } catch (err) {
    return jsonError(err);
  }
}
