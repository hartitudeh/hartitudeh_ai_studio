import { NextRequest } from 'next/server';
import { CreditLedgerService, getSupabaseAdmin, query, recordAuditLog } from '@hartitudeh/db';
import { AppError } from '@hartitudeh/shared';
import { z } from 'zod';
import { jsonError, jsonOk } from '@/lib/api-response';
import { requireAdmin } from '@/lib/auth';

const AdminUserPatchSchema = z.object({
  status: z.enum(['active', 'suspended']).optional(),
  creditAdjustment: z.number().int().min(-10000).max(50000).optional(),
  adjustmentReason: z.string().max(300).optional(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin(req);
    const { id } = await params;
    const body = AdminUserPatchSchema.parse(await req.json());

    if (body.status) {
      if (!process.env.DATABASE_URL) {
        const sb = getSupabaseAdmin();
        if (!sb) throw new AppError('DB_NOT_CONFIGURED', 'Set DATABASE_URL or SUPABASE_SERVICE_ROLE_KEY.', 503);
        const { data } = await sb.from('users').update({ status: body.status }).eq('id', id).select('id, status').maybeSingle();
        if (!data) throw new AppError('NOT_FOUND', 'User not found.', 404);
      } else {
        const updated = await query('UPDATE users SET status = $2 WHERE id = $1 RETURNING id, status', [
          id,
          body.status,
        ]);
        if (!updated.rows[0]) throw new AppError('NOT_FOUND', 'User not found.', 404);
      }

      await recordAuditLog({
        actorUserId: admin.id,
        action: `admin.user.${body.status}`,
        resourceType: 'user',
        resourceId: id,
      });
    }

    if (body.creditAdjustment && body.creditAdjustment !== 0) {
      await CreditLedgerService.grantCredits({
        userId: id,
        amount: body.creditAdjustment,
        type: 'admin_adjustment',
        idempotencyKey: `admin_adj:${id}:${Date.now()}`,
        description: body.adjustmentReason || `Admin manual adjustment by ${admin.email}`,
      });
      await recordAuditLog({
        actorUserId: admin.id,
        action: 'admin.credits.adjusted',
        resourceType: 'user',
        resourceId: id,
        details: { amount: body.creditAdjustment, reason: body.adjustmentReason },
      });
    }

    return jsonOk({ updated: true, userId: id });
  } catch (err) {
    return jsonError(err);
  }
}
