import { NextRequest } from 'next/server';
import { query } from '@hartitudeh/db';
import { R2StorageService } from '@hartitudeh/media';
import { AppError } from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth(req);
    const { id } = await params;

    const res = await query<{ id: string; r2_key: string }>(
      'DELETE FROM media_assets WHERE id = $1 AND user_id = $2 RETURNING id, r2_key',
      [id, user.id]
    );
    const asset = res.rows[0];
    if (!asset) throw new AppError('NOT_FOUND', 'Media asset not found.', 404);

    if (R2StorageService.isConfigured() && asset.r2_key && !asset.r2_key.startsWith('external/')) {
      await R2StorageService.deleteObject(asset.r2_key).catch(() => undefined);
    }

    return jsonOk({ deleted: true, id });
  } catch (err) {
    return jsonError(err);
  }
}
