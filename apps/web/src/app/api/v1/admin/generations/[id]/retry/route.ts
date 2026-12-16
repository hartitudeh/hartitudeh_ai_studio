import { NextRequest } from 'next/server';
import { query, recordAuditLog, updateGenerationJobStatus } from '@hartitudeh/db';
import { AppError } from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';
import { requireAdmin } from '@/lib/auth';
import { enqueueGenerationJob } from '@/lib/queue';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin(req);
    const { id } = await params;

    const res = await query<{
      id: string;
      user_id: string;
      project_id: string | null;
      scene_id: string | null;
      job_type: string;
      model_slug: string | null;
      input_payload: Record<string, unknown>;
      reserved_credits: number;
      status: string;
    }>('SELECT * FROM generation_jobs WHERE id = $1', [id]);

    const job = res.rows[0];
    if (!job) throw new AppError('NOT_FOUND', 'Generation job not found.', 404);
    if (job.status !== 'failed') {
      throw new AppError('INVALID_STATE', 'Only failed jobs can be retried.', 409);
    }

    await updateGenerationJobStatus({
      jobId: job.id,
      status: 'queued',
      progress: 0,
      errorCode: null,
      errorMessage: null,
    });

    await enqueueGenerationJob({
      generationJobId: job.id,
      userId: job.user_id,
      projectId: job.project_id,
      sceneId: job.scene_id,
      jobType: job.job_type,
      modelSlug: job.model_slug ?? undefined,
      input: job.input_payload,
      reservedCredits: 0,
    });

    await recordAuditLog({
      actorUserId: admin.id,
      action: 'admin.job.retried',
      resourceType: 'generation_job',
      resourceId: job.id,
    });

    return jsonOk({ retried: true, jobId: job.id });
  } catch (err) {
    return jsonError(err);
  }
}
