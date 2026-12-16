import { NextRequest } from 'next/server';
import { createProjectRecord, query } from '@hartitudeh/db';
import { AppError, CreateProjectSchema } from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';
import { createUserSupabaseClient, requireAuth } from '@/lib/auth';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    if (process.env.DATABASE_URL) {
      const res = await query(
        `SELECT p.*,
                (SELECT COUNT(*)::int FROM scenes s WHERE s.project_id = p.id) AS scene_count
         FROM projects p
         WHERE p.user_id = $1
         ORDER BY p.updated_at DESC`,
        [user.id]
      );
      return jsonOk({ projects: res.rows });
    }

    const client = createUserSupabaseClient(user.accessToken);
    if (!client) return jsonOk({ projects: [] });
    const { data, error } = await client
      .from('projects')
      .select('*')
      .eq('user_id', user.id)
      .order('updated_at', { ascending: false });
    if (error) throw new AppError('DB_ERROR', error.message, 500);
    return jsonOk({ projects: (data ?? []).map((p) => ({ ...p, scene_count: 0 })) });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    const body = CreateProjectSchema.parse(await req.json());

    if (process.env.DATABASE_URL) {
      const project = await createProjectRecord({
        userId: user.id,
        title: body.title,
        description: body.description,
        projectType: body.projectType,
        aspectRatio: body.aspectRatio,
        targetDurationSeconds: body.targetDurationSeconds,
        style: body.style,
        brandKitId: body.brandKitId ?? null,
        templateId: body.templateId ?? null,
      });
      return jsonOk({ project }, 201);
    }

    const client = createUserSupabaseClient(user.accessToken);
    if (!client) throw new AppError('DB_NOT_CONFIGURED', 'Database not configured.', 503);
    const { data, error } = await client
      .from('projects')
      .insert({
        user_id: user.id,
        title: body.title,
        description: body.description,
        project_type: body.projectType,
        aspect_ratio: body.aspectRatio,
        target_duration_seconds: body.targetDurationSeconds,
        style: body.style,
        brand_kit_id: body.brandKitId ?? null,
        template_id: body.templateId ?? null,
      })
      .select()
      .single();
    if (error) throw new AppError('DB_ERROR', error.message, 500);
    return jsonOk({ project: data }, 201);
  } catch (err) {
    return jsonError(err);
  }
}
