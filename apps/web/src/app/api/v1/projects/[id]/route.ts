import { NextRequest } from 'next/server';
import { getSupabaseAdmin, query } from '@hartitudeh/db';
import { AppError, UpdateProjectSchema } from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth(req);
    const { id } = await params;

    if (!process.env.DATABASE_URL) {
      const sb = getSupabaseAdmin();
      if (!sb) throw new AppError('DB_NOT_CONFIGURED', 'Set DATABASE_URL or SUPABASE_SERVICE_ROLE_KEY.', 503);
      const { data: project } = await sb.from('projects').select('*').eq('id', id).eq('user_id', user.id).maybeSingle();
      if (!project) throw new AppError('NOT_FOUND', 'Project not found.', 404);
      const [scenesRes, scriptsRes, jobsRes] = await Promise.all([
        sb.from('scenes').select('*').eq('project_id', id).order('scene_number', { ascending: true }),
        sb.from('scripts').select('*').eq('project_id', id).order('version', { ascending: false }).limit(1),
        sb.from('generation_jobs').select('*').eq('project_id', id).order('created_at', { ascending: false }).limit(10),
      ]);
      return jsonOk({
        project,
        scenes: scenesRes.data ?? [],
        script: scriptsRes.data?.[0] ?? null,
        jobs: jobsRes.data ?? [],
      });
    }

    const projRes = await query(
      'SELECT * FROM projects WHERE id = $1 AND user_id = $2',
      [id, user.id]
    );
    const project = projRes.rows[0];
    if (!project) throw new AppError('NOT_FOUND', 'Project not found.', 404);

    const scenesRes = await query(
      `SELECT s.*,
              va.public_url AS video_url,
              ia.public_url AS image_url,
              aa.public_url AS audio_url
       FROM scenes s
       LEFT JOIN media_assets va ON va.id = s.video_asset_id
       LEFT JOIN media_assets ia ON ia.id = s.image_asset_id
       LEFT JOIN media_assets aa ON aa.id = s.audio_asset_id
       WHERE s.project_id = $1
       ORDER BY s.scene_number ASC`,
      [id]
    );

    const scriptsRes = await query(
      'SELECT * FROM scripts WHERE project_id = $1 ORDER BY version DESC LIMIT 1',
      [id]
    );

    const jobsRes = await query(
      'SELECT * FROM generation_jobs WHERE project_id = $1 ORDER BY created_at DESC LIMIT 10',
      [id]
    );

    return jsonOk({
      project,
      scenes: scenesRes.rows,
      script: scriptsRes.rows[0] ?? null,
      jobs: jobsRes.rows,
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth(req);
    const { id } = await params;
    const body = UpdateProjectSchema.parse(await req.json());

    if (!process.env.DATABASE_URL) {
      const sb = getSupabaseAdmin();
      if (!sb) throw new AppError('DB_NOT_CONFIGURED', 'Set DATABASE_URL or SUPABASE_SERVICE_ROLE_KEY.', 503);
      const patch: Record<string, unknown> = {};
      if (body.title !== undefined) patch.title = body.title;
      if (body.description !== undefined) patch.description = body.description;
      if (body.aspectRatio !== undefined) patch.aspect_ratio = body.aspectRatio;
      if (body.targetDurationSeconds !== undefined) patch.target_duration_seconds = body.targetDurationSeconds;
      if (body.style !== undefined) patch.style = body.style;
      if (body.brandKitId !== undefined) patch.brand_kit_id = body.brandKitId;
      if (body.editorState !== undefined) patch.editor_state = body.editorState;
      const { data } = await sb.from('projects').update(patch).eq('id', id).eq('user_id', user.id).select('*').maybeSingle();
      if (!data) throw new AppError('NOT_FOUND', 'Project not found.', 404);
      return jsonOk({ project: data });
    }

    const res = await query(
      `UPDATE projects
       SET title = COALESCE($3, title),
           description = COALESCE($4, description),
           aspect_ratio = COALESCE($5, aspect_ratio),
           target_duration_seconds = COALESCE($6, target_duration_seconds),
           style = COALESCE($7, style),
           brand_kit_id = COALESCE($8, brand_kit_id),
           editor_state = COALESCE($9::jsonb, editor_state)
       WHERE id = $1 AND user_id = $2
       RETURNING *`,
      [
        id,
        user.id,
        body.title ?? null,
        body.description ?? null,
        body.aspectRatio ?? null,
        body.targetDurationSeconds ?? null,
        body.style ?? null,
        body.brandKitId ?? null,
        body.editorState ? JSON.stringify(body.editorState) : null,
      ]
    );

    if (!res.rows[0]) throw new AppError('NOT_FOUND', 'Project not found.', 404);
    return jsonOk({ project: res.rows[0] });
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
      const sb = getSupabaseAdmin();
      if (!sb) throw new AppError('DB_NOT_CONFIGURED', 'Set DATABASE_URL or SUPABASE_SERVICE_ROLE_KEY.', 503);
      const { data } = await sb.from('projects').delete().eq('id', id).eq('user_id', user.id).select('id').maybeSingle();
      if (!data) throw new AppError('NOT_FOUND', 'Project not found.', 404);
      return jsonOk({ deleted: true, id });
    }

    const res = await query(
      'DELETE FROM projects WHERE id = $1 AND user_id = $2 RETURNING id',
      [id, user.id]
    );
    if (!res.rows[0]) throw new AppError('NOT_FOUND', 'Project not found.', 404);
    return jsonOk({ deleted: true, id });
  } catch (err) {
    return jsonError(err);
  }
}
