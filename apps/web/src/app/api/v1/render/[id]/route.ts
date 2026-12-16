import { NextRequest } from 'next/server';
import { query } from '@hartitudeh/db';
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

    const res = await query(
      `SELECT e.*, gj.status AS job_status, gj.progress, gj.error_message
       FROM exports e
       LEFT JOIN generation_jobs gj ON gj.id = e.generation_job_id
       WHERE e.id = $1 AND e.user_id = $2`,
      [id, user.id]
    );
    if (!res.rows[0]) throw new AppError('NOT_FOUND', 'Render export not found.', 404);
    return jsonOk({ export: res.rows[0] });
  } catch (err) {
    return jsonError(err);
  }
}
