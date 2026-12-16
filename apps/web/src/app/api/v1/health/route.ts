import { providerRegistry } from '@hartitudeh/ai-adapters';
import { getSupabaseAdmin, getSupabaseAnon, getSupabaseUrl, query } from '@hartitudeh/db';
import { R2StorageService } from '@hartitudeh/media';
import { jsonOk } from '@/lib/api-response';

export const dynamic = 'force-dynamic';

export async function GET() {
  let dbHealthy = false;
  try {
    await query('SELECT 1');
    dbHealthy = true;
  } catch {
    dbHealthy = false;
  }

  const envNames = Object.keys(process['env']).filter((k) =>
    /SUPABASE|PIXABAY|FREE_MODE|LOCAL_STORAGE/.test(k)
  ).sort();

  return jsonOk({
    status: dbHealthy || Boolean(getSupabaseAdmin()) ? 'ok' : 'degraded',
    service: 'hartitudeh-ai-video-platform',
    database: dbHealthy ? 'connected' : 'disconnected',
    supabaseAuthConfigured: Boolean(getSupabaseUrl() && getSupabaseAnon()),
    supabaseAdminConfigured: Boolean(getSupabaseAdmin()),
    detectedEnvKeys: envNames,
    storageConfigured: R2StorageService.isConfigured(),
    providers: providerRegistry.getProviderConfigurationStatus(),
    timestamp: new Date().toISOString(),
  });
}
