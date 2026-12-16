import { NextRequest } from 'next/server';
import { getSupabaseAdmin, query } from '@hartitudeh/db';
import { R2StorageService } from '@hartitudeh/media';
import {
  ALLOWED_AUDIO_MIME_TYPES,
  ALLOWED_IMAGE_MIME_TYPES,
  ALLOWED_VIDEO_MIME_TYPES,
  AppError,
  MAX_AUDIO_SIZE_BYTES,
  MAX_IMAGE_SIZE_BYTES,
  MAX_VIDEO_SIZE_BYTES,
} from '@hartitudeh/shared';
import { jsonError, jsonOk } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req);
    const formData = await req.formData();
    const file = formData.get('file');
    const projectId = formData.get('projectId')?.toString() || null;
    const requestedType = formData.get('assetType')?.toString() || 'image';

    if (!(file instanceof File)) {
      throw new AppError('INVALID_UPLOAD', 'Missing multipart file field "file".', 400);
    }

    const mime = file.type;
    if (requestedType === 'image' || requestedType === 'logo') {
      if (!(ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(mime)) {
        throw new AppError('INVALID_FILE_TYPE', `Unsupported image type: ${mime}`, 400);
      }
      if (file.size > MAX_IMAGE_SIZE_BYTES) {
        throw new AppError('FILE_TOO_LARGE', 'Image exceeds 15 MB maximum.', 400);
      }
    } else if (requestedType === 'audio') {
      if (!(ALLOWED_AUDIO_MIME_TYPES as readonly string[]).includes(mime)) {
        throw new AppError('INVALID_FILE_TYPE', `Unsupported audio type: ${mime}`, 400);
      }
      if (file.size > MAX_AUDIO_SIZE_BYTES) {
        throw new AppError('FILE_TOO_LARGE', 'Audio exceeds 25 MB maximum.', 400);
      }
    } else if (requestedType === 'video') {
      if (!(ALLOWED_VIDEO_MIME_TYPES as readonly string[]).includes(mime)) {
        throw new AppError('INVALID_FILE_TYPE', `Unsupported video type: ${mime}`, 400);
      }
      if (file.size > MAX_VIDEO_SIZE_BYTES) {
        throw new AppError('FILE_TOO_LARGE', 'Video exceeds 250 MB maximum.', 400);
      }
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const key = R2StorageService.buildObjectKey(user.id, requestedType, file.name);
    const uploaded = await R2StorageService.uploadBuffer({
      key,
      body: buffer,
      contentType: mime,
    });

    let assetRow: unknown;
    if (!process.env.DATABASE_URL) {
      const sb = getSupabaseAdmin();
      if (!sb) throw new AppError('DB_UNCONFIGURED', 'Database not configured.', 500);
      const { data, error } = await sb
        .from('media_assets')
        .insert({
          user_id: user.id,
          project_id: projectId,
          asset_type: requestedType,
          source: 'uploaded',
          file_name: file.name,
          mime_type: mime,
          file_size_bytes: file.size,
          r2_key: uploaded.key,
          public_url: uploaded.url,
        })
        .select('*')
        .single();
      if (error) throw new AppError('UPLOAD_DB_ERROR', error.message, 500);
      assetRow = data;
    } else {
      const res = await query(
        `INSERT INTO media_assets (
          user_id, project_id, asset_type, source, file_name, mime_type,
          file_size_bytes, r2_key, public_url
        ) VALUES ($1,$2,$3,'uploaded',$4,$5,$6,$7,$8)
        RETURNING *`,
        [user.id, projectId, requestedType, file.name, mime, file.size, uploaded.key, uploaded.url]
      );
      assetRow = res.rows[0];
    }

    return jsonOk({ asset: assetRow }, 201);
  } catch (err) {
    return jsonError(err);
  }
}
