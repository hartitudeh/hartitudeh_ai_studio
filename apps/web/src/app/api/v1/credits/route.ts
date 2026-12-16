import { NextRequest } from 'next/server';
import { CreditLedgerService } from '@hartitudeh/db';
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
      const wallet = await CreditLedgerService.getWallet(user.id);
      return jsonOk({ wallet, isUnlimited });
    }
    const client = createUserSupabaseClient(user.accessToken);
    const { data } = client
      ? await client.from('credit_wallets').select('*').eq('user_id', user.id).maybeSingle()
      : { data: null };
    return jsonOk({
      wallet: data ?? { balance: 50, reserved_balance: 0, lifetime_purchased: 0, lifetime_used: 0 },
      isUnlimited,
    });
  } catch (err) {
    return jsonError(err);
  }
}
