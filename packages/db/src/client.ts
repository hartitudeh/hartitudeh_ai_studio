import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from 'pg';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let pool: Pool | null = null;

export function getPool(): Pool {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error('DATABASE_URL environment variable is required.');
    }
    pool = new Pool({
      connectionString,
      max: Number(process.env.DB_POOL_MAX ?? 15),
      idleTimeoutMillis: 30000,
    });
  }
  return pool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  return getPool().query<T>(text, params);
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

function readRuntimeEnv(exactNames: string[], suffixFallback?: string): string | undefined {
  // Read dynamically through process['env'] so Next.js DefinePlugin does not bake NEXT_PUBLIC_* as undefined at build time
  const env = process['env'] as Record<string, string | undefined>;
  for (const name of exactNames) {
    const val = env[name]?.trim();
    if (val) return val;
  }
  if (suffixFallback) {
    for (const [k, v] of Object.entries(env)) {
      if (k.endsWith(suffixFallback) && v?.trim()) {
        return v.trim();
      }
    }
  }
  return undefined;
}

export function getSupabaseUrl(): string | undefined {
  return readRuntimeEnv(['NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_URL'], '_SUPABASE_URL');
}

export function getSupabaseAnonKey(): string | undefined {
  return (
    readRuntimeEnv(
      [
        'NEXT_PUBLIC_SUPABASE_ANON_KEY',
        'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
        'SUPABASE_ANON_KEY',
        'SUPABASE_PUBLISHABLE_KEY',
      ],
      '_SUPABASE_ANON_KEY'
    ) ?? readRuntimeEnv([], '_SUPABASE_PUBLISHABLE_KEY')
  );
}

export function getSupabaseServiceKey(): string | undefined {
  return (
    readRuntimeEnv(['SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SECRET_KEY'], '_SUPABASE_SERVICE_ROLE_KEY') ??
    readRuntimeEnv([], '_SUPABASE_SECRET_KEY')
  );
}

export function getSupabaseAdmin(): SupabaseClient | null {
  const url = getSupabaseUrl();
  const key = getSupabaseServiceKey();
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function getSupabaseAnon(): SupabaseClient | null {
  const url = getSupabaseUrl();
  const key = getSupabaseAnonKey();
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
