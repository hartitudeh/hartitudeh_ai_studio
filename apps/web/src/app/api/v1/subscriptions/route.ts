import { NextRequest } from 'next/server';
import { query } from '@hartitudeh/db';
import { SUBSCRIPTION_PLANS } from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';
import { createUserSupabaseClient, requireAuth } from '@/lib/auth';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    if (process.env.DATABASE_URL) {
      const res = await query(
        'SELECT * FROM subscriptions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1',
        [user.id]
      );
      return jsonOk({
        subscription: res.rows[0] ?? null,
        availablePlans: Object.values(SUBSCRIPTION_PLANS),
      });
    }
    const client = createUserSupabaseClient(user.accessToken);
    const { data } = client
      ? await client
          .from('subscriptions')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle()
      : { data: null };
    return jsonOk({
      subscription: data ?? null,
      availablePlans: Object.values(SUBSCRIPTION_PLANS),
    });
  } catch (err) {
    return jsonError(err);
  }
}
