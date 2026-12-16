import { NextRequest } from 'next/server';
import { CreditLedgerService, query, updateGenerationJobStatus } from '@hartitudeh/db';
import { AppError } from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth(req);
    const { id } = await params;

    const res = await query<{
      id: string;
      status: string;
      reserved_credits: number;
      project_id: string | null;
    }>('SELECT id, status, reserved_credits, project_id FROM generation_jobs WHERE id = $1 AND user_id = $2', [
      id,
      user.id,
    ]);
    const job = res.rows[0];
    if (!job) throw new AppError('NOT_FOUND', 'Job not found.', 404);
    if (['completed', 'failed', 'cancelled'].includes(job.status)) {
      throw new AppError('INVALID_STATE', `Job is already ${job.status}.`, 409);
    }

    await CreditLedgerService.refundReservedCredits({
      userId: user.id,
      reservedCredits: job.reserved_credits,
      idempotencyKey: `refund:cancel:${job.id}`,
      referenceType: 'generation_job',
      referenceId: job.id,
      reason: 'User cancelled generation job',
    });

    const updated = await updateGenerationJobStatus({
      jobId: job.id,
      status: 'cancelled',
      errorMessage: 'Cancelled by user',
    });

    if (job.project_id) {
      await query("UPDATE projects SET status = 'cancelled' WHERE id = $1", [job.project_id]);
    }

    return jsonOk({ job: updated });
  } catch (err) {
    return jsonError(err);
  }
}
