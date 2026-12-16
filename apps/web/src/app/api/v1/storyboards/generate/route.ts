import { NextRequest } from 'next/server';
import { getSupabaseAdmin, query } from '@hartitudeh/db';
import { AppError, GenerateStoryboardSchema } from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';
import { dispatchPaidGenerationJob } from '@/lib/job-orchestrator';

export const maxDuration = 300;

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    const body = GenerateStoryboardSchema.parse(await req.json());

    let project: { id: string; target_duration_seconds: number } | undefined;
    let sceneCount = 0;

    if (!process.env.DATABASE_URL) {
      const sb = getSupabaseAdmin();
      if (!sb) throw new AppError('DB_NOT_CONFIGURED', 'Set DATABASE_URL or SUPABASE_SERVICE_ROLE_KEY.', 503);
      const { data: p } = await sb
        .from('projects')
        .select('id, target_duration_seconds')
        .eq('id', body.projectId)
        .eq('user_id', user.id)
        .maybeSingle();
      project = p ?? undefined;
      if (project) {
        const { count } = await sb
          .from('scenes')
          .select('id', { count: 'exact', head: true })
          .eq('project_id', project.id);
        sceneCount = count ?? 0;
      }
    } else {
      const projRes = await query<{ id: string; target_duration_seconds: number }>(
        'SELECT id, target_duration_seconds FROM projects WHERE id = $1 AND user_id = $2',
        [body.projectId, user.id]
      );
      project = projRes.rows[0];
      if (project) {
        const scenesRes = await query('SELECT id FROM scenes WHERE project_id = $1', [project.id]);
        sceneCount = scenesRes.rows.length;
      }
    }

    if (!project) throw new AppError('NOT_FOUND', 'Project not found.', 404);
    if (sceneCount === 0) {
      throw new AppError('EMPTY_STORYBOARD', 'Analyse or add storyboard scenes before generating.', 400);
    }

    const { job, pricing } = await dispatchPaidGenerationJob({
      userId: user.id,
      projectId: project.id,
      jobType: 'script_to_video',
      providerSlug: 'free_neural',
      modelSlug: 'hartitudeh-free-studio',
      durationSeconds: project.target_duration_seconds,
      resolution: '1080p',
      sceneCount,
      inputPayload: {
        style: body.style,
        aspectRatio: body.aspectRatio,
        includeCaptions: true,
      },
    });

    return jsonOk({ job, pricing }, 202);
  } catch (err) {
    return jsonError(err);
  }
}
