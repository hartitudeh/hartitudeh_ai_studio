import { NextRequest } from 'next/server';
import { getSupabaseAdmin, query } from '@hartitudeh/db';
import { AppError, UpdateSceneSchema } from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth(req);
    const { id } = await params;
    const body = UpdateSceneSchema.parse(await req.json());

    if (!process.env.DATABASE_URL) {
      const sb = getSupabaseAdmin()!;
      const { data: sc } = await sb.from('scenes').select('project_id').eq('id', id).maybeSingle();
      if (!sc) throw new AppError('NOT_FOUND', 'Scene not found.', 404);
      const { data: proj } = await sb.from('projects').select('id').eq('id', sc.project_id).eq('user_id', user.id).maybeSingle();
      if (!proj) throw new AppError('NOT_FOUND', 'Scene not found.', 404);

      const patch: Record<string, unknown> = {};
      if (body.title !== undefined) patch.title = body.title;
      if (body.description !== undefined) patch.description = body.description;
      if (body.visualPrompt !== undefined) patch.visual_prompt = body.visualPrompt;
      if (body.negativePrompt !== undefined) patch.negative_prompt = body.negativePrompt;
      if (body.voiceoverText !== undefined) patch.voiceover_text = body.voiceoverText;
      if (body.durationSeconds !== undefined) patch.duration_seconds = body.durationSeconds;
      if (body.transitionType !== undefined) patch.transition_type = body.transitionType;
      if (body.cameraMovement !== undefined) patch.camera_movement = body.cameraMovement;
      if (body.sceneNumber !== undefined) patch.scene_number = body.sceneNumber;

      const { data: updated, error } = await sb.from('scenes').update(patch).eq('id', id).select('*').single();
      if (error) throw new AppError('DB_ERROR', error.message, 500);
      return jsonOk({ scene: updated });
    }

    const res = await query(
      `UPDATE scenes s
       SET title = COALESCE($3, s.title),
           description = COALESCE($4, s.description),
           visual_prompt = COALESCE($5, s.visual_prompt),
           negative_prompt = COALESCE($6, s.negative_prompt),
           voiceover_text = COALESCE($7, s.voiceover_text),
           duration_seconds = COALESCE($8, s.duration_seconds),
           transition_type = COALESCE($9, s.transition_type),
           camera_movement = COALESCE($10, s.camera_movement),
           scene_number = COALESCE($11, s.scene_number)
       FROM projects p
       WHERE s.id = $1 AND s.project_id = p.id AND p.user_id = $2
       RETURNING s.*`,
      [
        id,
        user.id,
        body.title ?? null,
        body.description ?? null,
        body.visualPrompt ?? null,
        body.negativePrompt === undefined ? null : body.negativePrompt,
        body.voiceoverText ?? null,
        body.durationSeconds ?? null,
        body.transitionType ?? null,
        body.cameraMovement ?? null,
        body.sceneNumber ?? null,
      ]
    );

    if (!res.rows[0]) throw new AppError('NOT_FOUND', 'Scene not found.', 404);
    return jsonOk({ scene: res.rows[0] });
  } catch (err) {
    return jsonError(err);
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth(req);
    const { id } = await params;

    if (!process.env.DATABASE_URL) {
      const sb = getSupabaseAdmin()!;
      const { data: sc } = await sb.from('scenes').select('project_id').eq('id', id).maybeSingle();
      if (!sc) throw new AppError('NOT_FOUND', 'Scene not found.', 404);
      const { data: proj } = await sb.from('projects').select('id').eq('id', sc.project_id).eq('user_id', user.id).maybeSingle();
      if (!proj) throw new AppError('NOT_FOUND', 'Scene not found.', 404);
      await sb.from('scenes').delete().eq('id', id);
      return jsonOk({ deleted: true, id });
    }

    const res = await query(
      `DELETE FROM scenes s
       USING projects p
       WHERE s.id = $1 AND s.project_id = p.id AND p.user_id = $2
       RETURNING s.id`,
      [id, user.id]
    );
    if (!res.rows[0]) throw new AppError('NOT_FOUND', 'Scene not found.', 404);
    return jsonOk({ deleted: true, id });
  } catch (err) {
    return jsonError(err);
  }
}
