import { NextRequest } from 'next/server';
import { CreditLedgerService, getSupabaseAdmin, query, updateGenerationJobStatus } from '@hartitudeh/db';
import { AppError } from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';

const STALE_JOB_TIMEOUT_MS = 6 * 60 * 1000;

function isStaleActiveJob(job: { status?: string; updated_at?: string; created_at?: string }): boolean {
  if (!job.status || ['completed', 'failed', 'cancelled'].includes(job.status)) return false;
  const ts = Date.parse(job.updated_at || job.created_at || '');
  return Number.isFinite(ts) && Date.now() - ts > STALE_JOB_TIMEOUT_MS;
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth(req);
    const { id } = await params;

    if (!process.env.DATABASE_URL) {
      const sb = getSupabaseAdmin();
      if (!sb) throw new AppError('DB_NOT_CONFIGURED', 'Set DATABASE_URL or SUPABASE_SERVICE_ROLE_KEY.', 503);
      const { data, error } = await sb
        .from('generation_jobs')
        .select('*')
        .eq('id', id)
        .eq('user_id', user.id)
        .maybeSingle();
      if (error) throw new AppError('DB_ERROR', error.message, 500);
      if (!data) throw new AppError('NOT_FOUND', 'Generation job not found.', 404);
      if (isStaleActiveJob(data)) {
        const msg = 'Render exceeded the 5-minute serverless time limit. Try a slightly shorter script or fewer scenes.';
        await CreditLedgerService.refundReservedCredits({
          userId: user.id,
          reservedCredits: Number(data.reserved_credits ?? 0),
          idempotencyKey: `refund:timeout:${id}`,
          referenceType: 'generation_job',
          referenceId: id,
          reason: msg,
        }).catch(() => undefined);
        await updateGenerationJobStatus({ jobId: id, status: 'failed', errorCode: 'TIMEOUT', errorMessage: msg }).catch(() => undefined);
        return jsonOk({ job: { ...data, status: 'failed', error_code: 'TIMEOUT', error_message: msg } });
      }
      return jsonOk({ job: data });
    }

    const res = await query<{
      id: string;
      status: string;
      reserved_credits?: number;
      updated_at?: string;
      created_at?: string;
    }>(
      'SELECT * FROM generation_jobs WHERE id = $1 AND user_id = $2',
      [id, user.id]
    );
    if (!res.rows[0]) {
      throw new AppError('NOT_FOUND', 'Generation job not found.', 404);
    }

    const row = res.rows[0];
    if (isStaleActiveJob(row)) {
      const msg = 'Render exceeded the 5-minute serverless time limit. Try a slightly shorter script or fewer scenes.';
      await CreditLedgerService.refundReservedCredits({
        userId: user.id,
        reservedCredits: Number(row.reserved_credits ?? 0),
        idempotencyKey: `refund:timeout:${id}`,
        referenceType: 'generation_job',
        referenceId: id,
        reason: msg,
      }).catch(() => undefined);
      await updateGenerationJobStatus({ jobId: id, status: 'failed', errorCode: 'TIMEOUT', errorMessage: msg }).catch(() => undefined);
      return jsonOk({ job: { ...row, status: 'failed', error_code: 'TIMEOUT', error_message: msg } });
    }

    return jsonOk({ job: row });
  } catch (err) {
    return jsonError(err);
  }
}
