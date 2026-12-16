import { NextRequest } from 'next/server';
import { createProjectRecord, recordAuditLog } from '@hartitudeh/db';
import { AppError, TalkingPhotoSchema } from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';
import { dispatchPaidGenerationJob } from '@/lib/job-orchestrator';

export const maxDuration = 300;

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    const body = TalkingPhotoSchema.parse(await req.json());

    if (!body.scriptText && !body.audioUrl) {
      throw new AppError('VALIDATION_ERROR', 'Provide either scriptText or a recorded audioUrl.', 400);
    }

    let projectId = body.projectId;
    if (!projectId) {
      const project = await createProjectRecord({
        userId: user.id,
        title: `Talking Photo (${new Date().toLocaleDateString()})`,
        description: body.scriptText?.slice(0, 140) || 'Audio-driven talking photo',
        projectType: 'talking_photo',
        aspectRatio: '1:1',
        targetDurationSeconds: 15,
      });
      projectId = project.id;
    }

    await recordAuditLog({
      actorUserId: user.id,
      action: 'consent.talking_photo_attested',
      resourceType: 'project',
      resourceId: projectId,
      ipAddress: req.headers.get('x-forwarded-for'),
      details: { photoUrl: body.photoUrl, consentAttested: body.consentAttested },
    });

    const { job, pricing } = await dispatchPaidGenerationJob({
      userId: user.id,
      projectId,
      jobType: 'talking_photo',
      providerSlug: body.providerSlug,
      modelSlug: 'd-id-talks',
      durationSeconds: 15,
      moderationText: body.scriptText,
      inputPayload: {
        photoUrl: body.photoUrl,
        scriptText: body.scriptText,
        audioUrl: body.audioUrl,
        language: body.language,
        speakingStyle: body.speakingStyle,
        consentAttested: true,
      },
    });

    return jsonOk({ projectId, job, pricing }, 202);
  } catch (err) {
    return jsonError(err);
  }
}
