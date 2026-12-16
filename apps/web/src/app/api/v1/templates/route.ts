import { NextRequest } from 'next/server';
import { query } from '@hartitudeh/db';
import { AppError } from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';
import { createUserSupabaseClient, requireAuth } from '@/lib/auth';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    if (process.env.DATABASE_URL) {
      const res = await query('SELECT * FROM templates WHERE is_active = TRUE ORDER BY is_premium ASC, title ASC');
      return jsonOk({ templates: res.rows });
    }
    const client = createUserSupabaseClient(user.accessToken);
    if (!client) return jsonOk({ templates: [] });
    const { data, error } = await client
      .from('templates')
      .select('*')
      .eq('is_active', true)
      .order('is_premium', { ascending: true });
    if (error) throw new AppError('DB_ERROR', error.message, 500);
    return jsonOk({ templates: data ?? [] });
  } catch (err) {
    return jsonError(err);
  }
}
