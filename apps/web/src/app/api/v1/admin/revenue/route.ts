import { NextRequest } from 'next/server';
import { query } from '@hartitudeh/db';
import { jsonError, jsonOk } from '@/lib/api-response';
import { requireAdmin } from '@/lib/auth';

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    const [paymentsRes, monthlyRes] = await Promise.all([
      query(
        `SELECT p.*, u.email AS user_email
         FROM payments p
         JOIN users u ON u.id = p.user_id
         ORDER BY p.created_at DESC
         LIMIT 50`
      ),
      query(
        `SELECT DATE_TRUNC('month', created_at) AS month,
                currency,
                SUM(amount_minor)::bigint / 100 AS total_amount
         FROM payments
         WHERE status = 'succeeded'
         GROUP BY 1, 2
         ORDER BY 1 DESC
         LIMIT 12`
      ),
    ]);

    return jsonOk({
      payments: paymentsRes.rows,
      monthlySummary: monthlyRes.rows,
    });
  } catch (err) {
    return jsonError(err);
  }
}
