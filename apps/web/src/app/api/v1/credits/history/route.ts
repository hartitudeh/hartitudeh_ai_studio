import { NextRequest } from 'next/server';
import { CreditLedgerService } from '@hartitudeh/db';
import { jsonError, jsonOk } from '@/lib/api-response';
import { createUserSupabaseClient, requireAuth } from '@/lib/auth';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    if (process.env.DATABASE_URL) {
      const transactions = await CreditLedgerService.getHistory(user.id, 100, 0);
      return jsonOk({ transactions });
    }
    const client = createUserSupabaseClient(user.accessToken);
    const { data } = client
      ? await client
          .from('credit_transactions')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(100)
      : { data: [] };
    return jsonOk({ transactions: data ?? [] });
  } catch (err) {
    return jsonError(err);
  }
}
