import { NextRequest } from 'next/server';
import { getSupabaseAdmin, query } from '@hartitudeh/db';
import { AppError } from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';
import { requireAdmin } from '@/lib/auth';

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);

    if (!process.env.DATABASE_URL) {
      const sb = getSupabaseAdmin();
      if (!sb) throw new AppError('DB_NOT_CONFIGURED', 'Set DATABASE_URL or SUPABASE_SERVICE_ROLE_KEY.', 503);
      const [usersRes, subsRes, jobsRes, payRes] = await Promise.all([
        sb.from('users').select('id', { count: 'exact', head: true }),
        sb.from('subscriptions').select('id', { count: 'exact', head: true }).eq('status', 'active').neq('plan_tier', 'free'),
        sb.from('generation_jobs').select('status, actual_credits, actual_cost_usd, started_at, completed_at'),
        sb.from('payments').select('amount_minor').eq('status', 'succeeded').eq('currency', 'NGN'),
      ]);

      const jobs = jobsRes.data ?? [];
      const completed = jobs.filter((j) => j.status === 'completed').length;
      const failed = jobs.filter((j) => j.status === 'failed').length;
      const failurePct = jobs.length > 0 ? Number(((failed / jobs.length) * 100).toFixed(2)) : 0;
      const totalCredits = jobs.reduce((acc, j) => acc + Number(j.actual_credits ?? 0), 0);
      const totalCostUsd = jobs.reduce((acc, j) => acc + Number(j.actual_cost_usd ?? 0), 0);
      const durations = jobs
        .filter((j) => j.started_at && j.completed_at)
        .map((j) => (new Date(j.completed_at).getTime() - new Date(j.started_at).getTime()) / 1000);
      const avgSec = durations.length > 0 ? durations.reduce((a, b) => a + b, 0) / durations.length : 0;
      const totalRevenueNgn = (payRes.data ?? []).reduce((acc, p) => acc + Number(p.amount_minor ?? 0) / 100, 0);

      return jsonOk({
        totalRegisteredUsers: usersRes.count ?? 0,
        activeSubscribers: subsRes.count ?? 0,
        totalVideosGenerated: completed,
        totalGenerationJobs: jobs.length,
        failedGenerationPercentage: failurePct,
        totalAiCostUsd: Number(totalCostUsd.toFixed(4)),
        totalCreditsConsumed: totalCredits,
        averageGenerationSeconds: Number(avgSec.toFixed(1)),
        totalRevenueNgn,
      });
    }

    const [usersRes, subsRes, jobsRes, revRes] = await Promise.all([
      query<{ total_users: number }>('SELECT COUNT(*)::int AS total_users FROM users'),
      query<{ active_subscribers: number }>(
        "SELECT COUNT(*)::int AS active_subscribers FROM subscriptions WHERE status = 'active' AND plan_tier != 'free'"
      ),
      query<{
        total_jobs: number;
        completed_jobs: number;
        failed_jobs: number;
        total_credits_used: number;
        total_cost_usd: number;
        avg_seconds: number;
      }>(
        `SELECT COUNT(*)::int AS total_jobs,
                COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_jobs,
                COUNT(*) FILTER (WHERE status = 'failed')::int AS failed_jobs,
                COALESCE(SUM(actual_credits), 0)::int AS total_credits_used,
                COALESCE(SUM(actual_cost_usd), 0)::float AS total_cost_usd,
                COALESCE(AVG(EXTRACT(EPOCH FROM (completed_at - started_at))) FILTER (WHERE completed_at IS NOT NULL AND started_at IS NOT NULL), 0)::float AS avg_seconds
         FROM generation_jobs`
      ),
      query<{ total_revenue_ngn: number }>(
        "SELECT COALESCE(SUM(amount_minor), 0)::bigint / 100 AS total_revenue_ngn FROM payments WHERE status = 'succeeded' AND currency = 'NGN'"
      ),
    ]);

    const j = jobsRes.rows[0];
    const failurePct = j.total_jobs > 0 ? Number(((j.failed_jobs / j.total_jobs) * 100).toFixed(2)) : 0;

    return jsonOk({
      totalRegisteredUsers: usersRes.rows[0]?.total_users ?? 0,
      activeSubscribers: subsRes.rows[0]?.active_subscribers ?? 0,
      totalVideosGenerated: j.completed_jobs,
      totalGenerationJobs: j.total_jobs,
      failedGenerationPercentage: failurePct,
      totalAiCostUsd: Number((j.total_cost_usd ?? 0).toFixed(4)),
      totalCreditsConsumed: j.total_credits_used,
      averageGenerationSeconds: Number((j.avg_seconds ?? 0).toFixed(1)),
      totalRevenueNgn: Number(revRes.rows[0]?.total_revenue_ngn ?? 0),
    });
  } catch (err) {
    return jsonError(err);
  }
}
