import { NextRequest } from 'next/server';
import { query } from '@hartitudeh/db';
import { AppError } from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';
import { createUserSupabaseClient, requireAuth } from '@/lib/auth';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    if (process.env.DATABASE_URL) {
      const res = await query(
        'SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 30',
        [user.id]
      );
      return jsonOk({ notifications: res.rows });
    }
    const client = createUserSupabaseClient(user.accessToken);
    if (!client) return jsonOk({ notifications: [] });
    const { data, error } = await client
      .from('notifications')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(30);
    if (error) throw new AppError('DB_ERROR', error.message, 500);
    return jsonOk({ notifications: data ?? [] });
  } catch (err) {
    return jsonError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    if (process.env.DATABASE_URL) {
      await query('UPDATE notifications SET is_read = TRUE WHERE user_id = $1', [user.id]);
      return jsonOk({ markedAllRead: true });
    }
    const client = createUserSupabaseClient(user.accessToken);
    if (client) {
      await client.from('notifications').update({ is_read: true }).eq('user_id', user.id);
    }
    return jsonOk({ markedAllRead: true });
  } catch (err) {
    return jsonError(err);
  }
}
