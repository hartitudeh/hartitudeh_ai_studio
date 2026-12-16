import { NextRequest } from 'next/server';
import { getSupabaseAdmin, query } from '@hartitudeh/db';
import { AppError } from '@hartitudeh/shared';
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
      const { data, error } = await sb
        .from('generation_jobs')
        .select('*')
        .eq('id', id)
        .eq('user_id', user.id)
        .maybeSingle();
      if (error) throw new AppError('DB_ERROR', error.message, 500);
      if (!data) throw new AppError('NOT_FOUND', 'Generation job not found.', 404);
      return jsonOk({ job: data });
    }

    const res = await query(
      'SELECT * FROM generation_jobs WHERE id = $1 AND user_id = $2',
      [id, user.id]
    );
    if (!res.rows[0]) {
      throw new AppError('NOT_FOUND', 'Generation job not found.', 404);
    }

    return jsonOk({ job: res.rows[0] });
  } catch (err) {
    return jsonError(err);
  }
}
