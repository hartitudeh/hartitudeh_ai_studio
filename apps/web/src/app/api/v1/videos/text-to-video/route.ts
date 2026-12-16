import { NextRequest } from 'next/server';
import { createProjectRecord } from '@hartitudeh/db';
import { TextToVideoSchema } from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';
import { dispatchPaidGenerationJob } from '@/lib/job-orchestrator';
import { enforceRateLimit } from '@/lib/rate-limit';

export const maxDuration = 300;

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    enforceRateLimit(`video:t2v:${user.id}`, 12, 60_000);
    const body = TextToVideoSchema.parse(await req.json());

    let projectId = body.projectId;
    if (!projectId) {
      const project = await createProjectRecord({
        userId: user.id,
        title: body.title || body.prompt.slice(0, 60),
        description: body.prompt,
        projectType: 'text_to_video',
        aspectRatio: body.aspectRatio,
        targetDurationSeconds: body.durationSeconds,
        style: body.style,
      });
      projectId = project.id;
    }

    const providerSlug =
      body.modelSlug === 'hartitudeh-free-studio'
        ? 'free_neural'
        : body.modelSlug.startsWith('runway')
        ? 'runway'
        : 'fal';

    const { job, pricing } = await dispatchPaidGenerationJob({
      userId: user.id,
      projectId,
      jobType: 'text_to_video',
      providerSlug,
      modelSlug: body.modelSlug,
      durationSeconds: body.durationSeconds,
      resolution: body.resolution,
      moderationText: body.prompt,
      inputPayload: {
        prompt: body.prompt,
        negativePrompt: body.negativePrompt,
        style: body.style,
        aspectRatio: body.aspectRatio,
        durationSeconds: body.durationSeconds,
        resolution: body.resolution,
        providerVoiceId: body.providerVoiceId,
        presenterVideoUrl: body.presenterVideoUrl,
        usePresenterAudio: body.usePresenterAudio,
        includeCaptions: body.includeCaptions,
      },
    });

    return jsonOk({ projectId, job, pricing }, 202);
  } catch (err) {
    return jsonError(err);
  }
}
