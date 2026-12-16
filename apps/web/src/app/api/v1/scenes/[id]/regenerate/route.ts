import { NextRequest } from 'next/server';
import { getSupabaseAdmin, query } from '@hartitudeh/db';
import { AppError } from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';
import { dispatchPaidGenerationJob } from '@/lib/job-orchestrator';

export const maxDuration = 300;

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth(req);
    const { id } = await params;

    let scene:
      | {
          id: string;
          project_id: string;
          visual_prompt: string;
          negative_prompt: string | null;
          duration_seconds: number;
          aspect_ratio: string;
          style: string;
        }
      | undefined;

    if (!process.env.DATABASE_URL) {
      const sb = getSupabaseAdmin();
      if (!sb) throw new AppError('DB_NOT_CONFIGURED', 'Set DATABASE_URL or SUPABASE_SERVICE_ROLE_KEY.', 503);
      const { data: sc } = await sb.from('scenes').select('*').eq('id', id).maybeSingle();
      if (sc) {
        const { data: proj } = await sb
          .from('projects')
          .select('aspect_ratio, style, user_id')
          .eq('id', sc.project_id)
          .eq('user_id', user.id)
          .maybeSingle();
        if (proj) {
          scene = {
            ...sc,
            aspect_ratio: proj.aspect_ratio,
            style: proj.style,
          };
          await sb.from('scenes').update({ status: 'generating' }).eq('id', sc.id);
        }
      }
    } else {
      const sceneRes = await query<NonNullable<typeof scene>>(
        `SELECT s.*, p.aspect_ratio, p.style
         FROM scenes s
         JOIN projects p ON p.id = s.project_id
         WHERE s.id = $1 AND p.user_id = $2`,
        [id, user.id]
      );
      scene = sceneRes.rows[0];
      if (scene) {
        await query("UPDATE scenes SET status = 'generating' WHERE id = $1", [scene.id]);
      }
    }

    if (!scene) throw new AppError('NOT_FOUND', 'Scene not found.', 404);

    const { job, pricing } = await dispatchPaidGenerationJob({
      userId: user.id,
      projectId: scene.project_id,
      sceneId: scene.id,
      jobType: 'text_to_video',
      providerSlug: 'free_neural',
      modelSlug: 'hartitudeh-free-studio',
      durationSeconds: Math.min(300, Math.max(5, Math.round(Number(scene.duration_seconds)))),
      resolution: '1080p',
      moderationText: scene.visual_prompt,
      inputPayload: {
        prompt: scene.visual_prompt,
        negativePrompt: scene.negative_prompt,
        style: scene.style,
        aspectRatio: scene.aspect_ratio,
        durationSeconds: Math.min(300, Math.max(5, Math.round(Number(scene.duration_seconds)))),
      },
    });

    return jsonOk({ sceneId: scene.id, job, pricing }, 202);
  } catch (err) {
    return jsonError(err);
  }
}
