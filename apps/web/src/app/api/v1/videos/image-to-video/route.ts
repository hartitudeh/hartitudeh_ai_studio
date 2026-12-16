import { NextRequest } from 'next/server';
import { createProjectRecord } from '@hartitudeh/db';
import { ImageToVideoSchema } from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';
import { dispatchPaidGenerationJob } from '@/lib/job-orchestrator';
import { enforceRateLimit } from '@/lib/rate-limit';

export const maxDuration = 300;

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    enforceRateLimit(`video:i2v:${user.id}`, 12, 60_000);
    const body = ImageToVideoSchema.parse(await req.json());

    let projectId = body.projectId;
    if (!projectId) {
      const project = await createProjectRecord({
        userId: user.id,
        title: `Image Animation: ${body.motionPrompt.slice(0, 48)}`,
        description: body.motionPrompt,
        projectType: 'image_to_video',
        aspectRatio: body.aspectRatio,
        targetDurationSeconds: body.durationSeconds,
        style: body.animationStyle,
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
      jobType: 'image_to_video',
      providerSlug,
      modelSlug: body.modelSlug,
      durationSeconds: body.durationSeconds,
      resolution: body.resolution,
      moderationText: body.motionPrompt,
      inputPayload: {
        imageUrl: body.imageUrl,
        motionPrompt: body.motionPrompt,
        cameraMovement: body.cameraMovement,
        style: body.animationStyle,
        aspectRatio: body.aspectRatio,
        durationSeconds: body.durationSeconds,
        resolution: body.resolution,
      },
    });

    return jsonOk({ projectId, job, pricing }, 202);
  } catch (err) {
    return jsonError(err);
  }
}
