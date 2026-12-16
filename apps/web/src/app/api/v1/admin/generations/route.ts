import { NextRequest } from 'next/server';
import { getSupabaseAdmin, query } from '@hartitudeh/db';
import { AppError } from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';
import { requireAdmin } from '@/lib/auth';

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    const status = req.nextUrl.searchParams.get('status');

    if (!process.env.DATABASE_URL) {
      const sb = getSupabaseAdmin();
      if (!sb) throw new AppError('DB_NOT_CONFIGURED', 'Set DATABASE_URL or SUPABASE_SERVICE_ROLE_KEY.', 503);
      let q = sb.from('generation_jobs').select('*').order('created_at', { ascending: false }).limit(100);
      if (status) q = q.eq('status', status);
      const { data: jobs, error } = await q;
      if (error) throw new AppError('DB_ERROR', error.message, 500);
      const userIds = Array.from(new Set((jobs ?? []).map((j) => j.user_id)));
      const { data: users } = userIds.length
        ? await sb.from('users').select('id, email').in('id', userIds)
        : { data: [] };
      const generations = (jobs ?? []).map((j) => ({
        ...j,
        user_email: users?.find((u) => u.id === j.user_id)?.email ?? '',
      }));
      return jsonOk({ generations });
    }

    const res = status
      ? await query(
          `SELECT gj.*, u.email AS user_email
           FROM generation_jobs gj
           JOIN users u ON u.id = gj.user_id
           WHERE gj.status = $1
           ORDER BY gj.created_at DESC
           LIMIT 100`,
          [status]
        )
      : await query(
          `SELECT gj.*, u.email AS user_email
           FROM generation_jobs gj
           JOIN users u ON u.id = gj.user_id
           ORDER BY gj.created_at DESC
           LIMIT 100`
        );
    return jsonOk({ generations: res.rows });
  } catch (err) {
    return jsonError(err);
  }
}
