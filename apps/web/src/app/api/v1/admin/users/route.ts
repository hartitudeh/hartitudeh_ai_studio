import { NextRequest } from 'next/server';
import { getSupabaseAdmin, query } from '@hartitudeh/db';
import { AppError } from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';
import { requireAdmin } from '@/lib/auth';

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    const search = req.nextUrl.searchParams.get('q')?.trim();

    if (!process.env.DATABASE_URL) {
      const sb = getSupabaseAdmin();
      if (!sb) throw new AppError('DB_NOT_CONFIGURED', 'Set DATABASE_URL or SUPABASE_SERVICE_ROLE_KEY.', 503);
      let uq = sb
        .from('users')
        .select('id, email, role, status, created_at, last_login_at')
        .order('created_at', { ascending: false })
        .limit(100);
      if (search) uq = uq.ilike('email', `%${search}%`);
      const { data: userRows, error } = await uq;
      if (error) throw new AppError('DB_ERROR', error.message, 500);

      const ids = (userRows ?? []).map((u) => u.id);
      const [profRes, walRes, subRes] = ids.length
        ? await Promise.all([
            sb.from('profiles').select('user_id, full_name, country').in('user_id', ids),
            sb.from('credit_wallets').select('user_id, balance').in('user_id', ids),
            sb.from('subscriptions').select('user_id, plan_tier').in('user_id', ids),
          ])
        : [{ data: [] }, { data: [] }, { data: [] }];

      const users = (userRows ?? []).map((u) => {
        const prof = profRes.data?.find((p) => p.user_id === u.id);
        const wal = walRes.data?.find((w) => w.user_id === u.id);
        const sub = subRes.data?.find((s) => s.user_id === u.id);
        return {
          ...u,
          full_name: prof?.full_name ?? '',
          country: prof?.country ?? 'NG',
          credit_balance: wal?.balance ?? 0,
          plan_tier: sub?.plan_tier ?? 'free',
        };
      });
      return jsonOk({ users });
    }

    const sql = search
      ? `SELECT u.id, u.email, u.role, u.status, u.created_at, u.last_login_at,
                p.full_name, p.country, cw.balance AS credit_balance, s.plan_tier
         FROM users u
         LEFT JOIN profiles p ON p.user_id = u.id
         LEFT JOIN credit_wallets cw ON cw.user_id = u.id
         LEFT JOIN subscriptions s ON s.user_id = u.id
         WHERE u.email ILIKE $1 OR p.full_name ILIKE $1
         ORDER BY u.created_at DESC
         LIMIT 100`
      : `SELECT u.id, u.email, u.role, u.status, u.created_at, u.last_login_at,
                p.full_name, p.country, cw.balance AS credit_balance, s.plan_tier
         FROM users u
         LEFT JOIN profiles p ON p.user_id = u.id
         LEFT JOIN credit_wallets cw ON cw.user_id = u.id
         LEFT JOIN subscriptions s ON s.user_id = u.id
         ORDER BY u.created_at DESC
         LIMIT 100`;

    const res = search ? await query(sql, [`%${search}%`]) : await query(sql);
    return jsonOk({ users: res.rows });
  } catch (err) {
    return jsonError(err);
  }
}
