import { NextRequest } from 'next/server';
import { createProjectRecord } from '@hartitudeh/db';
import { AvatarGenerateSchema } from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';
import { dispatchPaidGenerationJob } from '@/lib/job-orchestrator';

export const maxDuration = 300;

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    const body = AvatarGenerateSchema.parse(await req.json());

    let projectId = body.projectId;
    if (!projectId) {
      const project = await createProjectRecord({
        userId: user.id,
        title: `AI Avatar: ${body.scriptText.slice(0, 48)}`,
        description: body.scriptText,
        projectType: 'ai_avatar',
        aspectRatio: body.aspectRatio,
        targetDurationSeconds: Math.max(10, Math.round(body.scriptText.split(/\s+/).length / 2.3)),
      });
      projectId = project.id;
    }

    const { job, pricing } = await dispatchPaidGenerationJob({
      userId: user.id,
      projectId,
      jobType: 'avatar_video',
      providerSlug: 'heygen',
      modelSlug: 'heygen-avatar-v2',
      durationSeconds: 15,
      moderationText: body.scriptText,
      inputPayload: {
        avatarId: body.avatarId,
        scriptText: body.scriptText,
        voiceId: body.voiceId,
        language: body.language,
        backgroundColor: body.backgroundColor,
        backgroundImageUrl: body.backgroundImageUrl,
        presenterPosition: body.presenterPosition,
        aspectRatio: body.aspectRatio,
      },
    });

    return jsonOk({ projectId, job, pricing }, 202);
  } catch (err) {
    return jsonError(err);
  }
}
