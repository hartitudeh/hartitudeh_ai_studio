import { NextRequest } from 'next/server';
import { getSupabaseAdmin, query, recordAuditLog } from '@hartitudeh/db';
import { AdminProviderPatchSchema, AppError } from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';
import { requireAdmin } from '@/lib/auth';

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin(req);
    const { id } = await params;
    const body = AdminProviderPatchSchema.parse(await req.json());

    let provider;
    if (!process.env.DATABASE_URL) {
      const sb = getSupabaseAdmin();
      if (!sb) throw new AppError('DB_NOT_CONFIGURED', 'Set DATABASE_URL or SUPABASE_SERVICE_ROLE_KEY.', 503);
      const patch: Record<string, unknown> = {};
      if (body.isEnabled !== undefined) patch.is_enabled = body.isEnabled;
      if (body.priority !== undefined) patch.priority = body.priority;
      if (body.fallbackProviderSlug !== undefined) patch.fallback_provider_slug = body.fallbackProviderSlug;
      if (body.rateLimitRpm !== undefined) patch.rate_limit_rpm = body.rateLimitRpm;
      const { data } = await sb.from('ai_providers').update(patch).eq('id', id).select('*').maybeSingle();
      provider = data;
    } else {
      const res = await query(
        `UPDATE ai_providers
         SET is_enabled = COALESCE($2, is_enabled),
             priority = COALESCE($3, priority),
             fallback_provider_slug = COALESCE($4, fallback_provider_slug),
             rate_limit_rpm = COALESCE($5, rate_limit_rpm)
         WHERE id = $1
         RETURNING *`,
        [
          id,
          body.isEnabled ?? null,
          body.priority ?? null,
          body.fallbackProviderSlug === undefined ? null : body.fallbackProviderSlug,
          body.rateLimitRpm ?? null,
        ]
      );
      provider = res.rows[0];
    }

    if (!provider) throw new AppError('NOT_FOUND', 'Provider not found.', 404);

    await recordAuditLog({
      actorUserId: admin.id,
      action: 'admin.provider.updated',
      resourceType: 'ai_provider',
      resourceId: id,
      details: body as unknown as Record<string, unknown>,
    });

    return jsonOk({ provider });
  } catch (err) {
    return jsonError(err);
  }
}
