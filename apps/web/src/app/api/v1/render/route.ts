import { NextRequest } from 'next/server';
import { query } from '@hartitudeh/db';
import { AppError, RenderExportSchema } from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';
import { dispatchPaidGenerationJob } from '@/lib/job-orchestrator';

export const maxDuration = 300;

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    const body = RenderExportSchema.parse(await req.json());

    const projRes = await query<{ id: string; aspect_ratio: string }>(
      'SELECT id, aspect_ratio FROM projects WHERE id = $1 AND user_id = $2',
      [body.projectId, user.id]
    );
    const project = projRes.rows[0];
    if (!project) throw new AppError('NOT_FOUND', 'Project not found.', 404);

    const { job, pricing } = await dispatchPaidGenerationJob({
      userId: user.id,
      projectId: project.id,
      jobType: 'render_export',
      resolution: body.resolution,
      inputPayload: {
        format: body.format,
        resolution: body.resolution,
        includeCaptions: body.includeCaptions,
        backgroundMusicUrl: body.backgroundMusicUrl,
        musicVolume: body.musicVolume,
        voiceVolume: body.voiceVolume,
        logoUrl: body.logoUrl,
      },
    });

    const expRes = await query(
      `INSERT INTO exports (
        user_id, project_id, generation_job_id, format, resolution, aspect_ratio, has_captions, status
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,'queued')
      RETURNING *`,
      [user.id, project.id, job.id, body.format, body.resolution, project.aspect_ratio, body.includeCaptions]
    );

    return jsonOk({ export: expRes.rows[0], job, pricing }, 202);
  } catch (err) {
    return jsonError(err);
  }
}
