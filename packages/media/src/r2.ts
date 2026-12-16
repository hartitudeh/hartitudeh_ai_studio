import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { getSupabaseAdmin } from '@hartitudeh/db';
import { ProviderNotConfiguredError } from '@hartitudeh/shared';

const SUPABASE_BUCKET = process.env.SUPABASE_STORAGE_BUCKET || 'hartitudeh-media';
let supabaseBucketReady = false;

async function ensureSupabaseBucket(): Promise<NonNullable<ReturnType<typeof getSupabaseAdmin>>> {
  const sb = getSupabaseAdmin();
  if (!sb) {
    throw new Error('Supabase Storage fallback requested but SUPABASE_SERVICE_ROLE_KEY is missing.');
  }
  if (!supabaseBucketReady) {
    const { data: existing } = await sb.storage.getBucket(SUPABASE_BUCKET);
    if (!existing) {
      const { error } = await sb.storage.createBucket(SUPABASE_BUCKET, {
        public: true,
      });
      if (error && !/already exists/i.test(error.message)) {
        throw new Error(`Failed to initialize Supabase storage bucket: ${error.message}`);
      }
    }
    supabaseBucketReady = true;
  }
  return sb;
}

export function findMonorepoRoot(): string {
  let dir = process.cwd();
  for (let i = 0; i < 6; i++) {
    if (
      fsSync.existsSync(path.join(dir, 'supabase')) ||
      fsSync.existsSync(path.join(dir, 'packages'))
    ) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return process.cwd();
}

function getLocalStorageRoot(): string {
  if (process.env.LOCAL_STORAGE_DIR) {
    return path.resolve(process.env.LOCAL_STORAGE_DIR);
  }
  return path.join(findMonorepoRoot(), 'storage', 'media');
}

function getR2Client(): { client: S3Client; bucket: string } {
  const endpoint =
    process.env.R2_ENDPOINT ||
    (process.env.R2_ACCOUNT_ID
      ? `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`
      : '');
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucket = process.env.R2_BUCKET_NAME || 'hartitudeh-media';

  if (!endpoint || !accessKeyId || !secretAccessKey) {
    throw new ProviderNotConfiguredError(
      'cloudflare_r2',
      'R2_ENDPOINT, R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY'
    );
  }

  const client = new S3Client({
    region: 'auto',
    endpoint,
    credentials: { accessKeyId, secretAccessKey },
  });

  return { client, bucket };
}

export const R2StorageService = {
  isConfigured(): boolean {
    return Boolean(
      (process.env.R2_ENDPOINT || process.env.R2_ACCOUNT_ID) &&
        process.env.R2_ACCESS_KEY_ID &&
        process.env.R2_SECRET_ACCESS_KEY
    );
  },

  isSupabaseStorageEnabled(): boolean {
    return Boolean(
      !this.isConfigured() &&
        (process.env.VERCEL || process.env.USE_SUPABASE_STORAGE === 'true') &&
        getSupabaseAdmin()
    );
  },

  buildObjectKey(userId: string, folder: string, fileName: string): string {
    const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    return `users/${userId}/${folder}/${Date.now()}-${safeName}`;
  },

  getLocalFilePath(key: string): string {
    const root = getLocalStorageRoot();
    const resolved = path.resolve(root, key);
    if (!resolved.startsWith(root)) {
      throw new Error('Invalid storage key path.');
    }
    return resolved;
  },

  async uploadBuffer(params: {
    key: string;
    body: Buffer;
    contentType: string;
  }): Promise<{ key: string; url: string }> {
    if (!this.isConfigured()) {
      if (this.isSupabaseStorageEnabled()) {
        const sb = await ensureSupabaseBucket();
        const maxAttempts = 4;
        let lastErr: Error | null = null;

        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
          try {
            const { error } = await sb.storage.from(SUPABASE_BUCKET).upload(params.key, params.body, {
              contentType: params.contentType,
              upsert: true,
            });
            if (!error) {
              // Cache locally in /tmp when writable so same-container assembly avoids remote re-download
              const localCopy = this.getLocalFilePath(params.key);
              await fs.mkdir(path.dirname(localCopy), { recursive: true }).catch(() => undefined);
              await fs.writeFile(localCopy, params.body).catch(() => undefined);
              const { data } = sb.storage.from(SUPABASE_BUCKET).getPublicUrl(params.key);
              return { key: params.key, url: data.publicUrl };
            }
            lastErr = new Error(`Supabase storage upload failed: ${error.message}`);
            const retryable = /520|502|503|504|500|timeout|network|fetch|reset|econn/i.test(error.message);
            if (!retryable || attempt === maxAttempts) break;
          } catch (err) {
            lastErr = err instanceof Error ? err : new Error(String(err));
            if (attempt === maxAttempts) break;
          }
          await new Promise((r) => setTimeout(r, 600 * attempt));
        }

        throw lastErr ?? new Error('Supabase storage upload failed.');
      }

      const dest = this.getLocalFilePath(params.key);
      await fs.mkdir(path.dirname(dest), { recursive: true });
      await fs.writeFile(dest, params.body);
      const urlPath = params.key.split('/').map(encodeURIComponent).join('/');
      return { key: params.key, url: `/api/v1/media/files/${urlPath}` };
    }

    const { client, bucket } = getR2Client();
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: params.key,
        Body: params.body,
        ContentType: params.contentType,
      })
    );
    const url = await this.getSignedReadUrl(params.key);
    return { key: params.key, url };
  },

  async downloadBuffer(key: string): Promise<Buffer | null> {
    if (this.isSupabaseStorageEnabled() || getSupabaseAdmin()) {
      const sb = getSupabaseAdmin();
      if (sb) {
        const { data, error } = await sb.storage.from(SUPABASE_BUCKET).download(key);
        if (!error && data) {
          return Buffer.from(await data.arrayBuffer());
        }
      }
    }
    return null;
  },

  async ingestRemoteUrl(params: {
    remoteUrl: string;
    key: string;
    fallbackContentType?: string;
  }): Promise<{ key: string; url: string; contentType: string; sizeBytes: number }> {
    const res = await fetch(params.remoteUrl);
    if (!res.ok) {
      throw new Error(`Failed to download remote asset (${res.status}) from ${params.remoteUrl}`);
    }
    const contentType = res.headers.get('content-type') || params.fallbackContentType || 'application/octet-stream';
    const buf = Buffer.from(await res.arrayBuffer());
    const uploaded = await this.uploadBuffer({
      key: params.key,
      body: buf,
      contentType,
    });
    return {
      key: uploaded.key,
      url: uploaded.url,
      contentType,
      sizeBytes: buf.byteLength,
    };
  },

  async getSignedReadUrl(key: string, expiresInSeconds?: number): Promise<string> {
    if (!this.isConfigured()) {
      if (this.isSupabaseStorageEnabled()) {
        const sb = getSupabaseAdmin();
        if (sb) {
          const { data } = sb.storage.from(SUPABASE_BUCKET).getPublicUrl(key);
          return data.publicUrl;
        }
      }
      const urlPath = key.split('/').map(encodeURIComponent).join('/');
      return `/api/v1/media/files/${urlPath}`;
    }
    if (process.env.R2_PUBLIC_BASE_URL) {
      return `${process.env.R2_PUBLIC_BASE_URL.replace(/\/$/, '')}/${key}`;
    }
    const { client, bucket } = getR2Client();
    const ttl = expiresInSeconds ?? Number(process.env.SIGNED_URL_TTL_SECONDS ?? 3600);
    return getSignedUrl(client, new GetObjectCommand({ Bucket: bucket, Key: key }), {
      expiresIn: ttl,
    });
  },

  async getSignedUploadUrl(key: string, contentType: string, expiresInSeconds = 900): Promise<string> {
    const { client, bucket } = getR2Client();
    return getSignedUrl(
      client,
      new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: contentType }),
      { expiresIn: expiresInSeconds }
    );
  },

  async deleteObject(key: string): Promise<void> {
    if (!this.isConfigured()) {
      if (this.isSupabaseStorageEnabled()) {
        const sb = getSupabaseAdmin();
        if (sb) {
          await sb.storage.from(SUPABASE_BUCKET).remove([key]).catch(() => undefined);
        }
      }
      const dest = this.getLocalFilePath(key);
      await fs.rm(dest, { force: true }).catch(() => undefined);
      return;
    }
    const { client, bucket } = getR2Client();
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  },
};
