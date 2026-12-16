import { NextRequest } from 'next/server';
import { getSupabaseAdmin, query } from '@hartitudeh/db';
import { R2StorageService } from '@hartitudeh/media';
import { AppError } from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    const assetType = req.nextUrl.searchParams.get('type');

    let rows: Array<{ id: string; r2_key: string; public_url: string }>;
    if (!process.env.DATABASE_URL) {
      const sb = getSupabaseAdmin();
      if (!sb) throw new AppError('DB_NOT_CONFIGURED', 'Set DATABASE_URL or SUPABASE_SERVICE_ROLE_KEY.', 503);
      let q = sb.from('media_assets').select('*').eq('user_id', user.id).order('created_at', { ascending: false });
      if (assetType) q = q.eq('asset_type', assetType);
      const { data, error } = await q;
      if (error) throw new AppError('DB_ERROR', error.message, 500);
      rows = (data ?? []) as typeof rows;
    } else {
      const res = assetType
        ? await query(
            'SELECT * FROM media_assets WHERE user_id = $1 AND asset_type = $2 ORDER BY created_at DESC',
            [user.id, assetType]
          )
        : await query(
            'SELECT * FROM media_assets WHERE user_id = $1 ORDER BY created_at DESC',
            [user.id]
          );
      rows = res.rows as typeof rows;
    }

    const assets = await Promise.all(
      rows.map(async (row) => {
        if (R2StorageService.isConfigured() && row.r2_key && !String(row.r2_key).startsWith('external/')) {
          const signedUrl = await R2StorageService.getSignedReadUrl(row.r2_key).catch(() => row.public_url);
          return { ...row, public_url: signedUrl };
        }
        return row;
      })
    );

    return jsonOk({ assets });
  } catch (err) {
    return jsonError(err);
  }
}
