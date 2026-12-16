import { NextRequest } from 'next/server';
import { CreditLedgerService, query } from '@hartitudeh/db';
import { jsonError, jsonOk } from '@/lib/api-response';
import { createUserSupabaseClient, requireAuth } from '@/lib/auth';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    const isUnlimited =
      process.env.NEXT_PUBLIC_FREE_MODE !== 'false' ||
      user.role === 'admin' ||
      user.role === 'super_admin';

    if (process.env.DATABASE_URL) {
      const [profileRes, wallet, subRes] = await Promise.all([
        query('SELECT * FROM profiles WHERE user_id = $1', [user.id]),
        CreditLedgerService.getWallet(user.id),
        query('SELECT * FROM subscriptions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1', [user.id]),
      ]);

      return jsonOk({
        user,
        profile: profileRes.rows[0] ?? null,
        wallet,
        isUnlimited,
        subscription: subRes.rows[0] ?? null,
      });
    }

    const client = createUserSupabaseClient(user.accessToken);
    const [profileRes, walletRes, subRes] = client
      ? await Promise.all([
          client.from('profiles').select('*').eq('user_id', user.id).maybeSingle(),
          client.from('credit_wallets').select('*').eq('user_id', user.id).maybeSingle(),
          client.from('subscriptions').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(1).maybeSingle(),
        ])
      : [{ data: null }, { data: null }, { data: null }];

    return jsonOk({
      user,
      profile: profileRes.data ?? null,
      wallet: walletRes.data ?? { balance: 50, reserved_balance: 0, lifetime_purchased: 0, lifetime_used: 0 },
      isUnlimited,
      subscription: subRes.data ?? { plan_tier: isUnlimited ? 'business' : 'free', status: 'active', monthly_credits: 50 },
    });
  } catch (err) {
    return jsonError(err);
  }
}
